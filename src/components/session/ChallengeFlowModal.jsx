import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, Clock, Sparkles, Users, X } from 'lucide-react';
import * as matchService from '../../services/matchService';
import * as sessionService from '../../services/sessionService';
import { useGameActions, useGameState } from '../../context/GameContext';
import { getAvatarObj } from '../../utils/avatar';

function formatTimer(expiresAt, now) {
  if (!expiresAt) return '5:00';
  const sec = Math.max(0, Math.floor((new Date(expiresAt).getTime() - now) / 1000));
  const m = Math.floor(sec / 60);
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

export default function ChallengeFlowModal({
  eventCode,
  challenge,
  preselectedPartner = null,
  onClose,
}) {
  const navigate = useNavigate();
  const { activeSession } = useGameState();
  const { dispatch, refreshActiveSession } = useGameActions();

  const [step, setStep] = useState(preselectedPartner ? 2 : 1);
  const [matches, setMatches] = useState([]);
  const [loadingMatches, setLoadingMatches] = useState(false);
  const [selectedPartner, setSelectedPartner] = useState(preselectedPartner);
  const [inviterNote, setInviterNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [waitingSession, setWaitingSession] = useState(null);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (step !== 2 || preselectedPartner) return;
    setLoadingMatches(true);
    matchService
      .getMatches(eventCode)
      .then((data) => setMatches(data.matches || []))
      .catch(() => {})
      .finally(() => setLoadingMatches(false));
  }, [step, eventCode, preselectedPartner]);

  useEffect(() => {
    if (!waitingSession) return undefined;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [waitingSession]);

  // Advance to Step 4/Arena immediately when partner accepts via socket
  useEffect(() => {
    if (
      waitingSession &&
      activeSession?.sessionId === waitingSession.sessionId &&
      (activeSession.status === 'matched' || activeSession.status === 'active')
    ) {
      onClose();
      navigate(`/session/${waitingSession.sessionId}`);
    }
  }, [waitingSession, activeSession, navigate, onClose]);

  const handleSendInvite = async (targetUserId) => {
    setError('');
    setSubmitting(true);
    try {
      const res = await sessionService.createSession({
        eventCode,
        challengeId: challenge.challengeId || challenge._id,
        targetUserId: targetUserId || null,
        inviterNote: inviterNote.trim() || null,
      });
      await refreshActiveSession();
      setWaitingSession({
        sessionId: res.sessionId,
        expiresAt: res.expiresAt,
        targetName: selectedPartner?.name || null,
      });
      setStep(3);
    } catch (err) {
      setError(err.friendlyMessage || 'Could not send invite');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelWaiting = async () => {
    if (!waitingSession) return onClose();
    setSubmitting(true);
    try {
      await sessionService.cancelSession(waitingSession.sessionId);
      dispatch({ type: 'SET_ACTIVE_SESSION', session: null });
      onClose();
    } catch (err) {
      setError(err.friendlyMessage || 'Could not cancel invite');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-4">
      <div className="w-full max-w-md bg-slate-900 border border-slate-700 rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 text-[11px] font-semibold">
            {challenge.uiLabel || challenge.category} · +{challenge.basePoints} XP
          </span>
          <button
            type="button"
            onClick={waitingSession ? handleCancelWaiting : onClose}
            className="text-slate-400 hover:text-white p-1"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/40 text-red-300 text-xs">
            {error}
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <div>
              <h2 className="text-lg font-bold">{challenge.title}</h2>
              <p className="text-xs text-slate-400 mt-1">{challenge.description}</p>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                <p className="text-slate-400">Difficulty</p>
                <p className="font-semibold capitalize mt-0.5">{challenge.difficulty}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                <p className="text-slate-400">Time Limit</p>
                <p className="font-semibold mt-0.5">
                  {Math.floor((challenge.timeLimitSec || 300) / 60)} min
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setStep(2)}
              className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 font-semibold text-sm transition"
            >
              Pick Puzzle Partner →
            </button>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <div>
              <h3 className="text-base font-bold">Pick Your Puzzle Partner</h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Invite a top match directly or open the invite to everyone free.
              </p>
            </div>

            {preselectedPartner ? (
              <div className="p-3 rounded-xl bg-indigo-600/15 border border-indigo-400/50 flex items-center gap-3">
                <div
                  className={`w-10 h-10 rounded-full ${getAvatarObj(preselectedPartner.userId).bg} flex items-center justify-center text-lg shrink-0`}
                >
                  {getAvatarObj(preselectedPartner.userId).emoji}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold truncate">{preselectedPartner.name}</p>
                  <p className="text-xs text-indigo-300 truncate">
                    {preselectedPartner.role} · {preselectedPartner.college}
                  </p>
                </div>
              </div>
            ) : loadingMatches ? (
              <div className="space-y-2">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-14 rounded-xl bg-slate-950 animate-pulse border border-slate-800" />
                ))}
              </div>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto">
                {matches.map(({ candidate, score }) => {
                  const av = getAvatarObj(candidate.userId);
                  const isSel = selectedPartner?.userId === candidate.userId;
                  return (
                    <button
                      type="button"
                      key={candidate.userId}
                      onClick={() => setSelectedPartner(candidate)}
                      className={`w-full text-left p-3 rounded-xl border flex items-center justify-between gap-2 transition ${
                        isSel
                          ? 'bg-indigo-600/20 border-indigo-400'
                          : 'bg-slate-950 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className={`w-9 h-9 rounded-full ${av.bg} flex items-center justify-center shrink-0`}>
                          {av.emoji}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate">{candidate.name}</p>
                          <p className="text-[11px] text-slate-400 truncate">
                            {candidate.role} · {candidate.strongestSkill}
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-bold text-indigo-300 shrink-0">{score}%</span>
                    </button>
                  );
                })}
              </div>
            )}

            <input
              type="text"
              maxLength={80}
              value={inviterNote}
              onChange={(e) => setInviterNote(e.target.value)}
              placeholder="Optional note (e.g. Meet near coffee bar!)"
              className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs"
            />

            <div className="space-y-2">
              {selectedPartner && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleSendInvite(selectedPartner.userId)}
                  className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 font-semibold text-sm inline-flex items-center justify-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {submitting ? 'Sending...' : `Invite ${selectedPartner.name}`}
                </button>
              )}

              {!preselectedPartner && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleSendInvite(null)}
                  className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 font-semibold text-xs inline-flex items-center justify-center gap-1.5"
                >
                  <Users className="w-3.5 h-3.5" />
                  Invite everyone free
                </button>
              )}
            </div>
          </div>
        )}

        {step === 3 && waitingSession && (
          <div className="text-center space-y-4 py-2">
            <div className="w-12 h-12 rounded-full bg-indigo-500/20 text-indigo-300 flex items-center justify-center mx-auto">
              <Sparkles className="w-6 h-6 animate-pulse" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-bold">
                {waitingSession.targetName
                  ? `Waiting for ${waitingSession.targetName}…`
                  : 'Waiting for a partner…'}
              </h3>
              <p className="inline-flex items-center gap-1 text-xs font-mono text-amber-300">
                <Clock className="w-3.5 h-3.5" />
                {formatTimer(waitingSession.expiresAt, now)}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={handleCancelWaiting}
                className="py-2.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-red-300 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  navigate(`/session/${waitingSession.sessionId}`);
                }}
                className="py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold"
              >
                Open Waiting Room
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
