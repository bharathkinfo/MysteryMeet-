import { useCallback, useEffect } from "react";
import { Link } from "react-router-dom";
import { Trophy, MonitorPlay, Medal } from "lucide-react";
import api, { USE_MOCKS } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { useSocket } from "../hooks/useSocket";
import { getAvatarObj } from "../data/mockData";

export default function Leaderboard() {
  const { eventCode, leaderboard, setLeaderboard } = useAuth();

  const fetchLeaderboard = useCallback(async () => {
    if (USE_MOCKS) return;
    try {
      const { data } = await api.get(`/events/${eventCode}/leaderboard`);
      if (Array.isArray(data?.leaderboard)) {
        setLeaderboard(data.leaderboard);
      }
    } catch {
      // Ignore transient poll errors
    }
  }, [eventCode, setLeaderboard]);

  const { subscribe } = useSocket({
    eventCode,
    onPoll: fetchLeaderboard,
  });

  useEffect(() => {
    fetchLeaderboard();
  }, [fetchLeaderboard]);

  useEffect(() => {
    return subscribe("leaderboard:update", (payload) => {
      if (Array.isArray(payload?.leaderboard)) {
        setLeaderboard(payload.leaderboard);
      }
    });
  }, [subscribe, setLeaderboard]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-bold flex items-center gap-2">
            <Trophy className="w-5 h-5 text-amber-400" />
            Live Event Leaderboard
          </h1>
          <p className="text-xs text-slate-400">
            Real-time standings for {eventCode}
          </p>
        </div>

        <Link
          to={`/board/${eventCode}`}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-indigo-300"
        >
          <MonitorPlay className="w-3.5 h-3.5" />
          Projector View
        </Link>
      </div>

      <div className="space-y-2.5">
        {leaderboard.map((entry, idx) => {
          const av = getAvatarObj(entry.avatar);
          const rank = idx + 1;
          return (
            <div
              key={entry.userId}
              className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 ${
                entry.isCurrentUser
                  ? "bg-indigo-600/15 border-indigo-500/50"
                  : "bg-slate-900 border-slate-800"
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-7 text-center font-mono font-bold text-sm shrink-0">
                  {rank === 1 ? (
                    <Medal className="w-5 h-5 text-amber-400 mx-auto" />
                  ) : rank === 2 ? (
                    <Medal className="w-5 h-5 text-slate-300 mx-auto" />
                  ) : rank === 3 ? (
                    <Medal className="w-5 h-5 text-amber-600 mx-auto" />
                  ) : (
                    `#${rank}`
                  )}
                </div>

                <div
                  className={`w-10 h-10 rounded-full ${av.bg} flex items-center justify-center text-lg shrink-0`}
                >
                  {av.emoji}
                </div>

                <div className="min-w-0">
                  <p className="text-sm font-bold truncate">{entry.name}</p>
                  <p className="text-[11px] text-slate-400 truncate">
                    {entry.role} · {entry.completedCount} challenges ·{" "}
                    {entry.badgesCount} badges
                  </p>
                </div>
              </div>

              <div className="text-right shrink-0">
                <p className="text-base font-extrabold text-indigo-300">
                  {entry.points}
                </p>
                <p className="text-[10px] text-slate-500">XP</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
