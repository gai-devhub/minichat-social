/** @jsxImportSource react */
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

import type { User } from './types';

import { apiFetch, getStoredToken, setStoredToken } from './api';

interface LoginResult {
  success: boolean;
  requiresTwoStep?: boolean;
  error?: string;
}

interface AuthContextValue {
  user: User | undefined;
  isLoading: boolean;
  isAuthenticated: boolean;
  pendingTwoStep: boolean;
  login: (identifier: string, password: string, options?: { deferCommit?: boolean }) => Promise<LoginResult>;
  loginWithToken: (
    accessToken: string,
    requiresTwoStep?: boolean,
    options?: { deferCommit?: boolean },
  ) => Promise<LoginResult>;
  completeAuth: () => Promise<void>;
  verifyTwoStep: (pin: string) => Promise<{ success: boolean; error?: string }>;
  refreshUser: () => Promise<void>;
  signOut: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function detectDeviceLabel(): { device_name: string; device_type: 'desktop' | 'web' } {
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
  const ua = navigator.userAgent;
  let platform = 'Browser';
  if (ua.includes('Mac')) platform = 'macOS';
  else if (ua.includes('Windows')) platform = 'Windows';
  else if (ua.includes('Linux')) platform = 'Linux';

  return {
    device_name: isStandalone ? `MiniChat Desktop (${platform})` : `MiniChat Web (${platform})`,
    device_type: isStandalone ? 'desktop' : 'web',
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | undefined>();
  const [isLoading, setIsLoading] = useState(true);
  const [pendingTwoStep, setPendingTwoStep] = useState(false);
  const [pendingAuthToken, setPendingAuthToken] = useState<string>();

  const syncSession = useCallback(async () => {
    try {
      const { device_name, device_type } = detectDeviceLabel();
      await apiFetch('/auth/sessions/sync', {
        method: 'POST',
        body: JSON.stringify({ device_name, device_type }),
      });
    } catch {
      // Best-effort session registration
    }
  }, []);

  const refreshUser = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setUser(undefined);
      return;
    }
    const me = await apiFetch<User>('/auth/me');
    setUser(me);
  }, []);

  useEffect(() => {
    const bootstrap = async () => {
      const token = getStoredToken();
      if (!token) {
        setIsLoading(false);
        return;
      }
      try {
        await refreshUser();
        await syncSession();
      } catch {
        setStoredToken(undefined);
        setUser(undefined);
      } finally {
        setIsLoading(false);
      }
    };
    void bootstrap();
  }, [refreshUser, syncSession]);

  const completeAuth = useCallback(async () => {
    await refreshUser();
    await syncSession();
  }, [refreshUser, syncSession]);

  const login = async (
    identifier: string,
    password: string,
    options?: { deferCommit?: boolean },
  ): Promise<LoginResult> => {
    try {
      const formBody = new URLSearchParams();
      formBody.set('username', identifier.trim());
      formBody.set('password', password);
      const data = await apiFetch<{ access_token: string; requires_two_step?: boolean }>('/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: formBody,
      });
      if (data.requires_two_step) {
        setPendingAuthToken(data.access_token);
        setPendingTwoStep(true);
        return { success: false, requiresTwoStep: true };
      }
      setStoredToken(data.access_token);
      if (!options?.deferCommit) {
        await completeAuth();
      }
      return { success: true };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Sign in failed' };
    }
  };

  const loginWithToken = useCallback(
    async (
      accessToken: string,
      requiresTwoStep = false,
      options?: { deferCommit?: boolean },
    ): Promise<LoginResult> => {
      try {
        if (requiresTwoStep) {
          setPendingAuthToken(accessToken);
          setPendingTwoStep(true);
          return { success: false, requiresTwoStep: true };
        }
        setStoredToken(accessToken);
        if (!options?.deferCommit) {
          await completeAuth();
        }
        return { success: true };
      } catch (err) {
        return { success: false, error: err instanceof Error ? err.message : 'Sign in failed' };
      }
    },
    [completeAuth],
  );

  const verifyTwoStep = async (pin: string) => {
    try {
      if (!pendingAuthToken) {
        throw new Error('Your sign-in session expired. Please sign in again.');
      }
      const result = await apiFetch<{ valid: boolean }>('/auth/two-step/verify', {
        method: 'POST',
        headers: { Authorization: `Bearer ${pendingAuthToken}` },
        body: JSON.stringify({ password: pin }),
      });
      if (!result.valid) {
        throw new Error('Incorrect verification password.');
      }
      setStoredToken(pendingAuthToken);
      setPendingAuthToken(undefined);
      setPendingTwoStep(false);
      await refreshUser();
      await syncSession();
      return { success: true };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Invalid PIN' };
    }
  };

  const signOut = () => {
    setStoredToken(undefined);
    setPendingAuthToken(undefined);
    setPendingTwoStep(false);
    setUser(undefined);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isAuthenticated: Boolean(user) && !pendingTwoStep,
        pendingTwoStep,
        login,
        loginWithToken,
        completeAuth,
        verifyTwoStep,
        refreshUser,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
