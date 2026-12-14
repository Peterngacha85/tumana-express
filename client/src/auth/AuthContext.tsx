import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, isSessionOver, refresh, setAccessToken, setOnSessionEnded, type SignedIn, type User } from '../lib/api';
import { finishGoogle } from '../lib/google';
import { clearNews } from '../lib/news';

interface Auth {
  /** `offline`: the server did not answer, so we do not know yet whether someone is signed in. */
  state: 'loading' | 'offline' | 'ready';
  user: User | null;
  signIn: (result: SignedIn) => void;
  setUser: (user: User) => void;
  signOut: () => Promise<void>;
  retry: () => void;
}

const AuthContext = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Auth['state']>('loading');
  const [user, setUser] = useState<User | null>(null);

  const clear = useCallback(() => {
    setAccessToken(null);
    clearNews();
    setUser(null);
  }, []);

  const restore = useCallback(async () => {
    try {
      setUser(await (finishGoogle() ?? refresh()));
      setState('ready');
    } catch (err) {
      setState(isSessionOver(err) ? 'ready' : 'offline');
    }
  }, []);

  useEffect(() => {
    setOnSessionEnded(clear);
    void restore();
  }, [clear, restore]);

  const value = useMemo<Auth>(
    () => ({
      state,
      user,
      setUser,
      signIn: (result) => {
        setAccessToken(result.accessToken);
        setUser(result.user);
      },
      signOut: async () => {
        await api.post('/auth/logout');
        clear();
      },
      retry: () => {
        setState('loading');
        void restore();
      },
    }),
    [state, user, clear, restore],
  );
  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth(): Auth {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('useAuth needs an AuthProvider around it');
  return auth;
}

/** For screens behind a guard, where someone is always signed in. */
export function useUser(): User {
  const { user } = useAuth();
  if (!user) throw new Error('useUser needs a signed-in screen');
  return user;
}
