import { Server } from 'socket.io';
import { createCorsOptions } from '../config/cors.js';
import { socketAuth } from './socketAuth.js';
import { eventRoom, userRoom } from './rooms.js';
import { SOCKET_EVENTS } from './socketEvents.js';
import { resetEmitterTimers } from './emitters.js';
import { logger } from '../utils/logger.js';

let ioInstance = null;

export function initSockets(httpServer) {
  ioInstance = new Server(httpServer, {
    cors: createCorsOptions(),
    connectionStateRecovery: {
      maxDisconnectionDuration: 120000,
    },
    perMessageDeflate: false,
  });

  ioInstance.use(socketAuth);

  ioInstance.on('connection', (socket) => {
    const { userId, eventCode } = socket.data;
    if (userId) {
      socket.join(userRoom(userId));
    }
    if (eventCode) {
      socket.join(eventRoom(eventCode));
    }

    socket.on(SOCKET_EVENTS.PRESENCE_PING, (ack) => {
      if (typeof ack === 'function') {
        ack({ ok: true, ts: Date.now() });
      }
    });

    logger.debug('Socket connected', { id: socket.id, userId, eventCode });
  });

  return ioInstance;
}

export function getIO() {
  return ioInstance;
}

export function closeSockets() {
  resetEmitterTimers();
  if (ioInstance) {
    ioInstance.close();
    ioInstance = null;
  }
}
