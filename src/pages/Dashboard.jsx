import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, Flame, History, MapPin, Sparkles, Trophy, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useGameState } from '../context/GameContext';
import { useSocket } from '../hooks/useSocket';
import * as eventService from '../services/eventService';
import * as meService from '../services/meService';
import { getAvatarObj } from '../utils/avatar';

export default function Dashboard() {
  const { user, eventCode } = useAuth();
  const { participant } = useGameState();

  const [dash, setDash] = useState(null);
  const [achievements, setAchievements] = useState(null);
  const [history, setHistory] = useState([]);
  const [historyFilter, setHistoryFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async () => {
    try {
      const [d, a, h] = await Promise.all([
        eventService.getDashboard(eventCode),
        meService.getAchievements(eventCode),
        meService.getHistory({ status: historyFilter, eventCode }),
      ]);
      setDash(d);
      setAchievements(a);
      setHistory(h.history || []);
    } catch {
      // Handled gracefully
    } finally {
      setLoading(false);
    }
  }, [eventCode, historyFilter]);

  useSocket({ onPoll: loadAll });

  useEffect(() => {
    loadAll();
  }, [loadAll, participant?.points]);

  const av = getAvatarObj(user?.userId);
  const points = dash?.me?.points ?? participant?.points ?? 0;
  const lvl = dash?.me?.level ?? achievements?.level ?? { level: 1, name: 'Newcomer', progress: 0, toNext: 500, nextMin: 500 };
  const progressPct = Math.round((lvl.progress ?? 0) * 100);
  const badges = achievements?.badges || [];
  const levelPath = achievements?.levelPath || [];

  if (loading && !dash) {
    return (
      <div className="space-y-4">
        <div className="h-44 rounded-2xl bg-slate-900 border border-slate-800 animate-pulse" />
        <div className="h-44 rounded-2xl bg-slate-900 border border-slate-800 animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <section className="p-5 rounded-2xl bg-gradient-to-br from-indigo-600/25 via-slate-900 to-slate-900 border border-indigo-500/30 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className={`w-12 h-12 rounded-full ${av.bg} flex items-center justify-center text-2xl shrink-0`}>
              {av.emoji}
            </div>
            <div className="min-w-0">
              <p className="text-xs text-indigo-300 font-mono">
                LEVEL {lvl.level} {lvl.name?.toUpperCase()} · RANK #{dash?.me?.rank ?? '—'}
              </p>
              <h1 className="text-lg font-bold truncate">{user?.name || 'Attendee'}</h1>
            </div>
          </div>

          <div className="text-right shrink-0">
            <p className="text-2xl font-extrabold text-white">{points}</p>
            <p className="text-[11px] text-indigo-300 font-semibold">TOTAL XP</p>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex justify-between text-[11px] text-slate-300">
            <span>{lvl.nextName ? `Progress to ${lvl.nextName}` : 'Max Level Reached'}</span>
            <span className="font-mono">{lvl.toNext ? `${lvl.toNext} XP to next` : 'MAX'}</span>
          </div>
          <div className="h-2 rounded-full bg-slate-950 overflow-hidden">
            <div
              className="h-full bg-indigo-500 transition-all duration-500"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center text-xs">
          <div className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800">
            <p className="font-bold text-white">{dash?.me?.connectionsMade ?? 0}</p>
            <p className="text-[10px] text-slate-400">Connections</p>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800">
            <p className="font-bold text-white">
              {dash?.me?.badgesEarned ?? 0}/{dash?.me?.badgesTotal ?? 8}
            </p>
            <p className="text-[10px] text-slate-400">Badges</p>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800">
            <p className="font-bold text-white">{dash?.event?.attendeeCount ?? 0}</p>
            <p className="text-[10px] text-slate-400">Attendees</p>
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

      {dash?.event && (
        <section className="p-4 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-bold truncate">{dash.event.name}</p>
            <p className="text-[11px] text-slate-400 inline-flex items-center gap-1 truncate">
              <MapPin className="w-3 h-3 shrink-0" />
              {dash.event.venue}
            </p>
          </div>
          <span className="inline-flex items-center gap-1 text-xs text-indigo-300 font-mono shrink-0">
            <Users className="w-3.5 h-3.5" />
            {dash.event.attendeeCount}
          </span>
        </section>
      )}

      <section className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold flex items-center gap-1.5">
            <Award className="w-4 h-4 text-amber-400" />
            Event Badges ({badges.filter((b) => b.unlocked).length}/{badges.length || 8})
          </h2>
          <span className="text-[11px] text-slate-400">{eventCode}</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {badges.map((badge) => (
            <div
              key={badge.id}
              className={`p-3 rounded-xl border text-center space-y-1 transition ${
                badge.unlocked
                  ? 'bg-slate-950 border-indigo-500/40'
                  : 'bg-slate-950/40 border-slate-800/70 opacity-50'
              }`}
            >
              <p className="text-xs font-semibold truncate">{badge.name}</p>
              <p className="text-[10px] text-slate-400 leading-tight">{badge.description}</p>
              <span
                className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-mono ${
                  badge.unlocked ? 'bg-emerald-500/15 text-emerald-300' : 'bg-slate-800 text-slate-400'
                }`}
              >
                {badge.unlocked ? 'Unlocked' : 'Locked'}
              </span>
            </div>
          ))}
        </div>

        {levelPath.length > 0 && (
          <div className="pt-2 flex flex-wrap gap-1.5">
            {levelPath.map((lp) => (
              <span
                key={lp.level}
                className={`px-2 py-0.5 rounded-full text-[10px] font-mono border ${
                  lp.reached
                    ? 'bg-indigo-600/20 border-indigo-400 text-indigo-200'
                    : 'bg-slate-950 border-slate-800 text-slate-400'
                }`}
              >
                L{lp.level} {lp.name} ({lp.minPoints} XP)
              </span>
            ))}
          </div>
        )}
      </section>

      <section className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold flex items-center gap-1.5">
            <History className="w-4 h-4 text-indigo-400" />
            Challenge History
          </h2>
          <div className="flex gap-1">
            {['all', 'completed', 'expired'].map((f) => (
              <button
                type="button"
                key={f}
                onClick={() => setHistoryFilter(f)}
                className={`px-2 py-1 rounded-lg text-[11px] capitalize ${
                  historyFilter === f ? 'bg-indigo-600 text-white' : 'bg-slate-950 text-slate-400'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        {history.length === 0 ? (
          <p className="text-xs text-slate-500">No sessions in this filter yet.</p>
        ) : (
          <div className="space-y-2">
            {history.map((item) => (
              <div
                key={item.sessionId}
                className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-200 truncate">
                    {item.challenge?.title || 'Challenge'}
                    {item.partner ? ` · with ${item.partner.name}` : ''}
                  </p>
                  <p className="text-[11px] text-slate-500 capitalize">
                    {item.status}
                    {item.failReason ? ` (${item.failReason})` : ''}
                  </p>
                </div>
                {item.points > 0 && (
                  <span className="inline-flex items-center gap-0.5 text-xs font-bold text-emerald-400 shrink-0">
                    <Flame className="w-3.5 h-3.5" />+{item.points} XP
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
