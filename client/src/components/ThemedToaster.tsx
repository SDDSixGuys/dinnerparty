import { useEffect, useRef } from "react";
import { Toaster } from "react-hot-toast";
import { TOAST_LAYER_EVENT } from "../lib/toastLayer";

export default function ThemedToaster() {
  const layer = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = layer.current;
    if (!el || typeof el.showPopover !== "function") return;
    const raise = () => {
      if (el.matches(":popover-open")) el.hidePopover();
      el.showPopover();
    };
    raise();
    window.addEventListener(TOAST_LAYER_EVENT, raise);
    return () => window.removeEventListener(TOAST_LAYER_EVENT, raise);
  }, []);

  return (
    <div
      ref={layer}
      popover="manual"
      // Zero-size, transparent anchor: the toaster positions itself fixed to the viewport.
      className="m-0 size-0 overflow-visible border-0 bg-transparent p-0 inset-auto"
    >
      <Toaster
        position="top-center"
        containerStyle={{ top: "calc(env(safe-area-inset-top) + 0.75rem)" }}
        toastOptions={{
          duration: 3500,
          style: {
            background: "var(--c-card)",
            color: "var(--c-text)",
            border: "1px solid var(--c-border)",
            borderRadius: "1rem",
            padding: "0.75rem 1rem",
            fontSize: "0.9375rem",
            maxWidth: "min(92vw, 28rem)",
          },
          success: { iconTheme: { primary: "var(--c-accent)", secondary: "var(--c-card)" } },
          error: { iconTheme: { primary: "var(--c-danger)", secondary: "var(--c-card)" } },
        }}
      />
    </div>
  );
}
