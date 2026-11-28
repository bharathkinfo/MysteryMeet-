import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { configureApiAuth } from '../services/api';
import * as authService from '../services/authService';
import * as meService from '../services/meService';
import * as eventService from '../services/eventService';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('mv_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [token, setToken] = useState(() => localStorage.getItem('mv_token'));
  const [eventCode, setEventCode] = useState(
    () => localStorage.getItem('mv_event_code') || 'TECH2026',
  );
  const [loading, setLoading] = useState(Boolean(token));

  const persistAuth = useCallback((newToken, newUser) => {
    localStorage.setItem('mv_token', newToken);
    localStorage.setItem('mv_user', JSON.stringify(newUser));
    setToken(newToken);
    setUser(newUser);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem('mv_token');
    localStorage.removeItem('mv_user');
    setToken(null);
    setUser(null);
  }, []);

  const saveEventCode = useCallback((code) => {
    const normalized = String(code || '').trim().toUpperCase();
    if (!normalized) return;
    localStorage.setItem('mv_event_code', normalized);
    setEventCode(normalized);
  }, []);

  useEffect(() => {
    configureApiAuth({
      getToken: () => token || localStorage.getItem('mv_token'),
      onUnauthorized: logout,
    });
  }, [token, logout]);

  useEffect(() => {
    if (!token) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    meService
      .getMe()
      .then((data) => {
        if (cancelled) return;
        const fetchedUser = data.user || data;
        localStorage.setItem('mv_user', JSON.stringify(fetchedUser));
        setUser(fetchedUser);
      })
      .catch(() => {
        if (!cancelled) logout();
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token, logout]);

  const signup = useCallback(
    async (payload) => {
      const data = await authService.signup(payload);
      persistAuth(data.token, data.user);
      return data.user;
    },
    [persistAuth],
  );

  const login = useCallback(
    async (email, password) => {
      const data = await authService.login({ email, password });
      persistAuth(data.token, data.user);
      return data.user;
    },
    [persistAuth],
  );

  const updateProfile = useCallback(async (profilePayload) => {
    const data = await meService.updateMe(profilePayload);
    const updated = data.user || data;
    localStorage.setItem('mv_user', JSON.stringify(updated));
    setUser(updated);
    return updated;
  }, []);

  const joinEvent = useCallback(
    async (code) => {
      const cleanCode = String(code || eventCode).trim().toUpperCase();
      if (!cleanCode) return null;
      saveEventCode(cleanCode);
      return eventService.joinEvent(cleanCode);
    },
    [eventCode, saveEventCode],
  );

  const isProfileComplete = Boolean(
    user &&
      (user.profileComplete ||
        (user.role &&
          user.strongestSkill &&
          Array.isArray(user.skills) &&
          user.skills.length >= 3)),
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        eventCode,
        loading,
        isAuthenticated: Boolean(token && user),
        isProfileComplete,
        signup,
        login,
        updateProfile,
        joinEvent,
        saveEventCode,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
