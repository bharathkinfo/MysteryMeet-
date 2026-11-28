import { asyncHandler } from '../utils/asyncHandler.js';
import {
  joinEvent,
  getEventDetails,
  getEventAttendees,
  getEventDashboard,
} from '../services/event/eventService.js';

export const join = asyncHandler(async (req, res) => {
  const result = await joinEvent({ code: req.params.code, userId: req.user._id });
  res.json(result);
});

export const getOne = asyncHandler(async (req, res) => {
  const result = await getEventDetails({ code: req.params.code, userId: req.user._id });
  res.json(result);
});

export const attendees = asyncHandler(async (req, res) => {
  const result = await getEventAttendees({ code: req.params.code, userId: req.user._id });
  res.json(result);
});

export const dashboard = asyncHandler(async (req, res) => {
  const result = await getEventDashboard({ code: req.params.code, userId: req.user._id });
  res.json(result);
});
