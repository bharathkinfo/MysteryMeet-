import { memo, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Medal, MonitorPlay, Trophy } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useGameActions, useGameState } from '../context/GameContext';
import { useSocket } from '../hooks/useSocket';
import { getAvatarObj } from '../utils/avatar';

const RankRow = memo(function RankRow({ entry, isMe }) {
  const av = getAvatarObj(entry.userId);
  const rank = entry.rank;

  return (
    <div
      className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 ${
        isMe ? 'bg-indigo-600/15 border-indigo-500/50' : 'bg-slate-900 border-slate-800'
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

        <div className={`w-10 h-10 rounded-full ${av.bg} flex items-center justify-center text-lg shrink-0`}>
          {av.emoji}
        </div>

        <div className="min-w-0">
          <p className="text-sm font-bold truncate">{entry.name}</p>
          <p className="text-[11px] text-slate-400 truncate">
            {entry.role} · {entry.completedChallengesCount} solved · {entry.connectionsCount} connections
          </p>
        </div>
      </div>

      <div className="text-right shrink-0">
        <p className="text-base font-extrabold text-indigo-300">{entry.points}</p>
        <p className="text-[10px] text-slate-500">XP</p>
      </div>
    </div>
  );
});

export default function Leaderboard() {
  const { user, eventCode } = useAuth();
  const { leaderboard, myRank } = useGameState();
  const { refreshLeaderboard } = useGameActions();
  const [loading, setLoading] = useState(true);

  useSocket({ onPoll: refreshLeaderboard });

  useEffect(() => {
    refreshLeaderboard().finally(() => setLoading(false));
  }, [refreshLeaderboard]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-bold flex items-center gap-2">
            <Trophy className="w-5 h-5 text-amber-400" />
            Live Event Leaderboard
          </h1>
          <p className="text-xs text-slate-400">
            {eventCode} {myRank ? `· Your Rank #${myRank}` : ''}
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

      {loading && leaderboard.length === 0 ? (
        <div className="space-y-2.5">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-16 rounded-2xl bg-slate-900 border border-slate-800 animate-pulse" />
          ))}
        </div>
      ) : leaderboard.length === 0 ? (
        <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 text-center text-xs text-slate-400">
          No scores recorded yet. Complete a challenge to claim #1!
        </div>
      ) : (
        <div className="space-y-2.5">
          {leaderboard.map((entry) => (
            <RankRow
              key={entry.userId}
              entry={entry}
              isMe={entry.userId === user?.userId}
            />
          ))}
        </div>
      )}
    </div>
  );
}
