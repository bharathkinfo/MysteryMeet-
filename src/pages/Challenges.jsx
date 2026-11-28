import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Zap, Clock, Users, Sparkles } from "lucide-react";
import api, { USE_MOCKS } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { MOCK_AI_MATCHES, MOCK_CHALLENGES } from "../data/mockData";

const CATEGORIES = [
  "All",
  "Code / Debug",
  "System Design",
  "People / Human Bingo",
  "Product / Pitch Sprint",
  "Trivia / Cipher Sync",
  "Photo / IRL Proof",
];

export default function Challenges() {
  const navigate = useNavigate();
  const { user, eventCode, eventStatus, setSessions, setOpenInvites } = useAuth();
  const [activeCat, setActiveCat] = useState("All");
  const [creatingId, setCreatingId] = useState(null);

  const visibleChallenges =
    activeCat === "All"
      ? MOCK_CHALLENGES
      : MOCK_CHALLENGES.filter((c) => c.category === activeCat);

  const handleStartSession = async (challenge) => {
    if (eventStatus === "closed") return;
    setCreatingId(challenge._id);

    if (USE_MOCKS) {
      const sessionId = `sess_${Date.now()}`;
      const pin = String(Math.floor(1000 + Math.random() * 9000));
      const partner =
        MOCK_AI_MATCHES[Math.floor(Math.random() * MOCK_AI_MATCHES.length)];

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
          playerB: partner,
          handshakePin: pin,
          joinDeadline: Date.now() + 180000,
          puzzleDeadline: null,
          activePerspective: "A",
          hintsRevealed: 0,
          selectedOption: null,
          photoCaption: "",
        },
      }));

      setOpenInvites((prev) => [
        {
          _id: `inv_${Date.now()}`,
          challengeId: challenge._id,
          challengeTitle: challenge.title,
          category: challenge.category,
          points: challenge.points,
          fromUser: {
            _id: user?._id || "u_mock_1",
            name: user?.name || "You",
            role: user?.role || "Frontend",
            avatar: user?.avatar || "av1",
            appearanceHint: user?.appearanceHint || "Near main stage",
          },
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]);

      setCreatingId(null);
      navigate(`/session/${sessionId}`);
      return;
    }

    try {
      const { data } = await api.post(`/events/${eventCode}/invites`, {
        challengeId: challenge._id,
        openToAll: true,
      });
      navigate(`/session/${data.session._id}`);
    } finally {
      setCreatingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-bold flex items-center gap-2">
          <Zap className="w-5 h-5 text-indigo-400" />
          6-Category Pair Challenge Catalog
        </h1>
        <p className="text-xs text-slate-400 mt-0.5">
          Every challenge splits critical clues between Player A and Player B.
          Meet in person to unlock the arena!
        </p>
      </div>

      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {CATEGORIES.map((cat) => (
          <button
            type="button"
            key={cat}
            onClick={() => setActiveCat(cat)}
            className={`px-3 py-1.5 rounded-full text-xs whitespace-nowrap border transition ${
              activeCat === cat
                ? "bg-indigo-600 border-indigo-400 text-white font-semibold"
                : "bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700"
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {visibleChallenges.map((ch) => (
          <div
            key={ch._id}
            className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 text-[11px] font-medium">
                {ch.category}
              </span>
              <span className="text-xs font-bold text-emerald-400">
                +{ch.points} XP
              </span>
            </div>

            <div>
              <h2 className="text-base font-bold">{ch.title}</h2>
              <p className="text-xs text-slate-400 mt-1">{ch.summary}</p>
            </div>

            <div className="flex items-center justify-between pt-1">
              <div className="flex items-center gap-3 text-[11px] text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  {Math.floor(ch.durationSec / 60)}m timer
                </span>
                <span className="inline-flex items-center gap-1">
                  <Users className="w-3.5 h-3.5" />
                  2-Player Split Clue
                </span>
              </div>

              <button
                type="button"
                disabled={
                  creatingId === ch._id || eventStatus === "closed"
                }
                onClick={() => handleStartSession(ch)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-semibold transition"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {creatingId === ch._id ? "Opening..." : "Launch Lobby"}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
