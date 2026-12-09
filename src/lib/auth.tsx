import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { queryClient } from './queryClient';

interface AuthState {
  session: Session | null;
  userId: string | null;
  ready: boolean;
  recovering: boolean;
}

const AuthContext = createContext<AuthState>({ session: null, userId: null, ready: false, recovering: false });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ session: null, userId: null, ready: false, recovering: false });

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (active) setState((s) => ({ ...s, session: data.session, userId: data.session?.user.id ?? null, ready: true }));
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      setState((s) => {
        if (s.userId && s.userId !== (session?.user.id ?? null)) queryClient.clear();
        return {
          session,
          userId: session?.user.id ?? null,
          ready: true,
          recovering: event === 'PASSWORD_RECOVERY' ? true : event === 'SIGNED_OUT' ? false : s.recovering,
        };
      });
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);

/** Identifiant de l'utilisateur connecté (les pages protégées garantissent sa présence). */
export function useMe(): string {
  const { userId } = useAuth();
  if (!userId) throw new Error('Connexion requise');
  return userId;
}

export async function signOut() {
  // « local » : la session de cet appareil est effacée même si le compte vient d'être supprimé
  await supabase.auth.signOut({ scope: 'local' });
  queryClient.clear();
}
