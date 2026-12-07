import { useEffect, useRef, useState } from "react";
import { authApiClient } from "../api/auth";

interface GoogleCredentialResponse {
  credential: string;
}

interface GoogleIdentity {
  accounts: {
    id: {
      initialize(config: {
        client_id: string;
        callback: (res: GoogleCredentialResponse) => void;
        nonce?: string;
        ux_mode?: "popup" | "redirect";
        use_fedcm_for_prompt?: boolean;
      }): void;
      renderButton(el: HTMLElement, options: Record<string, unknown>): void;
    };
  };
}

declare global {
  interface Window {
    google?: GoogleIdentity;
  }
}

const GSI_SRC = "https://accounts.google.com/gsi/client";
let scriptPromise: Promise<void> | undefined;

function loadGsi(): Promise<void> {
  scriptPromise ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = GSI_SRC;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      scriptPromise = undefined;
      reject(new Error("Couldn't load Google sign-in"));
    };
    document.head.appendChild(s);
  });
  return scriptPromise;
}

interface Props {
  clientId: string;
  onCredential: (credential: string) => void;
  onError: (message: string) => void;
  theme?: "outline" | "filled_black";
}

/**
 * Renders Google's official sign-in button (Google Identity Services). A server-issued
 * nonce is bound to this browser via an httpOnly cookie and embedded in the ID token.
 */
export default function GoogleSignInButton({
  clientId,
  onCredential,
  onError,
  theme = "outline",
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const callbacks = useRef({ onCredential, onError });
  useEffect(() => {
    callbacks.current = { onCredential, onError };
  });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [{ nonce }] = await Promise.all([authApiClient.nonce(), loadGsi()]);
        if (cancelled || !ref.current || !window.google) return;
        window.google.accounts.id.initialize({
          client_id: clientId,
          nonce,
          ux_mode: "popup",
          use_fedcm_for_prompt: true,
          callback: (res) => callbacks.current.onCredential(res.credential),
        });
        window.google.accounts.id.renderButton(ref.current, {
          type: "standard",
          theme,
          size: "large",
          shape: "pill",
          text: "continue_with",
          width: Math.min(ref.current.offsetWidth || 320, 400),
        });
        setReady(true);
      } catch (err) {
        if (!cancelled) callbacks.current.onError((err as Error).message);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [clientId, theme]);

  return (
    <div className="w-full flex justify-center min-h-[44px]" aria-busy={!ready}>
      <div ref={ref} className="w-full flex justify-center" />
    </div>
  );
}
