import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { ArrowLeft, Lock, Trophy } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useGameState } from '../context/GameContext';
import { useSocket } from '../hooks/useSocket';
import * as leaderboardService from '../services/leaderboardService';
import { getAvatarObj } from '../utils/avatar';

export default function ProjectorBoard() {
  const { code } = useParams();
  const eventCode = (code || 'TECH2026').toUpperCase();
  const { isAuthenticated } = useAuth();
  const { leaderboard: liveBoard, event } = useGameState();
  const [rows, setRows] = useState([]);
  const [status, setStatus] = useState(event?.status || 'live');

  const joinUrl = `${window.location.origin}/join/${eventCode}`;

  const fetchBoard = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const data = await leaderboardService.getLeaderboard(eventCode);
      setRows(data.top || []);
      if (data.status) setStatus(data.status);
    } catch {
      // Ignore transient errors
    }
  }, [eventCode, isAuthenticated]);

  useSocket({ onPoll: fetchBoard });

  useEffect(() => {
    fetchBoard();
  }, [fetchBoard]);

  useEffect(() => {
    if (liveBoard.length) setRows(liveBoard);
    if (event?.status) setStatus(event.status);
  }, [liveBoard, event?.status]);

  return (
    <div className="min-h-screen bg-slate-950 text-white p-6 md:p-10">
      <div className="max-w-5xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 bg-slate-900 border border-slate-800 rounded-3xl p-6">
          <div className="space-y-1">
            <div className="flex items-center gap-3">
              <span className="px-3 py-1 rounded-full bg-indigo-500/20 text-indigo-300 text-xs font-mono font-bold">
                LIVE EVENT: {eventCode}
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs text-emerald-400 font-semibold">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                Real-Time Arena
              </span>
            </div>
            <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight">
              Meetup<span className="text-indigo-400">Verse</span> Live Standings
            </h1>
            <p className="text-sm text-slate-400">
              Scan the QR code to get AI-matched with a partner and climb the board!
            </p>
          </div>

          <div className="flex items-center gap-4">
            <div className="bg-white p-3 rounded-2xl">
              <QRCodeSVG value={joinUrl} size={96} />
            </div>
            <div className="space-y-1">
              <p className="text-xs text-slate-400 uppercase tracking-wider">Join Link</p>
              <p className="text-sm font-mono font-bold text-indigo-300">/join/{eventCode}</p>
              <Link
                to="/leaderboard"
                className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white pt-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to App
              </Link>
            </div>
          </div>
        </header>

        {(status === 'frozen' || status === 'closed') && (
          <div className="p-4 rounded-2xl bg-amber-500/20 border border-amber-500/40 text-amber-200 text-center font-bold flex items-center justify-center gap-2">
            <Lock className="w-5 h-5" />
            {status === 'frozen'
              ? 'LEADERBOARD FROZEN — FINAL JUDGING IN PROGRESS'
              : 'EVENT CONCLUDED — FINAL STANDINGS'}
          </div>
        )}

        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-4">
          <h2 className="text-lg font-bold flex items-center gap-2">
            <Trophy className="w-5 h-5 text-amber-400" />
            Top Builders
          </h2>

          {!isAuthenticated ? (
            <p className="text-xs text-slate-400">
              Sign in as an attendee or organizer to stream live standings.
            </p>
          ) : rows.length === 0 ? (
            <p className="text-xs text-slate-400">Waiting for first completed challenges…</p>
          ) : (
            <div className="space-y-3">
              {rows.map((row) => {
                const av = getAvatarObj(row.userId);
                return (
                  <div
                    key={row.userId}
                    className="p-4 rounded-2xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-4 min-w-0">
                      <span className="w-8 text-xl font-mono font-extrabold text-indigo-400">
                        #{row.rank}
                      </span>
                      <div className={`w-12 h-12 rounded-full ${av.bg} flex items-center justify-center text-2xl shrink-0`}>
                        {av.emoji}
                      </div>
                      <div className="min-w-0">
                        <p className="text-lg font-bold truncate">{row.name}</p>
                        <p className="text-xs text-slate-400 truncate">
                          {row.role} · {row.college}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p className="text-2xl font-extrabold text-emerald-400">{row.points} XP</p>
                      <p className="text-xs text-slate-400">
                        {row.completedChallengesCount} solved · {row.connectionsCount} connections
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
