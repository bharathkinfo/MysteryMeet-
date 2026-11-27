import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Clock,
  KeyRound,
  Lightbulb,
  CheckCircle2,
  XCircle,
  Camera,
  Eye,
  Users,
  Sparkles,
} from "lucide-react";
import api, { USE_MOCKS } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { useSocket } from "../hooks/useSocket";
import {
  MOCK_AI_MATCHES,
  MOCK_CHALLENGES,
  getAvatarObj,
} from "../data/mockData";

export default function SessionArena() {
  const { id } = useParams();
  const { user, eventCode, sessions, setSessions, awardPoints, setPhotoProofs } =
    useAuth();

  const existingSession = sessions[id];

  const [session, setSession] = useState(
    () =>
      existingSession || {
        _id: id,
        status: "HANDSHAKE_PENDING",
        challenge: MOCK_CHALLENGES[0],
        playerA: {
          _id: user?._id || "u_mock_1",
          name: user?.name || "You",
          role: user?.role || "Frontend",
          avatar: user?.avatar || "av1",
          appearanceHint: user?.appearanceHint || "Near main stage",
        },
        playerB: MOCK_AI_MATCHES[0],
        handshakePin: "4829",
        joinDeadline: Date.now() + 180000,
        puzzleDeadline: null,
        activePerspective: "A",
        hintsRevealed: 0,
        selectedOption: null,
        photoCaption: "",
      }
  );

  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState("");
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    setSessions((prev) => ({ ...prev, [id]: session }));
  }, [id, session, setSessions]);

  useEffect(() => {
    const interval = setInterval(() => {
      const current = Date.now();
      setNow(current);

      setSession((prev) => {
        if (
          (prev.status === "OPEN" ||
            prev.status === "ACCEPTED" ||
            prev.status === "HANDSHAKE_PENDING") &&
          prev.joinDeadline &&
          current >= prev.joinDeadline
        ) {
          return { ...prev, status: "FAILED", failReason: "Meetup handshake timer expired." };
        }
        if (
          prev.status === "ACTIVE" &&
          prev.puzzleDeadline &&
          current >= prev.puzzleDeadline
        ) {
          return { ...prev, status: "FAILED", failReason: "Challenge timer ran out!" };
        }
        return prev;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, []);

  const pollSession = useCallback(async () => {
    if (USE_MOCKS) return;
    try {
      const { data } = await api.get(`/sessions/${id}`);
      if (data?.session) setSession(data.session);
    } catch {
      // Ignore transient poll errors
    }
  }, [id]);

  const { subscribe } = useSocket({
    eventCode,
    sessionId: id,
    onPoll: pollSession,
  });

  useEffect(() => {
    return subscribe("session:update", (updated) => {
      if (updated?._id === id) {
        setSession((prev) => ({ ...prev, ...updated }));
      }
    });
  }, [subscribe, id]);

  const formatRemaining = (deadline) => {
    if (!deadline) return "00:00";
    const diff = Math.max(0, Math.floor((deadline - now) / 1000));
    const mins = String(Math.floor(diff / 60)).padStart(2, "0");
    const secs = String(diff % 60).padStart(2, "0");
    return `${mins}:${secs}`;
  };

  const simulatePartnerAccept = () => {
    setSession((prev) => ({
      ...prev,
      status: "HANDSHAKE_PENDING",
    }));
  };

  const handleVerifyHandshake = async (e) => {
    e.preventDefault();
    setPinError("");

    if (!USE_MOCKS) {
      try {
        const { data } = await api.post(`/sessions/${id}/handshake`, {
          pin: pinInput.trim(),
        });
        setSession(data.session);
        return;
      } catch (err) {
        setPinError(err.friendlyMessage || "Incorrect 4-digit PIN.");
        return;
      }
    }

    if (pinInput.trim() !== session.handshakePin) {
      setPinError(
        `PIN mismatch. Ask your partner for their 4-digit code (Hint for demo: ${session.handshakePin}).`
      );
      return;
    }

    setSession((prev) => ({
      ...prev,
      status: "ACTIVE",
      puzzleDeadline: Date.now() + prev.challenge.durationSec * 1000,
    }));
  };

  const revealNextHint = () => {
    setSession((prev) => ({
      ...prev,
      hintsRevealed: Math.min(
        prev.challenge.hints.length,
        prev.hintsRevealed + 1
      ),
    }));
  };

  const handleSubmitSolution = async () => {
    const ch = session.challenge;

    if (ch.requiresPhotoProof) {
      const caption =
        session.photoCaption.trim() ||
        "Client -> API Gateway -> Worker Queue diagram selfie!";
      setSession((prev) => ({
        ...prev,
        status: "SUBMITTED",
        photoCaption: caption,
      }));
      setPhotoProofs((prev) => [
        {
          _id: `proof_${Date.now()}`,
          sessionId: session._id,
          challengeTitle: ch.title,
          playerAName: session.playerA.name,
          playerBName: session.playerB.name,
          caption,
          imageUrl:
            "https://images.unsplash.com/photo-1531403009284-440f080d1e12?auto=format&fit=crop&w=800&q=80",
          points: ch.points,
          status: "pending",
          submittedAt: "Just now",
        },
        ...prev,
      ]);
      return;
    }

    if (session.selectedOption === null) return;

    const isCorrect = session.selectedOption === ch.correctOptionIndex;

    if (!USE_MOCKS) {
      try {
        const { data } = await api.post(`/sessions/${id}/submit`, {
          selectedOption: session.selectedOption,
        });
        setSession(data.session);
        return;
      } catch {
        // Fallback handled below
      }
    }

    if (isCorrect) {
      const hintPenalty = session.hintsRevealed * 15;
      const earned = Math.max(50, ch.points - hintPenalty);
      setSession((prev) => ({
        ...prev,
        status: "COMPLETED",
        earnedPoints: earned,
      }));
      awardPoints(
        earned,
        `Completed: ${ch.title} (with ${session.playerB.name})`,
        ch.category === "System Design" ? "b_architect" : "b_speedrunner"
      );
    } else {
      setSession((prev) => ({
        ...prev,
        status: "FAILED",
        failReason: "Incorrect solution submitted. Try another challenge!",
      }));
    }
  };

  const ch = session.challenge;
  const activeClue =
    session.activePerspective === "A" ? ch.clueA : ch.clueB;
  const avatarA = getAvatarObj(session.playerA?.avatar);
  const avatarB = getAvatarObj(session.playerB?.avatar);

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
            <span className="px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 text-[11px] font-mono">
              {session.status}
            </span>

            {(session.status === "OPEN" ||
              session.status === "HANDSHAKE_PENDING") && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-300 text-xs font-mono">
                <Clock className="w-3.5 h-3.5" />
                {formatRemaining(session.joinDeadline)}
              </span>
            )}

            {session.status === "ACTIVE" && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 text-xs font-mono">
                <Clock className="w-3.5 h-3.5" />
                {formatRemaining(session.puzzleDeadline)}
              </span>
            )}
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-10 h-10 rounded-full ${avatarA.bg} flex items-center justify-center text-lg shrink-0`}
            >
              {avatarA.emoji}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold truncate">{session.playerA.name}</p>
              <p className="text-[11px] text-slate-400">Player A</p>
            </div>
          </div>

          <div className="text-center shrink-0">
            <span className="px-2.5 py-1 rounded-full bg-slate-950 border border-slate-800 text-[11px] font-semibold text-indigo-300">
              {ch.category}
            </span>
          </div>

          <div className="flex items-center gap-2.5 min-w-0 text-right">
            <div className="min-w-0">
              <p className="text-xs font-bold truncate">{session.playerB.name}</p>
              <p className="text-[11px] text-slate-400">Player B</p>
            </div>
            <div
              className={`w-10 h-10 rounded-full ${avatarB.bg} flex items-center justify-center text-lg shrink-0`}
            >
              {avatarB.emoji}
            </div>
          </div>
        </div>

        {session.status === "OPEN" && (
          <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-indigo-500/20 text-indigo-300 flex items-center justify-center mx-auto">
              <Users className="w-6 h-6 animate-pulse" />
            </div>
            <div className="space-y-1">
              <h2 className="text-lg font-bold">Waiting in Lobby...</h2>
              <p className="text-xs text-slate-400 max-w-sm mx-auto">
                Your invite for <strong className="text-white">{ch.title}</strong>{" "}
                is live. Once your partner accepts, you'll receive a 4-digit
                physical handshake PIN.
              </p>
            </div>

            {USE_MOCKS && (
              <button
                type="button"
                onClick={simulatePartnerAccept}
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold transition"
              >
                Simulate Partner Accepting Invite →
              </button>
            )}
          </div>
        )}

        {(session.status === "ACCEPTED" ||
          session.status === "HANDSHAKE_PENDING") && (
          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
            <div className="flex items-center gap-2 text-indigo-300">
              <KeyRound className="w-5 h-5" />
              <h2 className="text-base font-bold">
                Step 1: 4-Digit Physical Handshake
              </h2>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5 text-xs">
              <p className="text-slate-300">
                Find <strong className="text-white">{session.playerB.name}</strong>{" "}
                in person to unlock the split clues:
              </p>
              <p className="text-indigo-300">
                📍 Look for: {session.playerB.appearanceHint}
              </p>
            </div>

            <div className="p-4 rounded-xl bg-indigo-600/15 border border-indigo-500/30 text-center">
              <p className="text-[11px] uppercase tracking-wider text-indigo-300">
                Your Handshake PIN (Show to Partner)
              </p>
              <p className="text-3xl font-mono font-extrabold tracking-[0.35em] mt-1">
                {session.handshakePin}
              </p>
            </div>

            {pinError && (
              <div className="p-3 rounded-lg bg-red-500/15 border border-red-500/40 text-red-300 text-xs">
                {pinError}
              </div>
            )}

            <form onSubmit={handleVerifyHandshake} className="space-y-3">
              <label className="block text-xs text-slate-300">
                Enter Partner's 4-Digit PIN to Start Arena
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                required
                value={pinInput}
                onChange={(e) =>
                  setPinInput(e.target.value.replace(/\\D/g, ""))
                }
                placeholder="e.g. 4829"
                className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 text-center text-xl font-mono tracking-[0.3em]"
              />
              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 font-semibold text-sm transition"
              >
                Verify Handshake & Unlock Clues
              </button>
            </form>
          </div>
        )}

        {session.status === "ACTIVE" && (
          <div className="space-y-4">
            {USE_MOCKS && (
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-900 border border-slate-800 text-xs">
                <span className="inline-flex items-center gap-1.5 text-slate-400">
                  <Eye className="w-3.5 h-3.5 text-indigo-400" />
                  Split-Screen View:
                </span>
                <div className="flex gap-1">
                  {["A", "B"].map((side) => (
                    <button
                      type="button"
                      key={side}
                      onClick={() =>
                        setSession((prev) => ({
                          ...prev,
                          activePerspective: side,
                        }))
                      }
                      className={`px-2.5 py-1 rounded-lg font-semibold ${
                        session.activePerspective === side
                          ? "bg-indigo-600 text-white"
                          : "bg-slate-800 text-slate-400"
                      }`}
                    >
                      Player {side} Screen
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-indigo-300">
                  {activeClue.roleLabel}
                </span>
                <span className="text-[11px] text-slate-400">
                  Only visible on your screen
                </span>
              </div>

              <h2 className="text-base font-bold">{activeClue.headline}</h2>

              {ch.category === "Code / Debug" ? (
                <pre className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-emerald-300 overflow-x-auto whitespace-pre-wrap">
                  {activeClue.body}
                </pre>
              ) : ch.category === "System Design" ? (
                <div className="p-3.5 rounded-xl bg-cyan-950/30 border border-cyan-500/30 text-xs text-cyan-100 space-y-1">
                  <p className="font-mono text-[11px] uppercase text-cyan-300">
                    Architecture Spec Node
                  </p>
                  <p>{activeClue.body}</p>
                </div>
              ) : ch.category === "People / Human Bingo" ? (
                <div className="p-3.5 rounded-xl bg-emerald-950/30 border border-emerald-500/30 text-xs text-emerald-100">
                  {activeClue.body}
                </div>
              ) : ch.category === "Product / Pitch Sprint" ? (
                <div className="p-3.5 rounded-xl bg-purple-950/30 border border-purple-500/30 text-xs text-purple-100">
                  {activeClue.body}
                </div>
              ) : ch.category === "Trivia / Cipher Sync" ? (
                <div className="p-3.5 rounded-xl bg-amber-950/30 border border-amber-500/30 text-xs font-mono text-amber-200">
                  {activeClue.body}
                </div>
              ) : (
                <div className="p-3.5 rounded-xl bg-pink-950/30 border border-pink-500/30 text-xs text-pink-100">
                  {activeClue.body}
                </div>
              )}

              <div className="px-3 py-2 rounded-lg bg-slate-950 border border-dashed border-slate-700 text-xs font-mono text-amber-300">
                🔑 {activeClue.secretFragment}
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                  <Lightbulb className="w-4 h-4" />
                  Hints ({session.hintsRevealed}/{ch.hints.length})
                </span>
                {session.hintsRevealed < ch.hints.length && (
                  <button
                    type="button"
                    onClick={revealNextHint}
                    className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-200 text-[11px] font-medium"
                  >
                    Reveal Hint (-15 XP)
                  </button>
                )}
              </div>

              {session.hintsRevealed > 0 && (
                <ul className="space-y-1.5 text-xs text-slate-300 list-disc pl-4">
                  {ch.hints.slice(0, session.hintsRevealed).map((h, i) => (
                    <li key={i}>{h}</li>
                  ))}
                </ul>
              )}
            </div>

            <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
              <h3 className="text-sm font-bold">{ch.question}</h3>

              {ch.requiresPhotoProof ? (
                <div className="space-y-3">
                  <div className="p-4 rounded-xl border border-dashed border-pink-500/40 bg-pink-500/10 text-center space-y-1">
                    <Camera className="w-6 h-6 text-pink-300 mx-auto" />
                    <p className="text-xs font-medium text-pink-200">
                      Whiteboard Selfie Ready
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Add a caption describing your diagram for the Admin queue
                    </p>
                  </div>
                  <input
                    type="text"
                    value={session.photoCaption}
                    onChange={(e) =>
                      setSession((prev) => ({
                        ...prev,
                        photoCaption: e.target.value,
                      }))
                    }
                    placeholder="e.g. Client -> API Gateway -> Redis Pub/Sub sketch"
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs"
                  />
                </div>
              ) : (
                <div className="space-y-2">
                  {ch.options.map((opt, idx) => (
                    <button
                      type="button"
                      key={idx}
                      onClick={() =>
                        setSession((prev) => ({
                          ...prev,
                          selectedOption: idx,
                        }))
                      }
                      className={`w-full text-left p-3 rounded-xl border text-xs transition ${
                        session.selectedOption === idx
                          ? "bg-indigo-600/25 border-indigo-400 text-white font-semibold"
                          : "bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700"
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              )}

              <button
                type="button"
                disabled={
                  !ch.requiresPhotoProof && session.selectedOption === null
                }
                onClick={handleSubmitSolution}
                className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 font-semibold text-sm transition"
              >
                {ch.requiresPhotoProof
                  ? "Submit Photo Proof to Admin Queue"
                  : "Lock In Joint Answer"}
              </button>
            </div>
          </div>
        )}

        {session.status === "SUBMITTED" && (
          <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 text-center space-y-4">
            <Sparkles className="w-10 h-10 text-pink-400 mx-auto" />
            <h2 className="text-lg font-bold">Photo Proof Submitted!</h2>
            <p className="text-xs text-slate-400 max-w-sm mx-auto">
              Your proof is in the Admin Review Queue. Once approved, both you
              and {session.playerB.name} receive +{ch.points} XP!
            </p>
            <div className="flex justify-center gap-2 pt-2">
              <Link
                to="/dashboard"
                className="px-4 py-2.5 rounded-xl bg-indigo-600 text-xs font-semibold"
              >
                View Dashboard
              </Link>
              <Link
                to="/admin/proofs"
                className="px-4 py-2.5 rounded-xl bg-slate-800 text-xs font-semibold"
              >
                Open Admin Proof Queue ↗
              </Link>
            </div>
          </div>
        )}

        {session.status === "COMPLETED" && (
          <div className="p-6 rounded-2xl bg-slate-900 border border-emerald-500/40 text-center space-y-4">
            <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto" />
            <div className="space-y-1">
              <h2 className="text-xl font-bold">Challenge Completed!</h2>
              <p className="text-sm text-emerald-300 font-semibold">
                +{session.earnedPoints || ch.points} XP Awarded to Both Players
              </p>
              <p className="text-xs text-slate-400">
                You and {session.playerB.name} solved{" "}
                <strong className="text-white">{ch.title}</strong>.
              </p>
            </div>

            <div className="flex justify-center gap-2.5 pt-2">
              <Link
                to="/dashboard"
                className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold"
              >
                Check Badges & XP
              </Link>
              <Link
                to="/leaderboard"
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold"
              >
                Live Leaderboard
              </Link>
            </div>
          </div>
        )}

        {session.status === "FAILED" && (
          <div className="p-6 rounded-2xl bg-slate-900 border border-red-500/40 text-center space-y-4">
            <XCircle className="w-12 h-12 text-red-400 mx-auto" />
            <div className="space-y-1">
              <h2 className="text-xl font-bold">Session Ended</h2>
              <p className="text-xs text-red-300">
                {session.failReason || "Challenge was not completed in time."}
              </p>
            </div>
            <Link
              to="/challenges"
              className="inline-block px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold"
            >
              Try Another Challenge
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
