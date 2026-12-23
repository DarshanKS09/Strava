// Authentication state, session persistence and auth actions backed by Supabase.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { setCurrentUserId } from '../db';
import { GPSService, gps } from '../services/gps';

export interface AuthResult {
  error: string | null;
}

export interface SignUpResult extends AuthResult {
  needsEmailConfirmation: boolean;
}

export interface AuthContextValue {
  configured: boolean;
  user: User | null;
  session: Session | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<AuthResult>;
  signUp: (fullName: string, email: string, password: string) => Promise<SignUpResult>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<AuthResult>;
  updatePassword: (password: string) => Promise<AuthResult>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function friendlyError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('invalid login credentials')) return 'Incorrect email or password.';
  if (lower.includes('email not confirmed')) {
    return 'Please confirm your email before logging in. Check your inbox.';
  }
  if (lower.includes('already registered') || lower.includes('already been registered')) {
    return 'An account with this email already exists. Log in instead.';
  }
  if (lower.includes('password should be at least')) {
    return 'Password is too short. Use at least 8 characters.';
  }
  if (lower.includes('rate limit') || lower.includes('too many')) {
    return 'Too many attempts. Wait a moment and try again.';
  }
  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return 'Network error. Check your connection and try again.';
  }
  if (lower.includes('expired') || lower.includes('invalid') && lower.includes('token')) {
    return 'This link is invalid or expired. Request a new one.';
  }
  return message || 'Something went wrong. Try again.';
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  const applySession = useCallback((next: Session | null) => {
    setCurrentUserId(next?.user?.id ?? null);
    setSession(next);
  }, []);

  useEffect(() => {
    if (!supabase) {
      setCurrentUserId(null);
      setLoading(false);
      return;
    }
    let active = true;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        applySession(data.session ?? null);
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      applySession(nextSession);
      if (!nextSession) GPSService.clearSession();
      setLoading(false);
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [applySession]);

  const signIn = useCallback(
    async (email: string, password: string): Promise<AuthResult> => {
      if (!supabase) return { error: 'Authentication is not configured.' };
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) return { error: friendlyError(error.message) };
      if (data.session) applySession(data.session);
      return { error: null };
    },
    [applySession]
  );

  const signUp = useCallback(
    async (fullName: string, email: string, password: string): Promise<SignUpResult> => {
      if (!supabase) return { error: 'Authentication is not configured.', needsEmailConfirmation: false };
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: { full_name: fullName.trim() },
          emailRedirectTo: `${window.location.origin}/`,
        },
      });
      if (error) return { error: friendlyError(error.message), needsEmailConfirmation: false };
      if (
        data.user &&
        Array.isArray(data.user.identities) &&
        data.user.identities.length === 0
      ) {
        return {
          error: 'An account with this email already exists. Log in instead.',
          needsEmailConfirmation: false,
        };
      }
      if (data.session) {
        applySession(data.session);
        return { error: null, needsEmailConfirmation: false };
      }
      return { error: null, needsEmailConfirmation: true };
    },
    [applySession]
  );

  const signOut = useCallback(async (): Promise<void> => {
    // Save or close any active GPS run before clearing the current user.
    if (gps.getStatus() !== 'idle') {
      try {
        await gps.stop();
      } catch {
        // ignore stop errors during logout
      }
    }
    GPSService.clearSession();

    if (supabase) {
      try {
        await supabase.auth.signOut();
      } catch {
        try {
          await supabase.auth.signOut({ scope: 'local' });
        } catch {
          // ignore
        }
      }
    }
    applySession(null);
  }, [applySession]);

  const resetPassword = useCallback(async (email: string): Promise<AuthResult> => {
    if (!supabase) return { error: 'Authentication is not configured.' };
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) return { error: friendlyError(error.message) };
    return { error: null };
  }, []);

  const updatePassword = useCallback(async (password: string): Promise<AuthResult> => {
    if (!supabase) return { error: 'Authentication is not configured.' };
    const { error } = await supabase.auth.updateUser({ password });
    if (error) return { error: friendlyError(error.message) };
    return { error: null };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      configured: isSupabaseConfigured,
      user: session?.user ?? null,
      session,
      loading,
      signIn,
      signUp,
      signOut,
      resetPassword,
      updatePassword,
    }),
    [session, loading, signIn, signUp, signOut, resetPassword, updatePassword]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
