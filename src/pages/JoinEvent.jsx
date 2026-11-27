import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function JoinEvent() {
  const { code } = useParams();
  const navigate = useNavigate();
  const { isAuthenticated, isProfileComplete, saveEventCode, joinEvent } =
    useAuth();
  const [error, setError] = useState("");
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    if (!code) return;
    saveEventCode(code);

    if (isAuthenticated) {
      setJoining(true);
      joinEvent(code)
        .then(() => {
          navigate(isProfileComplete ? "/discover" : "/signup?step=2", {
            replace: true,
          });
        })
        .catch((err) => {
          setError(
            err.friendlyMessage ||
              "Could not join this event. Check the QR code and try again."
          );
          setJoining(false);
        });
    }
  }, [code, isAuthenticated, isProfileComplete]);

  if (joining) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-white px-4">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm text-slate-300">
            Joining event <span className="font-mono font-bold">{code}</span>...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center px-4">
      <div className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-2xl p-6 text-center space-y-5">
        <div className="inline-block px-3 py-1 rounded-full bg-indigo-500/20 text-indigo-300 text-xs font-mono">
          EVENT CODE: {code?.toUpperCase()}
        </div>

        <div className="space-y-1">
          <h1 className="text-2xl font-bold">Welcome to MeetupVerse</h1>
          <p className="text-sm text-slate-400">
            Create your account in 30 seconds to unlock AI partner matches and
            real-time pair challenges.
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-500/15 border border-red-500/40 text-red-300 text-xs">
            {error}
          </div>
        )}

        <div className="space-y-3 pt-2">
          <Link
            to="/signup"
            className="block w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 font-semibold text-sm transition"
          >
            New Here? Sign Up
          </Link>
          <Link
            to="/login"
            className="block w-full py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-sm transition"
          >
            Already Registered? Log In
          </Link>
          <Link
            to={`/board/${(code || "TECH2026").toUpperCase()}`}
            className="block text-xs text-slate-400 hover:text-indigo-300 pt-1"
          >
            Open Live Projector Board ↗
          </Link>
        </div>
      </div>
    </div>
  );
}
