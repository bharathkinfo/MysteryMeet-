import { io } from 'socket.io-client';
import { SOCKET_URL } from '../services/api';

let socketInstance = null;

export function connectSocket({ token, eventCode }) {
  if (!token) return null;

  if (socketInstance) {
    socketInstance.auth = {
      token,
      ...(eventCode ? { eventCode: String(eventCode).toUpperCase() } : {}),
    };
    if (!socketInstance.connected) {
      socketInstance.connect();
    }
    return socketInstance;
  }

  socketInstance = io(SOCKET_URL, {
    auth: {
      token,
      ...(eventCode ? { eventCode: String(eventCode).toUpperCase() } : {}),
    },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionDelay: 1500,
    reconnectionDelayMax: 5000,
  });

  return socketInstance;
}

export function disconnectSocket() {
  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
  }
}

export function getSocket() {
  return socketInstance;
}

export function onSocketEvent(event, handler) {
  if (!socketInstance) return () => {};
  socketInstance.on(event, handler);
  return () => {
    socketInstance?.off(event, handler);
  };
}

export function offSocketEvent(event, handler) {
  socketInstance?.off(event, handler);
}
