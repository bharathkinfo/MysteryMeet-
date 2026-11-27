import { useCallback, useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import { SOCKET_URL, USE_MOCKS } from "../services/api";

const mockListeners = new Map();

export function emitMockSocketEvent(event, payload) {
  const handlers = mockListeners.get(event);
  if (!handlers) return;
  handlers.forEach((fn) => {
    try {
      fn(payload);
    } catch (err) {
      console.error("Mock socket listener error:", err);
    }
  });
}

export function useSocket({
  eventCode,
  sessionId,
  onPoll,
  pollIntervalMs = 10000,
  enabled = true,
} = {}) {
  const socketRef = useRef(null);
  const pollCallbackRef = useRef(onPoll);
  const [connected, setConnected] = useState(USE_MOCKS);
  const [transportMode, setTransportMode] = useState(
    USE_MOCKS ? "mock-live" : "connecting"
  );

  useEffect(() => {
    pollCallbackRef.current = onPoll;
  }, [onPoll]);

  useEffect(() => {
    if (!enabled) return;

    if (USE_MOCKS) {
      setConnected(true);
      setTransportMode("mock-live");
      return;
    }

    const token = localStorage.getItem("mv_token");
    const socket = io(SOCKET_URL, {
      auth: { token },
      transports: ["websocket", "polling"],
      reconnectionAttempts: 5,
      reconnectionDelay: 2000,
    });

    socketRef.current = socket;

    const joinRooms = () => {
      if (eventCode) socket.emit("join:event", { eventCode });
      if (sessionId) socket.emit("join:session", { sessionId });
    };

    socket.on("connect", () => {
      setConnected(true);
      setTransportMode("websocket");
      joinRooms();
    });

    socket.on("disconnect", () => {
      setConnected(false);
      setTransportMode("polling-fallback");
    });

    socket.on("connect_error", () => {
      setConnected(false);
      setTransportMode("polling-fallback");
    });

    return () => {
      if (eventCode) socket.emit("leave:event", { eventCode });
      if (sessionId) socket.emit("leave:session", { sessionId });
      socket.disconnect();
      socketRef.current = null;
    };
  }, [eventCode, sessionId, enabled]);

  useEffect(() => {
    if (!enabled || !pollCallbackRef.current) return;
    if (connected && !USE_MOCKS) return;

    const timer = setInterval(() => {
      if (pollCallbackRef.current) {
        pollCallbackRef.current();
      }
    }, pollIntervalMs);

    return () => clearInterval(timer);
  }, [connected, enabled, pollIntervalMs]);

  const subscribe = useCallback((eventName, handler) => {
    if (USE_MOCKS) {
      if (!mockListeners.has(eventName)) {
        mockListeners.set(eventName, new Set());
      }
      mockListeners.get(eventName).add(handler);
      return () => {
        mockListeners.get(eventName)?.delete(handler);
      };
    }

    const socket = socketRef.current;
    if (!socket) return () => {};
    socket.on(eventName, handler);
    return () => {
      socket.off(eventName, handler);
    };
  }, []);

  const emit = useCallback((eventName, payload) => {
    if (USE_MOCKS) {
      emitMockSocketEvent(eventName, payload);
      return;
    }
    socketRef.current?.emit(eventName, payload);
  }, []);

  return {
    connected,
    transportMode,
    subscribe,
    emit,
  };
}
