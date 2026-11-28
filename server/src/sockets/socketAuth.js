import User from '../models/User.js';
import Event from '../models/Event.js';
import Participant from '../models/Participant.js';
import { verifyAuthToken } from '../services/auth/tokenService.js';

export async function socketAuth(socket, next) {
  try {
    const rawToken = socket.handshake?.auth?.token;
    if (!rawToken || typeof rawToken !== 'string') {
      return next(new Error('UNAUTHORIZED'));
    }

    const token = rawToken.startsWith('Bearer ')
      ? rawToken.slice('Bearer '.length).trim()
      : rawToken.trim();

    if (!token) {
      return next(new Error('UNAUTHORIZED'));
    }

    const payload = verifyAuthToken(token);
    const user = await User.findById(payload.sub).select('_id isAdmin').lean();
    if (!user) {
      return next(new Error('UNAUTHORIZED'));
    }

    socket.data.userId = String(user._id);
    socket.data.isAdmin = Boolean(user.isAdmin);
    socket.data.eventCode = null;

    const rawEventCode = socket.handshake?.auth?.eventCode;
    if (rawEventCode && typeof rawEventCode === 'string') {
      const code = rawEventCode.trim().toUpperCase();
      if (code) {
        const event = await Event.findOne({ code }).select('_id code').lean();
        if (event) {
          const isParticipant = await Participant.exists({ eventId: event._id, userId: user._id });
          if (isParticipant) {
            socket.data.eventCode = event.code;
          }
        }
      }
    }

    return next();
  } catch {
    return next(new Error('UNAUTHORIZED'));
  }
}
