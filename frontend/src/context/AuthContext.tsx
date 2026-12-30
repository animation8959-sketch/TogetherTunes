import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch, getToken, setActiveRoomId, setToken } from '../services/api';

export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  city?: string;
  bio: string;
  avatarUrl?: string;
  settings: {
    driftThresholdMs: number;
    autoFadeSleep: boolean;
    showDiagnostics: boolean;
    audioQuality: 'standard' | 'high';
  };
}

interface AuthCtx {
  user: UserProfile | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  loginWithGoogle: (credential: string) => Promise<void>;
  signup: (email: string, password: string, displayName: string, city?: string) => Promise<void>;
  logout: () => void;
  updateProfile: (patch: Partial<UserProfile>) => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    if (!getToken()) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const res = await apiFetch<{ user: UserProfile }>('/api/auth/me');
      setUser(res.user);
    } catch {
      setToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = async (email: string, password: string) => {
    const cleanEmail = email.trim().toLowerCase();
    const res = await apiFetch<{ token: string; user: UserProfile }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: cleanEmail, password }),
    });
    if (!res?.token || !res?.user) {
      throw new Error('Invalid response from server — please check your Backend Server URL.');
    }
    setToken(res.token);
    setUser(res.user);
  };

  const loginWithGoogle = async (credential: string) => {
    const res = await apiFetch<{ token: string; user: UserProfile }>('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify({ credential }),
    });
    if (!res?.token || !res?.user) {
      throw new Error('Invalid response from server during Gmail Sign-In.');
    }
    setToken(res.token);
    setUser(res.user);
  };

  const signup = async (email: string, password: string, displayName: string, city?: string) => {
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = displayName.trim();
    const res = await apiFetch<{ token: string; user: UserProfile }>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ email: cleanEmail, password, displayName: cleanName, city: city?.trim() || undefined }),
    });
    if (!res?.token || !res?.user) {
      throw new Error('Invalid response from server — please check your Backend Server URL.');
    }
    setToken(res.token);
    setUser(res.user);
  };

  const logout = () => {
    setToken(null);
    setActiveRoomId(null);
    setUser(null);
  };

  const updateProfile = async (patch: Partial<UserProfile>) => {
    const res = await apiFetch<{ user: UserProfile }>('/api/profile', {
      method: 'PUT',
      body: JSON.stringify(patch),
    });
    setUser(res.user);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, loginWithGoogle, signup, logout, updateProfile, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
