import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  Clock,
  KeyRound,
  Lightbulb,
  MapPin,
  Sparkles,
  Users,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useGameActions, useGameState } from '../context/GameContext';
import * as sessionService from '../services/sessionService';
import { getAvatarObj } from '../utils/avatar';

function formatRemaining(expiresAt, now) {
  if (!expiresAt) return '00:00';
  const diff = Math.max(0, Math.floor((new Date(expiresAt).getTime() - now) / 1000));
  const mins = String(Math.floor(diff / 60)).padStart(2, '0');
  const secs = String(diff % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

export default function SessionArena() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { activeSession, lastResult, lastFailed } = useGameState();
  const { dispatch, refreshActiveSession } = useGameActions();

  const [now, setNow] = useState(Date.now());
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [wrongLeft, setWrongLeft] = useState(3);
  const [answerInput, setAnswerInput] = useState('');
  const [answerMsg, setAnswerMsg] = useState('');
  const [localHints, setLocalHints] = useState([]);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    refreshActiveSession().finally(() => setLoading(false));
  }, [id, refreshActiveSession]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (activeSession?.handshake?.wrongLeft !== undefined) {
      setWrongLeft(activeSession.handshake.wrongLeft);
    }
    if (Array.isArray(activeSession?.challenge?.hintsRevealed)) {
      setLocalHints(activeSession.challenge.hintsRevealed);
    }
  }, [activeSession]);

  const session = activeSession?.sessionId === id ? activeSession : null;
  const completedResult = lastResult?.sessionId === id ? lastResult : null;
  const failedOutcome = lastFailed?.sessionId === id ? lastFailed : null;

  const handleCancel = async () => {
    setBusy(true);
    try {
      await sessionService.cancelSession(id);
      dispatch({ type: 'SET_ACTIVE_SESSION', session: null });
      navigate('/challenges', { replace: true });
    } catch (err) {
      setAnswerMsg(err.friendlyMessage || 'Could not cancel session');
    } finally {
      setBusy(false);
    }
  };

  const handleHandshake = async (e) => {
    e.preventDefault();
    setPinError('');
    setBusy(true);
    try {
      const res = await sessionService.submitHandshake(id, pinInput.trim());
      setPinInput('');
      if (res.status === 'active') {
        await refreshActiveSession();
      } else {
        dispatch({
          type: 'PATCH_ACTIVE_SESSION',
          patch: { handshake: { doneA: res.doneA, doneB: res.doneB, wrongLeft: res.wrongLeft } },
        });
      }
    } catch (err) {
      const left = err.response?.data?.wrongLeft;
      if (typeof left === 'number') setWrongLeft(left);
      if (err.response?.data?.status === 'abandoned') {
        await refreshActiveSession();
      }
      setPinError(err.friendlyMessage || 'Incorrect handshake code');
    } finally {
      setBusy(false);
    }
  };

  const handleHint = async () => {
    setBusy(true);
    setAnswerMsg('');
    try {
      const res = await sessionService.requestHint(id);
      setLocalHints((prev) => [...prev, res.hint]);
      dispatch({
        type: 'PATCH_ACTIVE_SESSION',
        patch: { hintsUsed: res.hintsUsed },
      });
    } catch (err) {
      setAnswerMsg(err.friendlyMessage || 'No hints remaining');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitAnswer = async (e) => {
    e.preventDefault();
    setAnswerMsg('');
    setBusy(true);
    try {
      const res = await sessionService.submitAnswer(id, answerInput);
      if (res.status === 'pending_review') {
        dispatch({
          type: 'PATCH_ACTIVE_SESSION',
          patch: { status: 'pending_review', mySubmitted: true },
        });
      } else if (res.status === 'failed') {
        dispatch({
          type: 'SESSION_FAILED',
          payload: { sessionId: id, reason: 'TOO_MANY_ATTEMPTS' },
        });
      } else if (res.correct) {
        if (res.waiting) {
          dispatch({
            type: 'PATCH_ACTIVE_SESSION',
            patch: { mySubmitted: true },
          });
          setAnswerMsg('Correct! Waiting for your partner to submit.');
        } else {
          await refreshActiveSession();
        }
      } else {
        dispatch({
          type: 'PATCH_ACTIVE_SESSION',
          patch: { attemptsLeft: res.attemptsLeft },
        });
        setAnswerMsg(`Incorrect answer. ${res.attemptsLeft} attempt(s) left.`);
      }
    } catch (err) {
      setAnswerMsg(err.friendlyMessage || 'Submission failed');
    } finally {
      setBusy(false);
    }
  };

  if (loading && !session && !completedResult && !failedOutcome) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center">
        <div className="w-6 h-6 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const ch = session?.challenge;
  const partner = session?.partner;
  const myAv = getAvatarObj(user?.userId);
  const partnerAv = getAvatarObj(partner?.userId);
  const clue = session?.myClue;

  return (
    <div className="min-h-screen bg-slate-950 text-white px-4 py-5">
      <div className="max-w-xl mx-auto space-y-4">
        <div className="flex items-center justify-between gap-2 bg-slate-900 border border-slate-800 rounded-2xl px-4 py-3">
          <Link
            to="/discover"
            className="inline-flex items-center gap-1.5 text-xs text-slate-300 hover:text-white"
          >
            <ArrowLeft className="w-4 h-4" />
            Exit Arena
          </Link>

          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 text-[11px] font-mono uppercase">
              {completedResult ? 'completed' : failedOutcome ? 'failed' : session?.status || 'ended'}
            </span>

            {session?.expiresAt && !completedResult && !failedOutcome && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-300 text-xs font-mono">
                <Clock className="w-3.5 h-3.5" />
                {formatRemaining(session.expiresAt, now)}
              </span>
            )}
          </div>
        </div>

        {session && (
          <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className={`w-10 h-10 rounded-full ${myAv.bg} flex items-center justify-center text-lg shrink-0`}>
                {myAv.emoji}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold truncate">{user?.name || 'You'}</p>
                <p className="text-[11px] text-slate-400">Player {session.myRole}</p>
              </div>
            </div>

            <span className="px-2.5 py-1 rounded-full bg-slate-950 border border-slate-800 text-[11px] font-semibold text-indigo-300 shrink-0">
              {ch?.uiLabel || ch?.category}
            </span>

            <div className="flex items-center gap-2.5 min-w-0 text-right">
              <div className="min-w-0">
                <p className="text-xs font-bold truncate">{partner?.name || 'Waiting...'}</p>
                <p className="text-[11px] text-slate-400">
                  Player {session.myRole === 'A' ? 'B' : 'A'}
                </p>
              </div>
              <div className={`w-10 h-10 rounded-full ${partnerAv.bg} flex items-center justify-center text-lg shrink-0`}>
                {partnerAv.emoji}
              </div>
            </div>
          </div>
        )}

        {session?.status === 'open' && (
          <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 text-center space-y-4">
            <Users className="w-10 h-10 text-indigo-400 animate-pulse mx-auto" />
            <div className="space-y-1">
              <h2 className="text-lg font-bold">Waiting for partner…</h2>
              <p className="text-xs text-slate-400">
                Invite for <strong className="text-white">{ch?.title}</strong> is live.
              </p>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={handleCancel}
              className="px-4 py-2.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-red-300 text-xs font-semibold"
            >
              Cancel Invite
            </button>
          </div>
        )}

        {session?.status === 'matched' && (
          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-indigo-300">
                <KeyRound className="w-5 h-5" />
                <h2 className="text-base font-bold">Meet & Exchange Handshake Codes</h2>
              </div>
              <span className="text-[11px] text-slate-400">{wrongLeft} tries left</span>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5 text-xs">
              <p className="text-slate-300">
                Meet <strong className="text-white">{partner?.name}</strong> ({partner?.role} · {partner?.college})
              </p>
              {session.meetingPoint && (
                <p className="text-cyan-300 inline-flex items-start gap-1">
                  <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>
                    <strong>{session.meetingPoint.name}</strong> — {session.meetingPoint.detail}
                  </span>
                </p>
              )}
              <p className="text-indigo-300">Spot them: {partner?.appearanceHint}</p>
              {session.icebreaker && (
                <p className="text-emerald-300 pt-1">💬 Icebreaker: {session.icebreaker}</p>
              )}
            </div>

            <div className="p-4 rounded-xl bg-indigo-600/15 border border-indigo-500/30 text-center">
              <p className="text-[11px] uppercase tracking-wider text-indigo-300">
                Your Handshake Code (Show to Partner)
              </p>
              <p className="text-3xl font-mono font-extrabold tracking-[0.35em] mt-1">
                {session.myCode}
              </p>
            </div>

            <div className="flex justify-between text-[11px] text-slate-400 px-1">
              <span>Player A verified: {session.handshake?.doneA ? '✓' : 'Pending'}</span>
              <span>Player B verified: {session.handshake?.doneB ? '✓' : 'Pending'}</span>
            </div>

            {pinError && (
              <div className="p-3 rounded-lg bg-red-500/15 border border-red-500/40 text-red-300 text-xs">
                {pinError}
              </div>
            )}

            <form onSubmit={handleHandshake} className="space-y-3">
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                required
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
                placeholder="Enter partner's 4-digit code"
                className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 text-center text-xl font-mono tracking-[0.3em]"
              />
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleCancel}
                  className="py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold"
                >
                  Quit
                </button>
                <button
                  type="submit"
                  disabled={busy || pinInput.length !== 4}
                  className="col-span-2 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 font-semibold text-sm"
                >
                  {busy ? 'Verifying...' : 'Verify Handshake'}
                </button>
              </div>
            </form>
          </div>
        )}

        {session?.status === 'active' && clue && (
          <div className="space-y-4">
            <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-indigo-300">{clue.heading}</span>
                <span className="text-[11px] text-slate-400">Your clue only</span>
              </div>

              {clue.format === 'code' ? (
                <pre className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-emerald-300 overflow-x-auto whitespace-pre-wrap">
                  {clue.display}
                </pre>
              ) : clue.format === 'options' && Array.isArray(clue.options) ? (
                <div className="space-y-2">
                  <p className="text-sm font-semibold">{clue.display}</p>
                  <div className="grid grid-cols-1 gap-1.5">
                    {clue.options.map((opt) => (
                      <div
                        key={opt.code}
                        className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs flex items-center gap-2"
                      >
                        <span className="px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 font-mono font-bold">
                          {opt.code}
                        </span>
                        <span>{opt.label}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : clue.format === 'prompt' ? (
                <p className="p-3.5 rounded-xl bg-purple-950/30 border border-purple-500/30 text-sm text-purple-100">
                  {clue.display}
                </p>
              ) : (
                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 text-xl font-mono font-bold text-center text-amber-200 tracking-wide">
                  {clue.display}
                </div>
              )}

              {clue.helper && <p className="text-xs text-slate-400">{clue.helper}</p>}
            </div>

            <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                  <Lightbulb className="w-4 h-4" />
                  Hints ({session.hintsUsed || 0}/{ch?.hintsTotal || 0})
                </span>
                {(session.hintsUsed || 0) < (ch?.hintsTotal || 0) && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleHint}
                    className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-200 text-[11px] font-medium"
                  >
                    Reveal Hint (-20 pts)
                  </button>
                )}
              </div>
              {localHints.length > 0 && (
                <ul className="space-y-1 text-xs text-slate-300 list-disc pl-4">
                  {localHints.map((h, i) => (
                    <li key={i}>{h}</li>
                  ))}
                </ul>
              )}
            </div>

            <form onSubmit={handleSubmitAnswer} className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold">Submit Answer</span>
                <span className="text-slate-400">
                  {session.partnerSubmitted
                    ? 'Partner has answered ✓'
                    : `${session.attemptsLeft} attempts left`}
                </span>
              </div>

              {answerMsg && (
                <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2">
                  {answerMsg}
                </p>
              )}

              {ch?.verification === 'photo_proof' ? (
                <textarea
                  rows={3}
                  minLength={10}
                  maxLength={200}
                  required
                  value={answerInput}
                  onChange={(e) => setAnswerInput(e.target.value)}
                  placeholder="Write your one-sentence pitch (10–200 chars)..."
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs"
                />
              ) : (
                <input
                  type="text"
                  required
                  disabled={session.mySubmitted}
                  value={answerInput}
                  onChange={(e) => setAnswerInput(e.target.value)}
                  placeholder="Type your answer..."
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm"
                />
              )}

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleCancel}
                  className="py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold"
                >
                  Quit
                </button>
                <button
                  type="submit"
                  disabled={busy || session.mySubmitted}
                  className="col-span-2 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 font-semibold text-sm"
                >
                  {session.mySubmitted ? 'Submitted ✓' : 'Submit Answer'}
                </button>
              </div>
            </form>
          </div>
        )}

        {session?.status === 'pending_review' && (
          <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 text-center space-y-4">
            <Sparkles className="w-10 h-10 text-pink-400 mx-auto" />
            <h2 className="text-lg font-bold">Sent for review</h2>
            <p className="text-xs text-slate-400">
              Organizers are reviewing your pitch. You're free to start another challenge meanwhile!
            </p>
            <Link
              to="/challenges"
              className="inline-block px-5 py-2.5 rounded-xl bg-indigo-600 text-xs font-semibold"
            >
              Browse More Challenges
            </Link>
          </div>
        )}

        {completedResult && (
          <div className="p-6 rounded-2xl bg-slate-900 border border-emerald-500/40 space-y-4">
            <div className="text-center space-y-1">
              <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto" />
              <h2 className="text-xl font-bold">Challenge Completed!</h2>
              <p className="text-2xl font-extrabold text-emerald-400">+{completedResult.total} XP</p>
            </div>

            {Array.isArray(completedResult.breakdownRows) && (
              <div className="space-y-1.5 bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs">
                {completedResult.breakdownRows.map((row) => (
                  <div key={row.label} className="flex justify-between">
                    <span className="text-slate-300">{row.label}</span>
                    <span className={row.amount >= 0 ? 'text-emerald-400 font-semibold' : 'text-amber-300'}>
                      {row.amount >= 0 ? `+${row.amount}` : row.amount}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {completedResult.newBadges?.length > 0 && (
              <div className="p-3 rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-xs flex items-center gap-2">
                <Award className="w-4 h-4 text-amber-400 shrink-0" />
                <span>Badges unlocked: {completedResult.newBadges.join(', ')}</span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 pt-1">
              <Link
                to="/dashboard"
                onClick={() => dispatch({ type: 'CLEAR_OUTCOME' })}
                className="py-2.5 rounded-xl bg-indigo-600 text-center text-xs font-semibold"
              >
                Dashboard
              </Link>
              <Link
                to="/leaderboard"
                onClick={() => dispatch({ type: 'CLEAR_OUTCOME' })}
                className="py-2.5 rounded-xl bg-slate-800 text-center text-xs font-semibold"
              >
                Leaderboard
              </Link>
            </div>
          </div>
        )}

        {(failedOutcome || (!session && !completedResult)) && (
          <div className="p-6 rounded-2xl bg-slate-900 border border-red-500/40 text-center space-y-4">
            <XCircle className="w-12 h-12 text-red-400 mx-auto" />
            <div className="space-y-1">
              <h2 className="text-xl font-bold">Session Ended</h2>
              <p className="text-xs text-red-300">
                {failedOutcome?.reason
                  ? `Ended (${failedOutcome.reason})`
                  : 'This session is no longer active.'}
              </p>
            </div>
            <Link
              to="/challenges"
              onClick={() => dispatch({ type: 'CLEAR_OUTCOME' })}
              className="inline-block px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold"
            >
              Try another challenge
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
