import { asyncHandler } from '../utils/asyncHandler.js';
import { getEventMatches, refreshEventMatches } from '../services/matching/matchService.js';

export const getMatches = asyncHandler(async (req, res) => {
  const result = await getEventMatches({
    code: req.params.code,
    userId: req.user._id,
  });
  res.json(result);
});

export const refreshMatches = asyncHandler(async (req, res) => {
  const result = await refreshEventMatches({
    code: req.params.code,
    userId: req.user._id,
  });
  res.json(result);
});
