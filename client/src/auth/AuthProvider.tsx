import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { authApiClient } from "../api/auth";
import { httpClient } from "../api/http";
import type { User, UserPreferences } from "../api/types";
import { AuthContext } from "./AuthContext";

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [signedOutDeliberately, setSignedOutDeliberately] = useState(false);
  const prefsQueue = useRef<Promise<unknown>>(Promise.resolve());

  useEffect(() => {
    httpClient.onUnauthorized(() => setUser(null));
    authApiClient
      .me()
      .then(({ user }) => setUser(user))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  const signIn = useCallback(async (provider: string, credential: string) => {
    const { user } = await authApiClient.signIn(provider, credential);
    setSignedOutDeliberately(false);
    setUser(user);
  }, []);

  const endSession = useCallback(() => {
    setSignedOutDeliberately(true);
    setUser(null);
  }, []);

  const signOut = useCallback(async () => {
    try {
      await authApiClient.logout();
    } finally {
      endSession();
    }
  }, [endSession]);

  const updatePreferences = useCallback(async (patch: Partial<UserPreferences>) => {
    setUser((u) => (u ? { ...u, preferences: { ...u.preferences, ...patch } } : u));
    // Serialize writes so rapid changes (e.g. clicking through themes) land in order.
    const next = prefsQueue.current.then(() => authApiClient.updatePreferences(patch));
    prefsQueue.current = next.catch(() => undefined);
    await next;
  }, []);

  const value = useMemo(
    () => ({
      user,
      loading,
      signIn,
      signOut,
      updatePreferences,
      setUser,
      endSession,
      signedOutDeliberately,
    }),
    [user, loading, signIn, signOut, updatePreferences, endSession, signedOutDeliberately]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
