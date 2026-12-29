import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AUTH_KEY, supabase } from '@/lib/supabase';

type AuthValue = {
  session: Session | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<string | null>;
  signUp: (email: string, password: string) => Promise<string | null>;
  signOut: () => Promise<void>;
};

/** The login saved on the phone, even when it is too old to use online. */
async function savedSession(): Promise<Session | null> {
  try {
    const s = JSON.parse((await AsyncStorage.getItem(AUTH_KEY)) ?? 'null') as Session | null;
    return s?.user?.id && s.refresh_token ? s : null;
  } catch {
    return null;
  }
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    // Logins expire after an hour and renewing one needs internet. Without it
    // supabase-js reports "no session", which would lock the rider out of SOS.
    // So the saved login counts until the server really ends it.
    const useSaved = async () => {
      const saved = await savedSession();
      if (!alive) return;
      setSession(saved);
      setLoading(false);
    };
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      if (next || event === 'SIGNED_OUT') {
        setSession(next);
        setLoading(false);
      } else void useSaved();
    });
    void useSaved();
    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const value = useMemo<AuthValue>(
    () => ({
      session,
      loading,
      async signIn(email, password) {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        return error ? error.message : null;
      },
      async signUp(email, password) {
        const { data, error } = await supabase.auth.signUp({ email, password });
        if (error) return error.message;
        if (!data.session) return 'Account created. Check your email to confirm it, then sign in.';
        return null;
      },
      async signOut() {
        await supabase.auth.signOut();
      },
    }),
    [session, loading],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
