import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { GameProvider } from './context/GameContext';
import { SocketProvider } from './context/SocketContext';
import {
  AdminRoute,
  ProfileCompleteRoute,
  ProtectedRoute,
} from './components/guards/RouteGuards';
import AppShell from './components/layout/AppShell';

import JoinEvent from './pages/JoinEvent';
import Login from './pages/Login';
import SignupWizard from './pages/SignupWizard';
import Profile from './pages/Profile';
import Discover from './pages/Discover';
import Challenges from './pages/Challenges';
import SessionArena from './pages/SessionArena';
import Dashboard from './pages/Dashboard';
import Leaderboard from './pages/Leaderboard';
import ProjectorBoard from './pages/ProjectorBoard';

const AdminPanel = lazy(() => import('./pages/AdminPanel'));

function AdminFallback() {
  return (
    <div className="py-12 flex justify-center">
      <div className="w-5 h-5 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <GameProvider>
        <SocketProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/join/:code" element={<JoinEvent />} />
              <Route path="/login" element={<Login />} />
              <Route path="/signup" element={<SignupWizard />} />
              <Route path="/board/:code" element={<ProjectorBoard />} />

              <Route element={<ProtectedRoute />}>
                <Route element={<AppShell />}>
                  <Route path="/profile" element={<Profile />} />

                  <Route element={<ProfileCompleteRoute />}>
                    <Route path="/discover" element={<Discover />} />
                    <Route path="/challenges" element={<Challenges />} />
                    <Route path="/dashboard" element={<Dashboard />} />
                    <Route path="/leaderboard" element={<Leaderboard />} />
                  </Route>

                  <Route element={<AdminRoute />}>
                    <Route
                      path="/admin"
                      element={
                        <Suspense fallback={<AdminFallback />}>
                          <AdminPanel defaultTab="controls" />
                        </Suspense>
                      }
                    />
                    <Route
                      path="/admin/proofs"
                      element={
                        <Suspense fallback={<AdminFallback />}>
                          <AdminPanel defaultTab="proofs" />
                        </Suspense>
                      }
                    />
                  </Route>
                </Route>

                <Route element={<ProfileCompleteRoute />}>
                  <Route path="/session/:id" element={<SessionArena />} />
                </Route>
              </Route>

              <Route path="*" element={<Navigate to="/join/TECH2026" replace />} />
            </Routes>
          </BrowserRouter>
        </SocketProvider>
      </GameProvider>
    </AuthProvider>
  );
}
