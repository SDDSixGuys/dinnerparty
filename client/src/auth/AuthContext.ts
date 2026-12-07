import { createContext, useContext } from "react";
import type { User, UserPreferences } from "../api/types";

export interface AuthContextValue {
  user: User | null;
  loading: boolean;
  signIn: (provider: string, credential: string) => Promise<void>;
  signOut: () => Promise<void>;
  /** Optimistically updates preferences locally and persists them to the account. */
  updatePreferences: (patch: Partial<UserPreferences>) => Promise<void>;
  setUser: (user: User | null) => void;
  /** Clears the local session after a deliberate sign-out (vs. an expired session). */
  endSession: () => void;
  /** True when the user signed out on purpose, so sign-in shouldn't return them to the old page. */
  signedOutDeliberately: boolean;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
