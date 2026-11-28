import { asyncHandler } from '../utils/asyncHandler.js';
import { createInvite } from '../services/game/inviteService.js';
import {
  acceptSession,
  cancelSession,
  declineSession,
  getActiveSession,
} from '../services/game/sessionService.js';
import { submitHandshakeCode } from '../services/game/handshakeService.js';
import { submitAnswer } from '../services/game/answerService.js';
import { getSessionHint } from '../services/game/hintService.js';

export const create = asyncHandler(async (req, res) => {
  const result = await createInvite({
    eventCode: req.body.eventCode,
    challengeId: req.body.challengeId,
    inviterId: req.user._id,
    targetUserId: req.body.targetUserId ?? null,
    inviterNote: req.body.inviterNote ?? null,
  });
  res.status(201).json(result);
});

export const getActive = asyncHandler(async (req, res) => {
  const result = await getActiveSession({ userId: req.user._id });
  res.json(result);
});

export const accept = asyncHandler(async (req, res) => {
  const result = await acceptSession({
    sessionId: req.params.id,
    acceptorId: req.user._id,
  });
  res.json(result);
});

export const decline = asyncHandler(async (req, res) => {
  await declineSession({
    sessionId: req.params.id,
    userId: req.user._id,
  });
  res.status(204).end();
});

export const cancel = asyncHandler(async (req, res) => {
  const result = await cancelSession({
    sessionId: req.params.id,
    userId: req.user._id,
  });
  res.json(result);
});

export const handshake = asyncHandler(async (req, res) => {
  const result = await submitHandshakeCode({
    sessionId: req.params.id,
    userId: req.user._id,
    code: req.body.code,
  });
  if (result.error) {
    return res.status(result.statusCode).json({
      error: result.error,
      wrongLeft: result.wrongLeft,
      status: result.status,
    });
  }
  return res.json(result);
});

export const hint = asyncHandler(async (req, res) => {
  const result = await getSessionHint({
    sessionId: req.params.id,
    userId: req.user._id,
  });
  res.json(result);
});

export const submit = asyncHandler(async (req, res) => {
  const result = await submitAnswer({
    sessionId: req.params.id,
    userId: req.user._id,
    answer: req.body.answer,
  });
  res.json(result);
});
