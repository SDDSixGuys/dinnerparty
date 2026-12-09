import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { BellRing } from "lucide-react";
import { useAuth } from "./auth/AuthContext";
import { alarmPlayer } from "./lib/alarm/AlarmPlayer";

export interface Timer {
  id: string;
  label: string;
  totalSeconds: number;
  secondsLeft: number;
  isActive: boolean;
  /** Wall-clock end time while running. Counting from this keeps timers accurate even when
   * the browser throttles intervals (backgrounded tab, locked phone). */
  endsAt: number | null;
}

interface TimerContextType {
  timers: Timer[];
  startTimer: (id: string, label: string, minutes: number) => void;
  toggleTimer: (id: string) => void;
  resetTimer: (id: string) => void;
  removeTimer: (id: string) => void;
  dismissAlarm: () => void;
  alarmTimerId: string | null;
}

const TimerContext = createContext<TimerContextType>({
  timers: [],
  startTimer: () => {},
  toggleTimer: () => {},
  resetTimer: () => {},
  removeTimer: () => {},
  dismissAlarm: () => {},
  alarmTimerId: null,
});

// eslint-disable-next-line react-refresh/only-export-components
export function useTimers() {
  return useContext(TimerContext);
}

export function TimerProvider({ children }: { children: React.ReactNode }) {
  const [timers, setTimers] = useState<Timer[]>([]);
  const [alarmTimerId, setAlarmTimerId] = useState<string | null>(null);

  const { user } = useAuth();
  const alarmSound = user?.preferences.alarmSound ?? "chime";
  const alarmVolume = user?.preferences.alarmVolume ?? 80;
  const alarmTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Any tap keeps audio unlocked, so the alarm can play even if iOS suspended it since the
  // timer was started (screen lock, switching apps).
  useEffect(() => {
    const unlock = () => alarmPlayer.unlock();
    window.addEventListener("pointerup", unlock, true);
    window.addEventListener("keydown", unlock, true);
    return () => {
      window.removeEventListener("pointerup", unlock, true);
      window.removeEventListener("keydown", unlock, true);
    };
  }, []);

  const stopAlarmSound = useCallback(() => {
    alarmPlayer.stop();
    if (alarmTimeoutRef.current) {
      clearTimeout(alarmTimeoutRef.current);
      alarmTimeoutRef.current = null;
    }
  }, []);

  const playAlarm = useCallback(() => {
    void alarmPlayer.start(alarmSound, alarmVolume);
    alarmTimeoutRef.current = setTimeout(() => {
      stopAlarmSound();
      setAlarmTimerId(null);
    }, 60000);
    navigator.vibrate?.([300, 150, 300, 150, 300]);
  }, [alarmSound, alarmVolume, stopAlarmSound]);

  const dismissAlarm = useCallback(() => {
    stopAlarmSound();
    if (alarmTimerId) {
      setTimers((prev) => prev.filter((t) => t.id !== alarmTimerId));
    }
    setAlarmTimerId(null);
  }, [alarmTimerId, stopAlarmSound]);

  useEffect(() => stopAlarmSound, [stopAlarmSound]);

  // Recompute remaining time from the end timestamp while any timer runs.
  const hasActive = timers.some((t) => t.isActive);
  useEffect(() => {
    if (!hasActive) return;
    const tick = () => {
      const now = Date.now();
      setTimers((prev) =>
        prev.map((t) => {
          if (!t.isActive || t.endsAt === null) return t;
          const secondsLeft = Math.max(0, Math.ceil((t.endsAt - now) / 1000));
          return secondsLeft === t.secondsLeft ? t : { ...t, secondsLeft };
        })
      );
    };
    const interval = setInterval(tick, 250);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [hasActive]);

  // Detect when a timer hits zero
  useEffect(() => {
    const finished = timers.find((t) => t.isActive && t.secondsLeft === 0);
    if (finished && !alarmTimerId) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setTimers((prev) =>
        prev.map((t) => (t.id === finished.id ? { ...t, isActive: false, endsAt: null } : t))
      );
      setAlarmTimerId(finished.id);
      playAlarm();
    }
  }, [timers, alarmTimerId, playAlarm]);

  const startTimer = useCallback((id: string, label: string, minutes: number) => {
    // Called from the tap handler, so iOS allows the alarm to play later.
    alarmPlayer.unlock();
    const now = Date.now();
    setTimers((prev) => {
      const existing = prev.find((t) => t.id === id);
      if (existing) {
        return prev.map((t) =>
          t.id === id ? { ...t, isActive: true, endsAt: now + t.secondsLeft * 1000 } : t
        );
      }
      const totalSeconds = Math.round(minutes * 60);
      return [
        ...prev,
        {
          id,
          label,
          totalSeconds,
          secondsLeft: totalSeconds,
          isActive: true,
          endsAt: now + totalSeconds * 1000,
        },
      ];
    });
  }, []);

  const toggleTimer = useCallback((id: string) => {
    alarmPlayer.unlock();
    const now = Date.now();
    setTimers((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t;
        if (t.isActive) return { ...t, isActive: false, endsAt: null };
        return { ...t, isActive: true, endsAt: now + t.secondsLeft * 1000 };
      })
    );
  }, []);

  const resetTimer = useCallback((id: string) => {
    setTimers((prev) =>
      prev.map((t) =>
        t.id === id ? { ...t, secondsLeft: t.totalSeconds, isActive: false, endsAt: null } : t
      )
    );
  }, []);

  const removeTimer = useCallback((id: string) => {
    setTimers((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const alarmTimer = timers.find((t) => t.id === alarmTimerId);

  return (
    <TimerContext.Provider
      value={{
        timers,
        startTimer,
        toggleTimer,
        resetTimer,
        removeTimer,
        dismissAlarm,
        alarmTimerId,
      }}
    >
      {children}

      {/* Global alarm overlay */}
      {alarmTimer && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="timer-alarm-title"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-6 backdrop-blur-md"
        >
          <div className="w-full max-w-sm rounded-3xl border border-line bg-card p-8 text-center shadow-2xl">
            <div className="mx-auto mb-5 grid size-16 animate-pulse place-items-center rounded-full bg-accent/15 text-accent">
              <BellRing className="size-8" aria-hidden />
            </div>
            <h2 id="timer-alarm-title" className="text-2xl font-semibold">
              Time's up
            </h2>
            <p className="mt-2 text-muted">{alarmTimer.label}</p>
            <button
              autoFocus
              onClick={dismissAlarm}
              className="mt-8 min-h-14 w-full rounded-2xl bg-btn text-lg font-semibold text-btn-fg transition-transform active:scale-95"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}
    </TimerContext.Provider>
  );
}
