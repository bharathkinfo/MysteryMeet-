import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  ShieldAlert,
  QrCode,
  Upload,
  Camera,
  Check,
  X,
  Copy,
  CheckCircle2,
} from "lucide-react";
import api, { USE_MOCKS } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { emitMockSocketEvent } from "../hooks/useSocket";

const SAMPLE_JSON = JSON.stringify(
  [
    {
      category: "Code / Debug",
      title: "Async Race Condition Hunt",
      points: 160,
      durationSec: 300,
    },
  ],
  null,
  2
);

export default function AdminPanel({ defaultTab = "controls" }) {
  const {
    eventCode,
    eventStatus,
    setEventStatus,
    photoProofs,
    setPhotoProofs,
    awardPoints,
  } = useAuth();

  const [tab, setTab] = useState(defaultTab);
  const [copied, setCopied] = useState(false);
  const [jsonText, setJsonText] = useState(SAMPLE_JSON);
  const [importMsg, setImportMsg] = useState("");

  const joinUrl = `${window.location.origin}/join/${eventCode}`;

  const handleStatusChange = async (nextStatus) => {
    setEventStatus(nextStatus);
    if (USE_MOCKS) {
      emitMockSocketEvent("event:status", { status: nextStatus });
      return;
    }
    await api.patch(`/admin/events/${eventCode}/status`, {
      status: nextStatus,
    });
  };

  const handleCopyLink = () => {
    navigator.clipboard?.writeText(joinUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleJsonImport = async (e) => {
    e.preventDefault();
    setImportMsg("");
    try {
      const parsed = JSON.parse(jsonText);
      if (!Array.isArray(parsed) || parsed.length === 0) {
        return setImportMsg("JSON must be a non-empty array of challenge items.");
      }
      if (!USE_MOCKS) {
        await api.post(`/admin/events/${eventCode}/import`, {
          items: parsed,
        });
      }
      setImportMsg(`Imported ${parsed.length} challenge(s) into ${eventCode}.`);
    } catch (err) {
      setImportMsg(`Invalid JSON: ${err.message}`);
    }
  };

  const handleProofDecision = async (proof, decision) => {
    setPhotoProofs((prev) =>
      prev.map((p) => (p._id === proof._id ? { ...p, status: decision } : p))
    );
    if (decision === "approved") {
      awardPoints(
        proof.points,
        `Photo Proof Approved: ${proof.challengeTitle}`,
        "b_paparazzi"
      );
    }
    if (!USE_MOCKS) {
      await api.post(`/admin/proofs/${proof._id}/${decision}`);
    }
  };

  const pendingCount = photoProofs.filter((p) => p.status === "pending").length;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-bold flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-amber-400" />
            Admin Control Center
          </h1>
          <p className="text-xs text-slate-400">Event: {eventCode}</p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 bg-slate-900 p-1.5 rounded-2xl border border-slate-800">
        <button
          type="button"
          onClick={() => setTab("controls")}
          className={`py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 ${
            tab === "controls"
              ? "bg-indigo-600 text-white"
              : "text-slate-400 hover:text-white"
          }`}
        >
          <QrCode className="w-3.5 h-3.5" />
          QR & Status
        </button>

        <button
          type="button"
          onClick={() => setTab("proofs")}
          className={`py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 ${
            tab === "proofs"
              ? "bg-indigo-600 text-white"
              : "text-slate-400 hover:text-white"
          }`}
        >
          <Camera className="w-3.5 h-3.5" />
          Proofs ({pendingCount})
        </button>

        <button
          type="button"
          onClick={() => setTab("import")}
          className={`py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 ${
            tab === "import"
              ? "bg-indigo-600 text-white"
              : "text-slate-400 hover:text-white"
          }`}
        >
          <Upload className="w-3.5 h-3.5" />
          JSON Import
        </button>
      </div>

      {tab === "controls" && (
        <div className="space-y-4">
          <section className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
            <h2 className="text-sm font-bold">Live Event State</h2>
            <p className="text-xs text-slate-400">
              Broadcasts real-time <code>event:status</code> updates to all
              attendees and the projector board.
            </p>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: "active", label: "Active" },
                { id: "frozen", label: "Freeze Board" },
                { id: "closed", label: "Close Event" },
              ].map((st) => (
                <button
                  type="button"
                  key={st.id}
                  onClick={() => handleStatusChange(st.id)}
                  className={`py-2.5 px-3 rounded-xl border text-xs font-semibold transition ${
                    eventStatus === st.id
                      ? "bg-indigo-600 border-indigo-400 text-white"
                      : "bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700"
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </section>

          <section className="p-5 rounded-2xl bg-slate-900 border border-slate-800 text-center space-y-4">
            <h2 className="text-sm font-bold">Event Entry QR Code</h2>
            <div className="bg-white p-4 rounded-2xl inline-block mx-auto">
              <QRCodeSVG value={joinUrl} size={160} />
            </div>
            <p className="text-xs font-mono text-indigo-300 break-all">
              {joinUrl}
            </p>
            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold"
            >
              {copied ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  Copied Join Link
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  Copy Join URL
                </>
              )}
            </button>
          </section>
        </div>
      )}

      {tab === "proofs" && (
        <div className="space-y-3">
          {photoProofs.map((proof) => (
            <div
              key={proof._id}
              className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-3"
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-bold">{proof.challengeTitle}</p>
                  <p className="text-xs text-slate-400">
                    {proof.playerAName} & {proof.playerBName} ·{" "}
                    {proof.submittedAt}
                  </p>
                </div>
                <span className="text-xs font-bold text-emerald-400">
                  +{proof.points} XP
                </span>
              </div>

              <img
                src={proof.imageUrl}
                alt={proof.caption}
                className="w-full h-44 object-cover rounded-xl border border-slate-800"
              />

              <p className="text-xs text-slate-300">{proof.caption}</p>

              {proof.status === "pending" ? (
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleProofDecision(proof, "approved")}
                    className="py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <Check className="w-4 h-4" />
                    Approve (+{proof.points} XP)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleProofDecision(proof, "rejected")}
                    className="py-2.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-red-300 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <X className="w-4 h-4" />
                    Reject
                  </button>
                </div>
              ) : (
                <div
                  className={`py-2 px-3 rounded-xl text-center text-xs font-semibold capitalize ${
                    proof.status === "approved"
                      ? "bg-emerald-500/15 text-emerald-300"
                      : "bg-red-500/15 text-red-300"
                  }`}
                >
                  {proof.status}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === "import" && (
        <form
          onSubmit={handleJsonImport}
          className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-3"
        >
          <h2 className="text-sm font-bold">Bulk JSON Challenge Importer</h2>
          <p className="text-xs text-slate-400">
            Paste a JSON array of split-clue challenges to seed {eventCode}.
          </p>

          {importMsg && (
            <div className="p-3 rounded-xl bg-indigo-500/15 border border-indigo-500/40 text-indigo-200 text-xs">
              {importMsg}
            </div>
          )}

          <textarea
            rows={8}
            value={jsonText}
            onChange={(e) => setJsonText(e.target.value)}
            className="w-full p-3 rounded-xl bg-slate-950 border border-slate-700 font-mono text-xs text-emerald-300"
          />

          <button
            type="submit"
            className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 font-semibold text-sm transition"
          >
            Validate & Import JSON
          </button>
        </form>
      )}
    </div>
  );
}
