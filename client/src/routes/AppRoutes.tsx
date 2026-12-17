import { useQueryClient } from "@tanstack/react-query";
import { Suspense, useEffect } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import AppShell from "../components/AppShell";
import Splash from "../components/Splash";
import {
  CreateRecipePage,
  DashboardPage,
  EditRecipePage,
  ImportPage,
  ProfilePage,
  RecipeDetailPage,
  RecipesPage,
  SettingsPage,
  ShortcutGuidePage,
  SignInPage,
} from "./lazyPages";

interface FromState {
  from?: { pathname: string; search: string; hash?: string };
}

export default function AppRoutes() {
  const { user, loading, signedOutDeliberately } = useAuth();
  const location = useLocation();
  const queryClient = useQueryClient();
  const userId = user?.id;

  // Never show one account's cached recipes to the next person who signs in on this device.
  useEffect(() => {
    if (!userId) queryClient.clear();
  }, [userId, queryClient]);

  if (loading) return <Splash />;

  const from = (location.state as FromState | null)?.from;
  const signedInHome = from ? `${from.pathname}${from.search}${from.hash ?? ""}` : "/dashboard";
  const requireUser = user ? (
    <AppShell />
  ) : (
    <Navigate
      to="/"
      replace
      // Only remember where they were if the session expired, not if they chose to leave.
      state={
        signedOutDeliberately
          ? undefined
          : // The hash carries an iOS Shortcut import (/import#...), so it survives sign-in too.
            { from: { pathname: location.pathname, search: location.search, hash: location.hash } }
      }
    />
  );

  return (
    <Suspense fallback={<Splash />}>
      <Routes>
        <Route path="/" element={user ? <Navigate to={signedInHome} replace /> : <SignInPage />} />
        <Route element={requireUser}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/recipes" element={<RecipesPage />} />
          <Route path="/recipes/new" element={<CreateRecipePage />} />
          <Route path="/recipes/:id" element={<RecipeDetailPage />} />
          <Route path="/recipes/:id/edit" element={<EditRecipePage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/import" element={<ImportPage />} />
          <Route path="/shortcut" element={<ShortcutGuidePage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
