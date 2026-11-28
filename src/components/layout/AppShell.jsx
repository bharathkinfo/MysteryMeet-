import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Compass,
  Zap,
  Trophy,
  LayoutDashboard,
  User,
  ShieldAlert,
  MonitorPlay,
  Lock,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useGameState } from '../../context/GameContext';
import { useSocket } from '../../hooks/useSocket';
import IncomingInviteSheet from '../session/IncomingInviteSheet';

const NAV_ITEMS = [
  { to: '/discover', label: 'Discover', Icon: Compass },
  { to: '/challenges', label: 'Challenges', Icon: Zap },
  { to: '/leaderboard', label: 'Ranks', Icon: Trophy },
  { to: '/dashboard', label: 'Dashboard', Icon: LayoutDashboard },
  { to: '/profile', label: 'Profile', Icon: User },
];

export default function AppShell() {
  const { user, eventCode, logout } = useAuth();
  const { event, participant } = useGameState();
  const navigate = useNavigate();
  const { transportMode } = useSocket();

  const eventStatus = event?.status || 'live';
  const points = participant?.points ?? 0;

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col">
      <header className="sticky top-0 z-30 bg-slate-950/90 backdrop-blur border-b border-slate-800">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Link to="/discover" className="font-bold text-base tracking-tight truncate">
              Meetup<span className="text-indigo-400">Verse</span>
            </Link>
            {eventCode && (
              <span className="px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 text-[11px] font-mono shrink-0">
                {eventCode}
              </span>
            )}
            <span
              title={`Real-time transport: ${transportMode}`}
              className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-300 text-[10px]"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              {transportMode === 'websocket' ? 'Live' : transportMode}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              to="/dashboard"
              className="px-2.5 py-1 rounded-full bg-indigo-500/15 border border-indigo-500/30 text-indigo-200 text-xs font-semibold"
            >
              {points} XP
            </Link>

            {eventCode && (
              <Link
                to={`/board/${eventCode}`}
                title="Open Live Projector View"
                className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 transition"
              >
                <MonitorPlay className="w-3.5 h-3.5" />
              </Link>
            )}

            {user?.isAdmin && (
              <Link
                to="/admin"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-300 text-xs font-medium"
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                Admin
              </Link>
            )}

            <button
              type="button"
              onClick={handleLogout}
              className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 text-xs transition"
            >
              Log out
            </button>
          </div>
        </div>

        {(eventStatus === 'frozen' || eventStatus === 'closed') && (
          <div
            className={`px-4 py-1.5 text-center text-xs font-medium flex items-center justify-center gap-1.5 ${
              eventStatus === 'frozen'
                ? 'bg-amber-500/20 text-amber-200 border-t border-amber-500/30'
                : 'bg-red-500/20 text-red-200 border-t border-red-500/30'
            }`}
          >
            <Lock className="w-3.5 h-3.5" />
            {eventStatus === 'frozen'
              ? 'Leaderboard Frozen — Final judging in progress! New points are paused.'
              : 'Event Closed — Thanks for playing MeetupVerse!'}
          </div>
        )}
      </header>

      <main className="flex-1 max-w-2xl w-full mx-auto px-4 py-5 pb-24">
        <Outlet />
      </main>

      <IncomingInviteSheet />

      <nav className="fixed bottom-0 inset-x-0 z-30 bg-slate-900/95 backdrop-blur border-t border-slate-800">
        <div className="max-w-2xl mx-auto grid grid-cols-5 h-16">
          {NAV_ITEMS.map(({ to, label, Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 text-[11px] transition ${
                  isActive
                    ? 'text-indigo-400 font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`
              }
            >
              <Icon className="w-5 h-5" />
              <span className="truncate max-w-[68px]">{label}</span>
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
