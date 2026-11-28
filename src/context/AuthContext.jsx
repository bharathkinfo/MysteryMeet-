import { createContext, useContext, useEffect, useState } from "react";
import api, { USE_MOCKS } from "../services/api";
import {
  EIGHT_BADGES,
  INITIAL_LEADERBOARD,
  INITIAL_LEDGER,
  INITIAL_OPEN_INVITES,
  INITIAL_PHOTO_PROOFS,
} from "../data/mockData";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem("mv_user");
    return saved ? JSON.parse(saved) : null;
  });
  const [token, setToken] = useState(() => localStorage.getItem("mv_token"));
  const [eventCode, setEventCode] = useState(
    () => localStorage.getItem("mv_event_code") || "TECH2026"
  );
  const [eventStatus, setEventStatus] = useState("active");
  const [loading, setLoading] = useState(Boolean(token) && !USE_MOCKS);

  const [openInvites, setOpenInvites] = useState(INITIAL_OPEN_INVITES);
  const [sessions, setSessions] = useState({});
  const [points, setPoints] = useState(360);
  const [badges, setBadges] = useState(EIGHT_BADGES);
  const [ledger, setLedger] = useState(INITIAL_LEDGER);
  const [leaderboard, setLeaderboard] = useState(INITIAL_LEADERBOARD);
  const [photoProofs, setPhotoProofs] = useState(INITIAL_PHOTO_PROOFS);

  const persistAuth = (newToken, newUser) => {
    localStorage.setItem("mv_token", newToken);
    localStorage.setItem("mv_user", JSON.stringify(newUser));
    setToken(newToken);
    setUser(newUser);
  };

  const saveEventCode = (code) => {
    const normalized = String(code || "").trim().toUpperCase();
    if (!normalized) return;
    localStorage.setItem("mv_event_code", normalized);
    setEventCode(normalized);
  };

  useEffect(() => {
    if (!token || USE_MOCKS) {
      setLoading(false);
      return;
    }
    api
      .get("/me")
      .then((res) => {
        const fetchedUser = res.data.user || res.data;
        localStorage.setItem("mv_user", JSON.stringify(fetchedUser));
        setUser(fetchedUser);
        if (typeof fetchedUser.points === "number") {
          setPoints(fetchedUser.points);
        }
      })
      .catch(() => logout())
      .finally(() => setLoading(false));
  }, [token]);

  const signup = async (payload) => {
    if (USE_MOCKS) {
      const mockUser = {
        _id: "u_mock_1",
        ...payload,
        isAdmin: payload.email.toLowerCase().includes("admin"),
        profileComplete: false,
      };
      persistAuth("mock-jwt-token", mockUser);
      return mockUser;
    }
    const { data } = await api.post("/auth/signup", payload);
    persistAuth(data.token, data.user);
    return data.user;
  };

  const login = async (email, password) => {
    if (USE_MOCKS) {
      const mockUser = {
        _id: "u_mock_1",
        name: email.toLowerCase().includes("admin")
          ? "Event Organizer (Admin)"
          : "Alex Sharma",
        email,
        mobile: "9876543210",
        collegeOrCompany: "IIT Bombay",
        departmentYear: "CSE, 3rd Year",
        role: "Frontend",
        avatar: "av1",
        strongestSkill: "React",
        skills: [
          { name: "React", level: "Strong" },
          { name: "TypeScript", level: "Intermediate" },
          { name: "Tailwind CSS", level: "Strong" },
          { name: "Node.js", level: "Beginner" },
        ],
        interests: ["GenAI", "Startups", "Design Systems"],
        lookingFor: ["Teammates", "Co-founder"],
        appearanceHint: "Navy hoodie near the main stage",
        funFact: "Built my first compiler in a weekend",
        isAdmin: email.toLowerCase().includes("admin"),
        profileComplete: true,
      };
      persistAuth("mock-jwt-token", mockUser);
      return mockUser;
    }
    const { data } = await api.post("/auth/login", { email, password });
    persistAuth(data.token, data.user);
    return data.user;
  };

  const updateProfile = async (profilePayload) => {
    if (USE_MOCKS) {
      const updated = { ...user, ...profilePayload, profileComplete: true };
      localStorage.setItem("mv_user", JSON.stringify(updated));
      setUser(updated);
      setLeaderboard((prev) =>
        prev.map((row) =>
          row.isCurrentUser
            ? {
                ...row,
                name: updated.name,
                role: updated.role || row.role,
                avatar: updated.avatar || row.avatar,
              }
            : row
        )
      );
      return updated;
    }
    const { data } = await api.put("/me", profilePayload);
    const updated = data.user || data;
    localStorage.setItem("mv_user", JSON.stringify(updated));
    setUser(updated);
    return updated;
  };

  const joinEvent = async (code) => {
    const cleanCode = String(code || eventCode).trim().toUpperCase();
    if (!cleanCode) return null;
    saveEventCode(cleanCode);
    if (USE_MOCKS) return { code: cleanCode, joined: true, status: eventStatus };
    const { data } = await api.post(`/events/${cleanCode}/join`);
    if (data?.status) setEventStatus(data.status);
    return data;
  };

  const awardPoints = (delta, reason, badgeIdToUnlock = null) => {
    setPoints((prev) => {
      const next = prev + delta;
      setLeaderboard((rows) =>
        rows
          .map((r) =>
            r.isCurrentUser
              ? {
                  ...r,
                  points: next,
                  completedCount: r.completedCount + 1,
                  badgesCount: badgeIdToUnlock ? r.badgesCount + 1 : r.badgesCount,
                }
              : r
          )
          .sort((a, b) => b.points - a.points)
      );
      return next;
    });

    setLedger((prev) => [
      {
        _id: `led_${Date.now()}`,
        label: reason,
        points: delta,
        type: "challenge",
        timestamp: "Just now",
      },
      ...prev,
    ]);

    if (badgeIdToUnlock) {
      setBadges((prev) =>
        prev.map((b) => (b.id === badgeIdToUnlock ? { ...b, unlocked: true } : b))
      );
    }
  };

  const logout = () => {
    localStorage.removeItem("mv_token");
    localStorage.removeItem("mv_user");
    setToken(null);
    setUser(null);
  };

  const isProfileComplete = Boolean(
    user &&
      (user.profileComplete ||
        (user.role &&
          user.strongestSkill &&
          Array.isArray(user.skills) &&
          user.skills.length >= 3))
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        eventCode,
        eventStatus,
        setEventStatus,
        loading,
        isAuthenticated: Boolean(token && user),
        isProfileComplete,
        signup,
        login,
        updateProfile,
        joinEvent,
        saveEventCode,
        logout,
        openInvites,
        setOpenInvites,
        sessions,
        setSessions,
        points,
        badges,
        ledger,
        leaderboard,
        setLeaderboard,
        photoProofs,
        setPhotoProofs,
        awardPoints,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
