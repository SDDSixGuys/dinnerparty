import { Pause, Play, Timer as TimerIcon, X } from "lucide-react";
import { useLocation } from "react-router-dom";
import { useTimers } from "../TimerContext";
import { formatClock } from "../lib/format";

/**
 * Running timers follow you around the app, so you can browse another recipe while the
 * pasta boils. Hidden on the recipe page that owns them (it shows them inline).
 */
export default function ActiveTimers() {
  const { timers, toggleTimer, removeTimer } = useTimers();
  const { pathname } = useLocation();
  const recipeMatch = /^\/recipes\/([^/]+)$/.exec(pathname);
  const visible = timers.filter((t) => !recipeMatch || !t.id.startsWith(`${recipeMatch[1]}-`));
  if (!visible.length) return null;

  return (
    <div
      className="fixed right-3 z-40 flex max-w-[calc(100vw-1.5rem)] flex-col items-end gap-2 md:right-6 md:bottom-6"
      style={{ bottom: "calc(var(--tabbar-h) + env(safe-area-inset-bottom) + 0.75rem)" }}
      aria-label="Running timers"
      role="region"
    >
      {visible.map((t) => (
        <div
          key={t.id}
          className="flex items-center gap-1 rounded-full border border-line bg-card py-1 pr-1 pl-4 shadow-lg"
        >
          <TimerIcon className="size-4 shrink-0 text-accent" aria-hidden />
          <span className="ml-1 max-w-36 truncate text-sm text-muted">{t.label}</span>
          <span
            className="ml-2 font-display text-lg font-semibold tabular-nums"
            aria-live="off"
            role="timer"
          >
            {formatClock(t.secondsLeft)}
          </span>
          <button
            type="button"
            onClick={() => toggleTimer(t.id)}
            aria-label={t.isActive ? `Pause ${t.label}` : `Resume ${t.label}`}
            className="grid size-11 place-items-center rounded-full hover:bg-fg/8"
          >
            {t.isActive ? <Pause className="size-4.5" /> : <Play className="size-4.5" />}
          </button>
          {!t.isActive && (
            <button
              type="button"
              onClick={() => removeTimer(t.id)}
              aria-label={`Clear ${t.label}`}
              className="grid size-11 place-items-center rounded-full text-muted hover:bg-fg/8"
            >
              <X className="size-4.5" />
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
