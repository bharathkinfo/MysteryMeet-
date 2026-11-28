import { Link } from "react-router-dom";
import { Award, Flame, History, Sparkles, Trophy } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { getAvatarObj } from "../data/mockData";

export default function Dashboard() {
  const { user, eventCode, points, badges, ledger, leaderboard } = useAuth();

  const level = Math.floor(points / 150) + 1;
  const currentLevelXp = points % 150;
  const progressPct = Math.min(100, Math.round((currentLevelXp / 150) * 100));
  const unlockedCount = badges.filter((b) => b.unlocked).length;
  const myRank =
    leaderboard.findIndex((r) => r.isCurrentUser) + 1 || 3;
  const av = getAvatarObj(user?.avatar);

  return (
    <div className="space-y-5">
      <section className="p-5 rounded-2xl bg-gradient-to-br from-indigo-600/25 via-slate-900 to-slate-900 border border-indigo-500/30 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-12 h-12 rounded-full ${av.bg} flex items-center justify-center text-2xl shrink-0`}
            >
              {av.emoji}
            </div>
            <div className="min-w-0">
              <p className="text-xs text-indigo-300 font-mono">
                LEVEL {level} BUILDER · RANK #{myRank}
              </p>
              <h1 className="text-lg font-bold truncate">
                {user?.name || "Attendee"}
              </h1>
            </div>
          </div>

          <div className="text-right shrink-0">
            <p className="text-2xl font-extrabold text-white">{points}</p>
            <p className="text-[11px] text-indigo-300 font-semibold">TOTAL XP</p>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex justify-between text-[11px] text-slate-300">
            <span>Progress to Level {level + 1}</span>
            <span className="font-mono">{currentLevelXp} / 150 XP</span>
          </div>
          <div className="h-2 rounded-full bg-slate-950 overflow-hidden">
            <div
              className="h-full bg-indigo-500 transition-all duration-500"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <Link
            to="/discover"
            className="py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-center text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Find AI Partner
          </Link>
          <Link
            to="/leaderboard"
            className="py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-center text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition"
          >
            <Trophy className="w-3.5 h-3.5 text-amber-400" />
            Event Standings
          </Link>
        </div>
      </section>

      <section className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold flex items-center gap-1.5">
            <Award className="w-4 h-4 text-amber-400" />
            Event Badges ({unlockedCount}/8)
          </h2>
          <span className="text-[11px] text-slate-400">{eventCode}</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {badges.map((badge) => (
            <div
              key={badge.id}
              className={`p-3 rounded-xl border text-center space-y-1 transition ${
                badge.unlocked
                  ? "bg-slate-950 border-indigo-500/40"
                  : "bg-slate-950/40 border-slate-800/70 opacity-50"
              }`}
            >
              <div className="text-2xl">{badge.icon}</div>
              <p className="text-xs font-semibold truncate">{badge.name}</p>
              <p className="text-[10px] text-slate-400 leading-tight">
                {badge.description}
              </p>
              <span
                className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-mono ${
                  badge.unlocked
                    ? "bg-emerald-500/15 text-emerald-300"
                    : "bg-slate-800 text-slate-400"
                }`}
              >
                {badge.unlocked ? "Unlocked" : `+${badge.xpBonus} XP`}
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
        <h2 className="text-sm font-bold flex items-center gap-1.5">
          <History className="w-4 h-4 text-indigo-400" />
          Points Ledger
        </h2>

        <div className="space-y-2">
          {ledger.map((item) => (
            <div
              key={item._id}
              className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-200 truncate">
                  {item.label}
                </p>
                <p className="text-[11px] text-slate-500">{item.timestamp}</p>
              </div>
              <span className="inline-flex items-center gap-0.5 text-xs font-bold text-emerald-400 shrink-0">
                <Flame className="w-3.5 h-3.5" />+{item.points} XP
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
