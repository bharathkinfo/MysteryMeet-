import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import {
  AdminRoute,
  ProfileCompleteRoute,
  ProtectedRoute,
} from "./components/guards/RouteGuards";
import AppShell from "./components/layout/AppShell";

// Frontend 1
import JoinEvent from "./pages/JoinEvent";
import Login from "./pages/Login";
import SignupWizard from "./pages/SignupWizard";
import Profile from "./pages/Profile";

// Frontend 2
import Discover from "./pages/Discover";

// Frontend 3
import Challenges from "./pages/Challenges";
import SessionArena from "./pages/SessionArena";

// Frontend 4
import Dashboard from "./pages/Dashboard";
import Leaderboard from "./pages/Leaderboard";
import ProjectorBoard from "./pages/ProjectorBoard";
import AdminPanel from "./pages/AdminPanel";

export default function App() {
  return (
    <AuthProvider>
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
                  element={<AdminPanel defaultTab="controls" />}
                />
                <Route
                  path="/admin/proofs"
                  element={<AdminPanel defaultTab="proofs" />}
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
    </AuthProvider>
  );
}
