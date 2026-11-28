import { memo, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, MapPin, RefreshCw, Send, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useGameState } from '../context/GameContext';
import { useSocket } from '../hooks/useSocket';
import * as matchService from '../services/matchService';
import * as challengeService from '../services/challengeService';
import ChallengeFlowModal from '../components/session/ChallengeFlowModal';
import { getAvatarObj } from '../utils/avatar';

const MatchCard = memo(function MatchCard({ item, disabled, onConnect }) {
  const { candidate, score, reason, icebreakers } = item;
  const av = getAvatarObj(candidate.userId);

  return (
    <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className={`w-12 h-12 rounded-full ${av.bg} flex items-center justify-center text-xl shrink-0`}>
            {av.emoji}
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-bold truncate">{candidate.name}</h3>
            <p className="text-xs text-indigo-300 font-medium truncate">
              {candidate.role} · {candidate.college}
            </p>
          </div>
        </div>

        <span className="px-2.5 py-1 rounded-full bg-indigo-500/20 border border-indigo-500/40 text-indigo-200 text-xs font-bold shrink-0">
          {score}% Match
        </span>
      </div>

      <p className="text-xs text-slate-300 bg-slate-950/80 border border-slate-800/80 rounded-xl p-2.5">
        ✨ {reason}
      </p>

      {Array.isArray(icebreakers) && icebreakers.length > 0 && (
        <p className="text-[11px] text-emerald-300/90 px-1">💬 {icebreakers[0]}</p>
      )}

      <div className="flex flex-wrap gap-1.5">
        {candidate.strongestSkill && (
          <span className="px-2 py-0.5 rounded-full text-[11px] border bg-indigo-600/25 border-indigo-400/50 text-indigo-200 font-medium">
            ★ {candidate.strongestSkill}
          </span>
        )}
        {(candidate.skills || [])
          .filter((tag) => tag !== candidate.strongestSkill)
          .map((tag) => (
            <span
              key={tag}
              className="px-2 py-0.5 rounded-full text-[11px] border bg-slate-950 border-slate-800 text-slate-300"
            >
              {tag}
            </span>
          ))}
      </div>

      <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-slate-400">
        <span className="inline-flex items-center gap-1 truncate">
          <MapPin className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          {candidate.appearanceHint}
        </span>

        <button
          type="button"
          disabled={disabled}
          onClick={() => onConnect(candidate)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-semibold shrink-0 transition"
        >
          <Send className="w-3.5 h-3.5" />
          Connect
        </button>
      </div>
    </div>
  );
});

export default function Discover() {
  const { eventCode } = useAuth();
  const { event, activeSession } = useGameState();

  const [matches, setMatches] = useState([]);
  const [challenges, setChallenges] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [banner, setBanner] = useState('');
  const [pickerPartner, setPickerPartner] = useState(null);
  const [flowChallenge, setFlowChallenge] = useState(null);

  const loadMatches = useCallback(async () => {
    try {
      const [mData, cData] = await Promise.all([
        matchService.getMatches(eventCode),
        challengeService.listChallenges(eventCode),
      ]);
      setMatches(mData.matches || []);
      setChallenges((cData.challenges || []).filter((c) => !c.locked));
    } catch (err) {
      setBanner(err.friendlyMessage || 'Could not load matches');
    } finally {
      setLoading(false);
    }
  }, [eventCode]);

  useSocket({ onPoll: loadMatches });

  useEffect(() => {
    loadMatches();
  }, [loadMatches]);

  const handleRefreshMatches = async () => {
    setBanner('');
    setRefreshing(true);
    try {
      await matchService.refreshMatches(eventCode);
      const mData = await matchService.getMatches(eventCode);
      setMatches(mData.matches || []);
    } catch (err) {
      setBanner(err.friendlyMessage || 'Wait a minute before refreshing matches again');
    } finally {
      setRefreshing(false);
    }
  };

  const eventClosed = event?.status === 'closed';

  return (
    <div className="space-y-5">
      {activeSession && (
        <Link
          to={`/session/${activeSession.sessionId}`}
          className="block p-3.5 rounded-xl bg-emerald-600/20 border border-emerald-500/40 text-emerald-200 text-xs font-semibold flex items-center justify-between"
        >
          <span>Active session in progress ({activeSession.status})</span>
          <span>Resume →</span>
        </Link>
      )}

      {banner && (
        <div className="p-3.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-200 text-xs flex items-start justify-between gap-2">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span>{banner}</span>
          </div>
          <button type="button" onClick={() => setBanner('')} className="font-semibold">
            ✕
          </button>
        </div>
      )}

      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-indigo-400" />
          <h1 className="text-base font-bold">Top 5 AI Partner Matches</h1>
        </div>
        <button
          type="button"
          disabled={refreshing}
          onClick={handleRefreshMatches}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs text-slate-200 disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          Refresh matches
        </button>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-40 rounded-2xl bg-slate-900 border border-slate-800 animate-pulse" />
          ))}
        </div>
      ) : matches.length === 0 ? (
        <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 text-center text-xs text-slate-400">
          No new matches right now. More attendees will appear as they join {eventCode}!
        </div>
      ) : (
        <div className="space-y-3">
          {matches.map((item) => (
            <MatchCard
              key={item.candidate.userId}
              item={item}
              disabled={eventClosed || Boolean(activeSession)}
              onConnect={(cand) => setPickerPartner(cand)}
            />
          ))}
        </div>
      )}

      {pickerPartner && !flowChallenge && (
        <div className="fixed inset-0 z-40 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-4">
          <div className="w-full max-w-md bg-slate-900 border border-slate-700 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Invite {pickerPartner.name}</h3>
              <button
                type="button"
                onClick={() => setPickerPartner(null)}
                className="text-xs text-slate-400 hover:text-white"
              >
                Close
              </button>
            </div>
            <p className="text-xs text-slate-400">Pick an unlocked challenge to play together:</p>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {challenges.map((ch) => (
                <button
                  type="button"
                  key={ch.challengeId}
                  onClick={() => setFlowChallenge(ch)}
                  className="w-full text-left p-3 rounded-xl bg-slate-950 border border-slate-800 hover:border-indigo-400 transition"
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-indigo-300 font-semibold">{ch.uiLabel}</span>
                    <span className="text-emerald-400 font-bold">+{ch.basePoints} XP</span>
                  </div>
                  <p className="text-sm font-semibold mt-0.5">{ch.title}</p>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {flowChallenge && (
        <ChallengeFlowModal
          eventCode={eventCode}
          challenge={flowChallenge}
          preselectedPartner={pickerPartner}
          onClose={() => {
            setFlowChallenge(null);
            setPickerPartner(null);
          }}
        />
      )}
    </div>
  );
}
