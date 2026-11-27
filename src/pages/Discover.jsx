import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Sparkles,
  Radio,
  MapPin,
  Send,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
} from "lucide-react";
import api, { USE_MOCKS } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { useSocket } from "../hooks/useSocket";
import {
  MOCK_AI_MATCHES,
  MOCK_CHALLENGES,
  getAvatarObj,
} from "../data/mockData";

export default function Discover() {
  const navigate = useNavigate();
  const {
    user,
    eventCode,
    eventStatus,
    openInvites,
    setOpenInvites,
    setSessions,
  } = useAuth();

  const [matches, setMatches] = useState(MOCK_AI_MATCHES);
  const [selectedMatch, setSelectedMatch] = useState(null);
  const [selectedChallengeId, setSelectedChallengeId] = useState(
    MOCK_CHALLENGES[0]._id
  );
  const [acceptingId, setAcceptingId] = useState(null);
  const [raceBanner, setRaceBanner] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const fetchDiscoveryData = useCallback(async () => {
    if (USE_MOCKS) return;
    setRefreshing(true);
    try {
      const [matchRes, inviteRes] = await Promise.all([
        api.get(`/events/${eventCode}/discover`),
        api.get(`/events/${eventCode}/invites`),
      ]);
      if (Array.isArray(matchRes.data?.matches)) {
        setMatches(matchRes.data.matches.slice(0, 5));
      }
      if (Array.isArray(inviteRes.data?.invites)) {
        setOpenInvites(inviteRes.data.invites);
      }
    } catch {
      // Handled gracefully by polling fallback
    } finally {
      setRefreshing(false);
    }
  }, [eventCode, setOpenInvites]);

  const { subscribe, transportMode } = useSocket({
    eventCode,
    onPoll: fetchDiscoveryData,
  });

  useEffect(() => {
    fetchDiscoveryData();
  }, [fetchDiscoveryData]);

  useEffect(() => {
    const unsubNew = subscribe("invite:new", (invite) => {
      setOpenInvites((prev) => {
        if (prev.some((i) => i._id === invite._id)) return prev;
        return [invite, ...prev];
      });
    });

    const unsubTaken = subscribe("invite:taken", ({ inviteId }) => {
      setOpenInvites((prev) => prev.filter((i) => i._id !== inviteId));
    });

    return () => {
      unsubNew();
      unsubTaken();
    };
  }, [subscribe, setOpenInvites]);

  const handleSendDirectInvite = async () => {
    if (!selectedMatch || eventStatus === "closed") return;
    const challenge =
      MOCK_CHALLENGES.find((c) => c._id === selectedChallengeId) ||
      MOCK_CHALLENGES[0];

    if (USE_MOCKS) {
      const sessionId = `sess_${Date.now()}`;
      const pin = String(Math.floor(1000 + Math.random() * 9000));
      setSessions((prev) => ({
        ...prev,
        [sessionId]: {
          _id: sessionId,
          status: "OPEN",
          challenge,
          playerA: {
            _id: user?._id || "u_mock_1",
            name: user?.name || "You",
            role: user?.role || "Frontend",
            avatar: user?.avatar || "av1",
            appearanceHint: user?.appearanceHint || "Near main stage",
          },
          playerB: selectedMatch,
          handshakePin: pin,
          joinDeadline: Date.now() + 180000,
          puzzleDeadline: null,
          activePerspective: "A",
          hintsRevealed: 0,
          selectedOption: null,
          photoCaption: "",
        },
      }));
      setSelectedMatch(null);
      navigate(`/session/${sessionId}`);
      return;
    }

    try {
      const { data } = await api.post(`/events/${eventCode}/invites`, {
        targetUserId: selectedMatch._id,
        challengeId: challenge._id,
      });
      setSelectedMatch(null);
      navigate(`/session/${data.session._id}`);
    } catch (err) {
      setRaceBanner(err.friendlyMessage);
    }
  };

  const handleAcceptInvite = async (invite) => {
    if (eventStatus === "closed") return;
    setRaceBanner("");
    setAcceptingId(invite._id);

    if (USE_MOCKS) {
      await new Promise((r) => setTimeout(r, 350));

      if (invite.simulateRaceLoss) {
        setOpenInvites((prev) => prev.filter((i) => i._id !== invite._id));
        setAcceptingId(null);
        setRaceBanner(
          `409 Already taken — Another attendee accepted ${invite.fromUser.name}'s invite 0.2s before you!`
        );
        return;
      }

      const challenge =
        MOCK_CHALLENGES.find((c) => c._id === invite.challengeId) ||
        MOCK_CHALLENGES[0];
      const sessionId = `sess_${Date.now()}`;
      const pin = String(Math.floor(1000 + Math.random() * 9000));

      setOpenInvites((prev) => prev.filter((i) => i._id !== invite._id));
      setSessions((prev) => ({
        ...prev,
        [sessionId]: {
          _id: sessionId,
          status: "HANDSHAKE_PENDING",
          challenge,
          playerA: invite.fromUser,
          playerB: {
            _id: user?._id || "u_mock_1",
            name: user?.name || "You",
            role: user?.role || "Frontend",
            avatar: user?.avatar || "av1",
            appearanceHint: user?.appearanceHint || "Near main stage",
          },
          handshakePin: pin,
          joinDeadline: Date.now() + 180000,
          puzzleDeadline: null,
          activePerspective: "B",
          hintsRevealed: 0,
          selectedOption: null,
          photoCaption: "",
        },
      }));
      setAcceptingId(null);
      navigate(`/session/${sessionId}`);
      return;
    }

    try {
      const { data } = await api.post(`/invites/${invite._id}/accept`);
      setOpenInvites((prev) => prev.filter((i) => i._id !== invite._id));
      navigate(`/session/${data.session._id}`);
    } catch (err) {
      if (err.isConflict || err.response?.status === 409) {
        setOpenInvites((prev) => prev.filter((i) => i._id !== invite._id));
      }
      setRaceBanner(err.friendlyMessage);
    } finally {
      setAcceptingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {raceBanner && (
        <div className="p-3.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-200 text-xs flex items-start justify-between gap-2">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span>{raceBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setRaceBanner("")}
            className="text-amber-300 hover:text-white font-semibold"
          >
            ✕
          </button>
        </div>
      )}

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Radio className="w-4 h-4 text-emerald-400 animate-pulse" />
            <h2 className="text-sm font-bold tracking-tight">
              Live Open Invite Feed ({openInvites.length})
            </h2>
          </div>
          <button
            type="button"
            onClick={fetchDiscoveryData}
            className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-white"
          >
            <RefreshCw
              className={`w-3 h-3 ${refreshing ? "animate-spin" : ""}`}
            />
            {transportMode === "polling-fallback" ? "10s Poll" : "Sync"}
          </button>
        </div>

        {openInvites.length === 0 ? (
          <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 text-center text-xs text-slate-400">
            No open lobby invites right now. Challenge one of your Top 5 AI
            matches below!
          </div>
        ) : (
          <div className="space-y-2.5">
            {openInvites.map((inv) => {
              const av = getAvatarObj(inv.fromUser?.avatar);
              return (
                <div
                  key={inv._id}
                  className="p-3.5 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-full ${av.bg} flex items-center justify-center text-lg shrink-0`}
                    >
                      {av.emoji}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="text-sm font-semibold truncate">
                          {inv.fromUser.name}
                        </p>
                        <span className="px-1.5 py-0.5 rounded bg-slate-800 text-[10px] text-indigo-300">
                          {inv.fromUser.role}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 truncate">
                        {inv.challengeTitle} ·{" "}
                        <span className="text-emerald-400 font-semibold">
                          +{inv.points} XP
                        </span>
                      </p>
                      <p className="text-[11px] text-slate-400 truncate">
                        📍 {inv.fromUser.appearanceHint}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={
                      acceptingId === inv._id || eventStatus === "closed"
                    }
                    onClick={() => handleAcceptInvite(inv)}
                    className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-semibold shrink-0 transition"
                  >
                    {acceptingId === inv._id ? "Joining..." : "Accept"}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-indigo-400" />
            <h1 className="text-sm font-bold tracking-tight">
              Top 5 AI Partner Matches
            </h1>
          </div>
          <span className="text-[11px] text-slate-400">
            Ranked by skill complementarity
          </span>
        </div>

        <div className="space-y-3">
          {matches.map((m) => {
            const av = getAvatarObj(m.avatar);
            return (
              <div
                key={m._id}
                className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-12 h-12 rounded-full ${av.bg} flex items-center justify-center text-xl shrink-0`}
                    >
                      {av.emoji}
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-base font-bold truncate">{m.name}</h3>
                      <p className="text-xs text-indigo-300 font-medium">
                        {m.role} · {m.collegeOrCompany}
                      </p>
                    </div>
                  </div>

                  <span className="px-2.5 py-1 rounded-full bg-indigo-500/20 border border-indigo-500/40 text-indigo-200 text-xs font-bold shrink-0">
                    {m.matchScore}% Match
                  </span>
                </div>

                <p className="text-xs text-slate-300 bg-slate-950/80 border border-slate-800/80 rounded-xl p-2.5">
                  ✨ {m.matchReason}
                </p>

                <div className="flex flex-wrap gap-1.5">
                  {m.skills.map((s) => (
                    <span
                      key={s.name}
                      className={`px-2 py-0.5 rounded-full text-[11px] border ${
                        s.name === m.strongestSkill
                          ? "bg-indigo-600/25 border-indigo-400/50 text-indigo-200 font-medium"
                          : "bg-slate-950 border-slate-800 text-slate-300"
                      }`}
                    >
                      {s.name === m.strongestSkill ? `★ ${s.name}` : s.name}
                    </span>
                  ))}
                </div>

                <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-slate-400">
                  <span className="inline-flex items-center gap-1 truncate">
                    <MapPin className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    {m.appearanceHint}
                  </span>

                  <button
                    type="button"
                    disabled={eventStatus === "closed"}
                    onClick={() => setSelectedMatch(m)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-semibold shrink-0 transition"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Pair Up
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {selectedMatch && (
        <div className="fixed inset-0 z-40 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-4">
          <div className="w-full max-w-md bg-slate-900 border border-slate-700 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">
                Invite {selectedMatch.name}
              </h3>
              <button
                type="button"
                onClick={() => setSelectedMatch(null)}
                className="text-xs text-slate-400 hover:text-white"
              >
                Close
              </button>
            </div>

            <p className="text-xs text-slate-400">
              Choose a split-clue challenge to play together once you meet up:
            </p>

            <div className="space-y-2 max-h-60 overflow-y-auto">
              {MOCK_CHALLENGES.map((ch) => (
                <button
                  type="button"
                  key={ch._id}
                  onClick={() => setSelectedChallengeId(ch._id)}
                  className={`w-full text-left p-3 rounded-xl border transition ${
                    selectedChallengeId === ch._id
                      ? "bg-indigo-600/20 border-indigo-400"
                      : "bg-slate-950 border-slate-800 hover:border-slate-700"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono text-indigo-300">
                      {ch.category}
                    </span>
                    <span className="text-xs font-bold text-emerald-400">
                      +{ch.points} XP
                    </span>
                  </div>
                  <p className="text-sm font-semibold mt-0.5">{ch.title}</p>
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleSendDirectInvite}
              className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 font-semibold text-sm inline-flex items-center justify-center gap-2 transition"
            >
              <CheckCircle2 className="w-4 h-4" />
              Send Invite & Open Waiting Room
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
