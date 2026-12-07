import { Check } from "lucide-react";
import { useRef } from "react";
import type { InstructionStep } from "../api/recipes";
import Button from "./Button";
import StepTimer from "./StepTimer";

interface StepListProps {
  recipeId: string;
  recipeTitle: string;
  steps: InstructionStep[];
  done: Set<string>;
  onToggle: (id: string) => void;
  /** Cooking mode: larger text and a "next step" button on the current step. */
  cooking: boolean;
}

function scrollBehavior(): ScrollBehavior {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
}

export default function StepList({
  recipeId,
  recipeTitle,
  steps,
  done,
  onToggle,
  cooking,
}: StepListProps) {
  const itemRefs = useRef(new Map<number, HTMLLIElement>());
  if (!steps.length) return <p className="text-muted">No steps listed.</p>;

  const ordered = [...steps].sort((a, b) => a.stepNumber - b.stepNumber);
  const currentIndex = ordered.findIndex((_, i) => !done.has(String(i)));

  const complete = (index: number) => {
    const wasDone = done.has(String(index));
    onToggle(String(index));
    if (!wasDone) {
      const next = ordered.findIndex((_, i) => i > index && !done.has(String(i)));
      itemRefs.current.get(next)?.scrollIntoView({ block: "center", behavior: scrollBehavior() });
    }
  };

  return (
    <ol className="space-y-3">
      {ordered.map((step, index) => {
        const id = String(index);
        const isDone = done.has(id);
        const isCurrent = index === currentIndex;
        const group = step.group?.trim() || undefined;
        const showGroup = group && group !== (ordered[index - 1]?.group?.trim() || undefined);
        const label = step.stepName ? `${step.stepName}` : `Step ${index + 1}`;

        return (
          <li
            key={`${step.stepNumber}-${index}`}
            ref={(el) => {
              if (el) itemRefs.current.set(index, el);
              else itemRefs.current.delete(index);
            }}
            className="scroll-mt-24"
          >
            {showGroup && <h3 className="mt-4 mb-2 text-xl font-semibold">{group}</h3>}
            <div
              className={`flex gap-4 rounded-3xl p-4 transition-colors md:gap-5 md:p-5 ${
                isCurrent && cooking ? "bg-card ring-2 ring-accent/60" : isCurrent ? "bg-card" : ""
              } ${isDone ? "opacity-50" : ""}`}
            >
              <button
                type="button"
                onClick={() => complete(index)}
                aria-pressed={isDone}
                aria-label={
                  isDone
                    ? `Step ${index + 1} done. Mark as not done`
                    : `Mark step ${index + 1} done`
                }
                className={`grid size-13 shrink-0 place-items-center rounded-2xl font-display text-2xl font-bold tabular-nums transition-colors md:size-14 md:text-3xl ${
                  isDone
                    ? "bg-accent text-bg"
                    : isCurrent
                      ? "border-2 border-accent text-accent"
                      : "border border-line text-muted"
                }`}
              >
                {isDone ? <Check className="size-6" strokeWidth={3} /> : index + 1}
              </button>

              <div className="min-w-0 flex-1 pt-1">
                {step.stepName && (
                  <h3 className="mb-1 text-lg font-semibold md:text-xl">{step.stepName}</h3>
                )}
                <p
                  className={`leading-relaxed whitespace-pre-line ${
                    cooking
                      ? "text-xl md:text-2xl md:leading-relaxed"
                      : "text-[1.0625rem] md:text-lg"
                  }`}
                >
                  {step.text}
                </p>

                {!!step.timerMinutes && step.timerMinutes > 0 && (
                  <StepTimer
                    timerId={`${recipeId}-step-${step.stepNumber}`}
                    label={`${label}: ${recipeTitle}`}
                    minutes={step.timerMinutes}
                  />
                )}

                {step.image && (
                  <div className="mt-4 aspect-[4/3] max-w-xl overflow-hidden rounded-2xl bg-card">
                    <img
                      src={step.image.url}
                      alt={`Step ${index + 1}`}
                      loading="lazy"
                      decoding="async"
                      className="size-full object-cover"
                    />
                  </div>
                )}

                {cooking && isCurrent && (
                  <Button variant="primary" className="mt-5" onClick={() => complete(index)}>
                    {index === ordered.length - 1 ? "Finish" : "Done, next step"}
                  </Button>
                )}
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
