import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Clock, Sparkles, X } from 'lucide-react';
import { useGameActions, useGameState } from '../../context/GameContext';
import * as sessionService from '../../services/sessionService';

function formatCountdown(expiresAt, now) {
  if (!expiresAt) return '5:00';
  const sec = Math.max(0, Math.floor((new Date(expiresAt).getTime() - now) / 1000));
  const m = Math.floor(sec / 60);
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

export default function IncomingInviteSheet() {
  const navigate = useNavigate();
  const { pendingInvites, event } = useGameState();
  const { dispatch, refreshActiveSession } = useGameActions();
  const [now, setNow] = useState(Date.now());
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!pendingInvites.length) return undefined;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [pendingInvites.length]);

  const activeInvites = pendingInvites.filter(
    (inv) => !inv.expiresAt || new Date(inv.expiresAt).getTime() > now,
  );
  if (!activeInvites.length) return null;

  const invite = activeInvites[0];

  const handleAccept = async () => {
    if (event?.status === 'closed') return;
    setError('');
    setBusyId(invite.sessionId);
    try {
      const matched = await sessionService.acceptSession(invite.sessionId);
      dispatch({ type: 'REMOVE_INVITE', sessionId: invite.sessionId });
      dispatch({
        type: 'PATCH_ACTIVE_SESSION',
        patch: {
          sessionId: matched.sessionId,
          status: 'matched',
          partner: matched.partner,
          meetingPoint: matched.meetingPoint,
          inviterNote: matched.inviterNote,
          icebreaker: matched.icebreaker,
          myCode: matched.myCode,
          expiresAt: matched.expiresAt,
          handshake: { doneA: false, doneB: false, wrongLeft: 3 },
        },
      });
      await refreshActiveSession();
      navigate(`/session/${matched.sessionId}`);
    } catch (err) {
      if (err.isConflict || err.errorCode === 'INVITE_TAKEN' || err.errorCode === 'SESSION_EXPIRED') {
        dispatch({ type: 'REMOVE_INVITE', sessionId: invite.sessionId });
      }
      setError(err.friendlyMessage || 'Could not accept invite');
    } finally {
      setBusyId(null);
    }
  };

  const handleDecline = async () => {
    setBusyId(invite.sessionId);
    try {
      await sessionService.declineSession(invite.sessionId);
    } catch {
      // Ignore network errors on dismiss
    } finally {
      dispatch({ type: 'REMOVE_INVITE', sessionId: invite.sessionId });
      setBusyId(null);
      setError('');
    }
  };

  return (
    <div className="fixed bottom-20 inset-x-0 z-40 px-4 pointer-events-none">
      <div className="max-w-md mx-auto bg-slate-900 border border-indigo-500/50 shadow-2xl shadow-indigo-950/60 rounded-2xl p-4 space-y-3 pointer-events-auto">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 text-[10px] font-semibold">
              <Sparkles className="w-3 h-3" />
              Incoming Pair Invite
            </span>
            <h3 className="text-sm font-bold mt-1 truncate">
              {invite.inviter?.name} invited you!
            </h3>
            <p className="text-xs text-slate-400 truncate">
              {invite.inviter?.role} · {invite.inviter?.college}
            </p>
          </div>
          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/15 text-amber-300 text-xs font-mono shrink-0">
            <Clock className="w-3.5 h-3.5" />
            {formatCountdown(invite.expiresAt, now)}
          </span>
        </div>

        <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-white truncate">
              {invite.challenge?.title}
            </span>
            <span className="text-xs font-bold text-emerald-400 shrink-0">
              +{invite.challenge?.basePoints} XP
            </span>
          </div>
          <p className="text-[11px] text-indigo-300">
            {invite.challenge?.uiLabel || invite.challenge?.category} · {invite.challenge?.difficulty}
          </p>
          {invite.inviterNote && (
            <p className="text-[11px] text-slate-300 italic">"{invite.inviterNote}"</p>
          )}
        </div>

        {error && (
          <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-2.5 py-1.5">
            {error}
          </p>
        )}

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={busyId === invite.sessionId}
            onClick={handleDecline}
            className="py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold inline-flex items-center justify-center gap-1"
          >
            <X className="w-3.5 h-3.5" />
            Not now
          </button>
          <button
            type="button"
            disabled={busyId === invite.sessionId || event?.status === 'closed'}
            onClick={handleAccept}
            className="py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold"
          >
            {busyId === invite.sessionId ? 'Joining...' : 'Accept'}
          </button>
        </div>
      </div>
    </div>
  );
}
