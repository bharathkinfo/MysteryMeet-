import { createContext, useCallback, useContext, useEffect, useReducer } from 'react';
import { useAuth } from './AuthContext';
import * as eventService from '../services/eventService';
import * as sessionService from '../services/sessionService';
import * as leaderboardService from '../services/leaderboardService';

const initialState = {
  event: null,
  participant: null,
  level: { level: 1, name: 'Newcomer', min: 0, nextMin: 500, nextName: 'Explorer', toNext: 500, progress: 0 },
  activeSession: null,
  pendingInvites: [],
  leaderboard: [],
  myRank: null,
  lastResult: null,
  lastFailed: null,
  reconnectTick: 0,
};

function gameReducer(state, action) {
  switch (action.type) {
    case 'RESET':
      return initialState;
    case 'SET_EVENT_DATA':
      return {
        ...state,
        event: action.event ?? state.event,
        participant: action.participant ?? state.participant,
        level: action.level ?? state.level,
      };
    case 'SET_EVENT_STATUS':
      return {
        ...state,
        event: state.event ? { ...state.event, status: action.status } : { status: action.status },
      };
    case 'SET_ACTIVE_SESSION':
      return {
        ...state,
        activeSession: action.session,
      };
    case 'PATCH_ACTIVE_SESSION':
      return {
        ...state,
        activeSession: state.activeSession
          ? { ...state.activeSession, ...action.patch }
          : action.patch,
      };
    case 'ADD_INVITE': {
      const exists = state.pendingInvites.some((i) => i.sessionId === action.invite.sessionId);
      if (exists) return state;
      return {
        ...state,
        pendingInvites: [action.invite, ...state.pendingInvites],
      };
    }
    case 'REMOVE_INVITE':
      return {
        ...state,
        pendingInvites: state.pendingInvites.filter((i) => i.sessionId !== action.sessionId),
      };
    case 'SET_LEADERBOARD':
      return {
        ...state,
        leaderboard: action.top ?? state.leaderboard,
        ...(action.myRank !== undefined ? { myRank: action.myRank } : {}),
      };
    case 'SESSION_COMPLETED':
      return {
        ...state,
        activeSession: null,
        lastResult: action.payload,
        lastFailed: null,
        participant: state.participant
          ? {
              ...state.participant,
              points: action.payload.totalPoints ?? state.participant.points + (action.payload.total || 0),
              badges: [
                ...new Set([
                  ...(state.participant.badges || []),
                  ...(action.payload.newBadges || []),
                ]),
              ],
            }
          : state.participant,
        level: action.payload.level ?? state.level,
      };
    case 'SESSION_FAILED':
      return {
        ...state,
        activeSession: null,
        lastFailed: action.payload,
      };
    case 'CLEAR_OUTCOME':
      return { ...state, lastResult: null, lastFailed: null };
    case 'BADGE_UNLOCKED':
      return {
        ...state,
        participant: state.participant
          ? {
              ...state.participant,
              badges: [...new Set([...(state.participant.badges || []), ...(action.badges || [])])],
            }
          : state.participant,
      };
    case 'LEVEL_UP':
      return { ...state, level: action.level ?? state.level };
    case 'BUMP_RECONNECT':
      return { ...state, reconnectTick: state.reconnectTick + 1 };
    default:
      return state;
  }
}

const GameStateContext = createContext(initialState);
const GameActionsContext = createContext(null);

export function GameProvider({ children }) {
  const { isAuthenticated, eventCode } = useAuth();
  const [state, dispatch] = useReducer(gameReducer, initialState);

  const refreshActiveSession = useCallback(async () => {
    if (!isAuthenticated) return null;
    try {
      const data = await sessionService.getActiveSession();
      dispatch({ type: 'SET_ACTIVE_SESSION', session: data.session ?? null });
      return data.session ?? null;
    } catch {
      return null;
    }
  }, [isAuthenticated]);

  const refreshEvent = useCallback(async () => {
    if (!isAuthenticated || !eventCode) return null;
    try {
      const data = await eventService.getEvent(eventCode);
      dispatch({
        type: 'SET_EVENT_DATA',
        event: data.event,
        participant: data.participant,
        level: data.level,
      });
      return data;
    } catch {
      return null;
    }
  }, [isAuthenticated, eventCode]);

  const refreshLeaderboard = useCallback(async () => {
    if (!isAuthenticated || !eventCode) return null;
    try {
      const data = await leaderboardService.getLeaderboard(eventCode);
      dispatch({ type: 'SET_LEADERBOARD', top: data.top ?? [], myRank: data.myRank ?? null });
      if (data.status) {
        dispatch({ type: 'SET_EVENT_STATUS', status: data.status });
      }
      return data;
    } catch {
      return null;
    }
  }, [isAuthenticated, eventCode]);

  useEffect(() => {
    if (!isAuthenticated) {
      dispatch({ type: 'RESET' });
      return;
    }
    refreshEvent();
    refreshActiveSession();
  }, [isAuthenticated, eventCode, refreshEvent, refreshActiveSession]);

  return (
    <GameStateContext.Provider value={state}>
      <GameActionsContext.Provider
        value={{
          dispatch,
          refreshActiveSession,
          refreshEvent,
          refreshLeaderboard,
        }}
      >
        {children}
      </GameActionsContext.Provider>
    </GameStateContext.Provider>
  );
}

export const useGameState = () => useContext(GameStateContext);
export const useGameActions = () => useContext(GameActionsContext);
