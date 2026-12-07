import { Pause, Play, RotateCcw, Timer as TimerIcon } from "lucide-react";
import { useTimers } from "../TimerContext";
import { formatClock } from "../lib/format";

interface StepTimerProps {
  timerId: string;
  label: string;
  minutes: number;
}

/** Big, glanceable timer pill. Timers live in TimerContext, so they keep running if you
 * leave the page (and show in the floating timer stack). */
export default function StepTimer({ timerId, label, minutes }: StepTimerProps) {
  const { timers, startTimer, toggleTimer, resetTimer } = useTimers();
  const timer = timers.find((t) => t.id === timerId);
  const total = Math.round(minutes * 60);
  const secondsLeft = timer?.secondsLeft ?? total;
  const running = timer?.isActive ?? false;
  const progress = timer ? 1 - secondsLeft / Math.max(1, timer.totalSeconds) : 0;

  const onMain = () => {
    if (!timer) startTimer(timerId, label, minutes);
    else toggleTimer(timerId);
  };

  return (
    <div className="mt-4 flex items-center gap-2">
      <button
        type="button"
        onClick={onMain}
        aria-label={
          !timer
            ? `Start ${formatClock(total)} timer`
            : running
              ? `Pause timer, ${formatClock(secondsLeft)} left`
              : `Resume timer, ${formatClock(secondsLeft)} left`
        }
        className={`relative inline-flex min-h-12 items-center gap-2.5 overflow-hidden rounded-full pr-5 pl-4 font-semibold transition-colors ${
          running ? "bg-btn text-btn-fg" : "border border-line bg-card text-fg hover:border-accent"
        }`}
      >
        {timer && (
          <span
            aria-hidden
            className="absolute inset-y-0 left-0 bg-fg/10 transition-[width] duration-300"
            style={{ width: `${progress * 100}%` }}
          />
        )}
        <span className="relative flex items-center gap-2.5">
          {!timer ? (
            <TimerIcon className="size-5" aria-hidden />
          ) : running ? (
            <Pause className="size-5" aria-hidden />
          ) : (
            <Play className="size-5" aria-hidden />
          )}
          <span className="font-display text-xl tabular-nums" role="timer">
            {formatClock(secondsLeft)}
          </span>
          {!timer && <span className="text-sm font-medium text-muted">Start timer</span>}
        </span>
      </button>
      {timer && !running && secondsLeft < total && (
        <button
          type="button"
          onClick={() => resetTimer(timerId)}
          aria-label="Reset timer"
          className="grid size-12 place-items-center rounded-full text-muted hover:text-fg"
        >
          <RotateCcw className="size-5" />
        </button>
      )}
    </div>
  );
}
