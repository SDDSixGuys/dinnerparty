import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import toast from "react-hot-toast";
import { authApiClient } from "../api/auth";
import { useAuth } from "../auth/AuthContext";
import { useTheme } from "../ThemeContext";
import Button from "../components/Button";
import DevLoginForm from "../components/DevLoginForm";
import GoogleSignInButton from "../components/GoogleSignInButton";
import Logo from "../components/Logo";
import Skeleton from "../components/Skeleton";
import Spinner from "../components/Spinner";
import { isDark } from "../lib/color";
import { errorMessage } from "../lib/errors";

export default function SignInPage() {
  const { signIn } = useAuth();
  const { theme } = useTheme();
  const [signingIn, setSigningIn] = useState(false);
  const config = useQuery({
    queryKey: ["auth-config"],
    queryFn: () => authApiClient.config(),
    staleTime: Infinity,
  });

  const complete = async (provider: string, credential: string) => {
    setSigningIn(true);
    try {
      await signIn(provider, credential);
    } catch (err) {
      toast.error(errorMessage(err, "Sign-in failed. Please try again."));
      setSigningIn(false);
    }
  };

  const providers = config.data?.providers ?? [];
  const googleClientId = providers.includes("google") ? config.data?.googleClientId : undefined;

  return (
    <div className="relative min-h-dvh overflow-hidden bg-bg text-fg">
      <Logo className="pointer-events-none absolute -right-[18vmax] -bottom-[14vmax] size-[70vmax] text-fg opacity-[0.05]" />

      <div className="relative mx-auto flex min-h-dvh max-w-6xl flex-col px-safe pt-safe pb-safe md:px-10">
        <header className="flex h-16 items-center gap-2.5 md:h-20">
          <Logo className="size-9 text-fg" />
          <span className="font-display text-xl font-bold tracking-tight">dinnerparty</span>
        </header>

        <main className="flex flex-1 flex-col justify-center gap-10 py-10 md:flex-row md:items-center md:gap-16">
          <div className="md:flex-1">
            <h1 className="font-display text-[clamp(2.75rem,9vw,5.75rem)] leading-[0.95] font-bold tracking-[-0.035em]">
              Your recipes, ready at the stove.
            </h1>
            <p className="mt-6 max-w-[34ch] text-lg text-muted md:text-xl">
              Save recipes from any site or write your own, sort them into folders, and cook step by
              step with timers that keep the screen awake.
            </p>
          </div>

          <section
            aria-labelledby="sign-in-title"
            className="w-full rounded-3xl border border-line bg-card p-6 shadow-xl md:max-w-sm md:p-8"
          >
            <h2 id="sign-in-title" className="text-2xl font-semibold">
              Sign in
            </h2>
            <p className="mt-1 mb-6 text-muted">New here? Signing in creates your recipe box.</p>

            {config.isPending && <Skeleton className="h-11 w-full rounded-full" />}

            {config.isError && (
              <div role="alert">
                <p className="mb-3 text-sm">
                  Couldn't reach dinnerparty. Check your connection and try again.
                </p>
                <Button onClick={() => void config.refetch()} className="w-full">
                  Try again
                </Button>
              </div>
            )}

            {signingIn && (
              <p
                className="flex items-center justify-center gap-2 py-2 text-muted"
                aria-live="polite"
              >
                <Spinner /> Signing you in…
              </p>
            )}

            {!signingIn && googleClientId && (
              <GoogleSignInButton
                clientId={googleClientId}
                theme={isDark(theme.card) ? "filled_black" : "outline"}
                onCredential={(credential) => void complete("google", credential)}
                onError={(message) => toast.error(message)}
              />
            )}

            {config.isSuccess && !googleClientId && !providers.includes("dev") && (
              <p className="text-sm text-muted">Sign-in isn't configured on this server yet.</p>
            )}

            {!signingIn && providers.includes("dev") && (
              <DevLoginForm onSubmit={(email) => complete("dev", email)} />
            )}
          </section>
        </main>
      </div>
    </div>
  );
}
