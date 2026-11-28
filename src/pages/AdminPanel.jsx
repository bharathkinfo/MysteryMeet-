import { useCallback, useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Camera, Check, CheckCircle2, Copy, QrCode, ShieldAlert, Upload, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useGameActions, useGameState } from '../context/GameContext';
import * as adminService from '../services/adminService';

export default function AdminPanel({ defaultTab = 'controls' }) {
  const { eventCode } = useAuth();
  const { event } = useGameState();
  const { dispatch } = useGameActions();

  const [tab, setTab] = useState(defaultTab);
  const [proofs, setProofs] = useState([]);
  const [copied, setCopied] = useState(false);
  const [jsonText, setJsonText] = useState('[]');
  const [statusMsg, setStatusMsg] = useState('');
  const [busyId, setBusyId] = useState(null);

  const eventStatus = event?.status || 'live';
  const joinUrl = `${window.location.origin}/join/${eventCode}`;

  const loadProofs = useCallback(async () => {
    try {
      const data = await adminService.listProofs({ status: 'pending', eventCode });
      setProofs(data.proofs || []);
    } catch {
      // Ignore
    }
  }, [eventCode]);

  useEffect(() => {
    loadProofs();
  }, [loadProofs]);

  const handleStatusChange = async (nextStatus) => {
    setStatusMsg('');
    try {
      await adminService.updateEvent(eventCode, { status: nextStatus });
      dispatch({ type: 'SET_EVENT_STATUS', status: nextStatus });
      setStatusMsg(`Event status updated to "${nextStatus}".`);
    } catch (err) {
      setStatusMsg(err.friendlyMessage || 'Could not update event status');
    }
  };

  const handleCopyLink = () => {
    navigator.clipboard?.writeText(joinUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleJsonImport = async (e) => {
    e.preventDefault();
    setStatusMsg('');
    try {
      const parsed = JSON.parse(jsonText);
      if (!Array.isArray(parsed) || parsed.length === 0) {
        return setStatusMsg('JSON must be a non-empty array of challenges.');
      }
      const res = await adminService.importChallenges(parsed);
      setStatusMsg(`Imported ${res.importedCount} challenges (${res.upsertedCount} new).`);
    } catch (err) {
      setStatusMsg(err.friendlyMessage || `Import failed: ${err.message}`);
    }
  };

  const handleProofDecision = async (proof, decision) => {
    setBusyId(proof.proofId);
    setStatusMsg('');
    try {
      await adminService.reviewProof(proof.proofId, { decision });
      setProofs((prev) => prev.filter((p) => p.proofId !== proof.proofId));
    } catch (err) {
      setStatusMsg(err.friendlyMessage || 'Could not review proof');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-bold flex items-center gap-2">
          <ShieldAlert className="w-5 h-5 text-amber-400" />
          Admin Control Center
        </h1>
        <p className="text-xs text-slate-400">Event: {eventCode}</p>
      </div>

      {statusMsg && (
        <div className="p-3 rounded-xl bg-indigo-500/15 border border-indigo-500/40 text-indigo-200 text-xs">
          {statusMsg}
        </div>
      )}

      <div className="grid grid-cols-3 gap-2 bg-slate-900 p-1.5 rounded-2xl border border-slate-800">
        <button
          type="button"
          onClick={() => setTab('controls')}
          className={`py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 ${
            tab === 'controls' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          <QrCode className="w-3.5 h-3.5" />
          QR & Status
        </button>

        <button
          type="button"
          onClick={() => setTab('proofs')}
          className={`py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 ${
            tab === 'proofs' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          <Camera className="w-3.5 h-3.5" />
          Proofs ({proofs.length})
        </button>

        <button
          type="button"
          onClick={() => setTab('import')}
          className={`py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 ${
            tab === 'import' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          <Upload className="w-3.5 h-3.5" />
          JSON Import
        </button>
      </div>

      {tab === 'controls' && (
        <div className="space-y-4">
          <section className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
            <h2 className="text-sm font-bold">Live Event State</h2>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'live', label: 'Go Live' },
                { id: 'frozen', label: 'Freeze Board' },
                { id: 'closed', label: 'Close Event' },
              ].map((st) => (
                <button
                  type="button"
                  key={st.id}
                  onClick={() => handleStatusChange(st.id)}
                  className={`py-2.5 px-3 rounded-xl border text-xs font-semibold transition ${
                    eventStatus === st.id
                      ? 'bg-indigo-600 border-indigo-400 text-white'
                      : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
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
            <p className="text-xs font-mono text-indigo-300 break-all">{joinUrl}</p>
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

      {tab === 'proofs' && (
        <div className="space-y-3">
          {proofs.length === 0 ? (
            <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 text-center text-xs text-slate-400">
              No pending pitches to review.
            </div>
          ) : (
            proofs.map((proof) => (
              <div key={proof.proofId} className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-bold">{proof.challenge?.title}</p>
                    <p className="text-xs text-slate-400">
                      {proof.players.map((p) => `${p.name} (${p.strongestSkill})`).join(' & ')}
                    </p>
                  </div>
                  <span className="text-xs font-bold text-emerald-400">
                    +{proof.challenge?.basePoints} XP
                  </span>
                </div>

                <p className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-200">
                  {proof.pitchText}
                </p>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={busyId === proof.proofId}
                    onClick={() => handleProofDecision(proof, 'approve')}
                    className="py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <Check className="w-4 h-4" />
                    Approve
                  </button>
                  <button
                    type="button"
                    disabled={busyId === proof.proofId}
                    onClick={() => handleProofDecision(proof, 'reject')}
                    className="py-2.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-red-300 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <X className="w-4 h-4" />
                    Reject
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'import' && (
        <form onSubmit={handleJsonImport} className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
          <h2 className="text-sm font-bold">Bulk JSON Challenge Importer</h2>
          <textarea
            rows={8}
            value={jsonText}
            onChange={(e) => setJsonText(e.target.value)}
            className="w-full p-3 rounded-xl bg-slate-950 border border-slate-700 font-mono text-xs text-emerald-300"
          />
          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold"
          >
            Import Challenges
          </button>
        </form>
      )}
    </div>
  );
}
