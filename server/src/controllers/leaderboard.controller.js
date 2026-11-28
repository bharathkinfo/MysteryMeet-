import { asyncHandler } from '../utils/asyncHandler.js';
import { getEventLeaderboard } from '../services/leaderboard/leaderboardService.js';

export const getLeaderboard = asyncHandler(async (req, res) => {
  const result = await getEventLeaderboard({
    code: req.params.code,
    userId: req.user._id,
    isAdmin: Boolean(req.user.isAdmin),
  });
  res.json(result);
});
