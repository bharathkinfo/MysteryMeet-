import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { Clock, Lock, Sparkles, Users, Zap } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useGameState } from '../context/GameContext';
import { useSocket } from '../hooks/useSocket';
import * as challengeService from '../services/challengeService';
import ChallengeFlowModal from '../components/session/ChallengeFlowModal';

const UI_FILTERS = ['All', 'Logic & puzzles', 'Tech & code', 'Icebreakers', 'Creative thinking'];

const ChallengeCard = memo(function ChallengeCard({ ch, disabled, onLaunch }) {
  return (
    <div
      className={`p-4 rounded-2xl border space-y-3 transition ${
        ch.locked
          ? 'bg-slate-900/50 border-slate-800/60 opacity-60'
          : 'bg-slate-900 border-slate-800'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 text-[11px] font-medium">
          {ch.uiLabel}
        </span>
        <span className="text-xs font-bold text-emerald-400">+{ch.basePoints} XP</span>
      </div>

      <div>
        <h2 className="text-base font-bold">{ch.title}</h2>
        <p className="text-xs text-slate-400 mt-1">{ch.description}</p>
      </div>

      <div className="flex items-center justify-between pt-1">
        <div className="flex items-center gap-3 text-[11px] text-slate-400">
          <span className="inline-flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" />
            {Math.floor(ch.timeLimitSec / 60)}m
          </span>
          <span className="inline-flex items-center gap-1 capitalize">
            <Users className="w-3.5 h-3.5" />
            {ch.difficulty}
          </span>
        </div>

        {ch.locked ? (
          <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-800 text-slate-400 text-xs font-semibold">
            <Lock className="w-3.5 h-3.5" />
            Level {ch.level}
          </span>
        ) : (
          <button
            type="button"
            disabled={disabled}
            onClick={() => onLaunch(ch)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-semibold transition"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Launch
          </button>
        )}
      </div>
    </div>
  );
});

export default function Challenges() {
  const { eventCode } = useAuth();
  const { event, activeSession } = useGameState();
  const [challenges, setChallenges] = useState([]);
  const [myLevel, setMyLevel] = useState(1);
  const [activeCat, setActiveCat] = useState('All');
  const [loading, setLoading] = useState(true);
  const [selectedChallenge, setSelectedChallenge] = useState(null);

  const loadChallenges = useCallback(async () => {
    try {
      const data = await challengeService.listChallenges(eventCode);
      setChallenges(data.challenges || []);
      setMyLevel(data.myLevel || 1);
    } catch {
      // Handled gracefully
    } finally {
      setLoading(false);
    }
  }, [eventCode]);

  useSocket({ onPoll: loadChallenges });

  useEffect(() => {
    loadChallenges();
  }, [loadChallenges]);

  const visibleChallenges = useMemo(
    () => (activeCat === 'All' ? challenges : challenges.filter((c) => c.uiLabel === activeCat)),
    [challenges, activeCat],
  );

  const disabled = event?.status === 'closed' || Boolean(activeSession);

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold flex items-center gap-2">
            <Zap className="w-5 h-5 text-indigo-400" />
            Pair Challenge Catalog
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Meet in person to exchange handshake codes and unlock split clues.
          </p>
        </div>
        <span className="px-2.5 py-1 rounded-full bg-slate-900 border border-slate-800 text-[11px] font-mono text-indigo-300 shrink-0">
          Lv {myLevel}
        </span>
      </div>

      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {UI_FILTERS.map((cat) => (
          <button
            type="button"
            key={cat}
            onClick={() => setActiveCat(cat)}
            className={`px-3 py-1.5 rounded-full text-xs whitespace-nowrap border transition ${
              activeCat === cat
                ? 'bg-indigo-600 border-indigo-400 text-white font-semibold'
                : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-32 rounded-2xl bg-slate-900 border border-slate-800 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {visibleChallenges.map((ch) => (
            <ChallengeCard
              key={ch.challengeId}
              ch={ch}
              disabled={disabled}
              onLaunch={setSelectedChallenge}
            />
          ))}
        </div>
      )}

      {selectedChallenge && (
        <ChallengeFlowModal
          eventCode={eventCode}
          challenge={selectedChallenge}
          onClose={() => setSelectedChallenge(null)}
        />
      )}
    </div>
  );
}
