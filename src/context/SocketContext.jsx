import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useAuth } from './AuthContext';
import { useGameActions } from './GameContext';
import { connectSocket, disconnectSocket, offSocketEvent, onSocketEvent } from '../socket/socket';

const SocketContext = createContext({
  connected: false,
  transportMode: 'connecting',
  on: () => () => {},
  off: () => {},
});

export function SocketProvider({ children }) {
  const { token, eventCode, isAuthenticated } = useAuth();
  const { dispatch, refreshActiveSession, refreshEvent } = useGameActions();
  const [connected, setConnected] = useState(false);
  const [transportMode, setTransportMode] = useState('connecting');
  const hadConnectedOnce = useRef(false);
  const disconnectedAtRef = useRef(null);
  const pollTimerRef = useRef(null);

  useEffect(() => {
    if (!isAuthenticated || !token) {
      disconnectSocket();
      setConnected(false);
      setTransportMode('disconnected');
      return;
    }

    const socket = connectSocket({ token, eventCode });
    if (!socket) return;

    const stopPolling = () => {
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };

    const startPollingFallback = () => {
      if (pollTimerRef.current) return;
      setTransportMode('polling-fallback');
      pollTimerRef.current = setInterval(() => {
        refreshActiveSession();
      }, 10_000);
    };

    let disconnectGraceTimer = null;

    const handleConnect = () => {
      setConnected(true);
      setTransportMode('websocket');
      disconnectedAtRef.current = null;
      if (disconnectGraceTimer) {
        clearTimeout(disconnectGraceTimer);
        disconnectGraceTimer = null;
      }
      stopPolling();

      if (hadConnectedOnce.current) {
        refreshActiveSession();
        refreshEvent();
        dispatch({ type: 'BUMP_RECONNECT' });
      }
      hadConnectedOnce.current = true;
    };

    const handleDisconnect = () => {
      setConnected(false);
      setTransportMode('reconnecting');
      disconnectedAtRef.current = Date.now();
      if (!disconnectGraceTimer) {
        disconnectGraceTimer = setTimeout(() => {
          startPollingFallback();
        }, 10_000);
      }
    };

    const handleConnectError = () => {
      setConnected(false);
      if (!disconnectedAtRef.current) {
        disconnectedAtRef.current = Date.now();
        disconnectGraceTimer = setTimeout(() => {
          startPollingFallback();
        }, 10_000);
      }
    };

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('connect_error', handleConnectError);

    // Wire store updates for all server push events
    const unsubs = [
      onSocketEvent('invite:new', (invite) => dispatch({ type: 'ADD_INVITE', invite })),
      onSocketEvent('invite:taken', ({ sessionId }) => {
        dispatch({ type: 'REMOVE_INVITE', sessionId });
      }),
      onSocketEvent('invite:expired', ({ sessionId }) => {
        dispatch({ type: 'REMOVE_INVITE', sessionId });
        refreshActiveSession();
      }),
      onSocketEvent('session:matched', (payload) => {
        dispatch({
          type: 'PATCH_ACTIVE_SESSION',
          patch: {
            sessionId: payload.sessionId,
            status: 'matched',
            partner: payload.partner,
            meetingPoint: payload.meetingPoint,
            inviterNote: payload.inviterNote,
            icebreaker: payload.icebreaker,
            myCode: payload.myCode,
            expiresAt: payload.expiresAt,
            handshake: { doneA: false, doneB: false, wrongLeft: 3 },
          },
        });
      }),
      onSocketEvent('handshake:progress', (payload) => {
        dispatch({
          type: 'PATCH_ACTIVE_SESSION',
          patch: {
            handshake: { doneA: payload.doneA, doneB: payload.doneB },
          },
        });
      }),
      onSocketEvent('session:started', (payload) => {
        dispatch({
          type: 'PATCH_ACTIVE_SESSION',
          patch: {
            sessionId: payload.sessionId,
            status: 'active',
            myClue: payload.myClue,
            challenge: payload.challenge,
            expiresAt: payload.expiresAt,
            hintsUsed: 0,
            attemptsLeft: 3,
            mySubmitted: false,
            partnerSubmitted: false,
          },
        });
      }),
      onSocketEvent('session:partnerSubmitted', () => {
        dispatch({
          type: 'PATCH_ACTIVE_SESSION',
          patch: { partnerSubmitted: true },
        });
      }),
      onSocketEvent('session:pendingReview', (payload) => {
        dispatch({
          type: 'PATCH_ACTIVE_SESSION',
          patch: { status: 'pending_review', message: payload?.message },
        });
      }),
      onSocketEvent('session:completed', (payload) => {
        dispatch({ type: 'SESSION_COMPLETED', payload });
      }),
      onSocketEvent('session:failed', (payload) => {
        dispatch({ type: 'SESSION_FAILED', payload });
      }),
      onSocketEvent('badge:unlocked', ({ badges }) => {
        dispatch({ type: 'BADGE_UNLOCKED', badges });
      }),
      onSocketEvent('level:up', ({ level }) => {
        dispatch({ type: 'LEVEL_UP', level });
      }),
      onSocketEvent('leaderboard:update', ({ top }) => {
        dispatch({ type: 'SET_LEADERBOARD', top });
      }),
      onSocketEvent('event:status', ({ status }) => {
        dispatch({ type: 'SET_EVENT_STATUS', status });
      }),
    ];

    if (socket.connected) {
      handleConnect();
    }

    return () => {
      if (disconnectGraceTimer) clearTimeout(disconnectGraceTimer);
      stopPolling();
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('connect_error', handleConnectError);
      unsubs.forEach((u) => u());
    };
  }, [isAuthenticated, token, eventCode, dispatch, refreshActiveSession, refreshEvent]);

  const on = useCallback((eventName, handler) => onSocketEvent(eventName, handler), []);
  const off = useCallback((eventName, handler) => offSocketEvent(eventName, handler), []);

  return (
    <SocketContext.Provider value={{ connected, transportMode, on, off }}>
      {children}
    </SocketContext.Provider>
  );
}

export const useSocketContext = () => useContext(SocketContext);
