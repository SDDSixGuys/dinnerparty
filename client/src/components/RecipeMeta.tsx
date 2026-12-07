import { Clock, Gauge } from "lucide-react";
import type { Difficulty } from "../api/recipes";
import { formatMinutes } from "../lib/format";

const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  easy: "Easy",
  medium: "Medium",
  hard: "Hard",
};

export default function RecipeMeta({
  totalTimeMinutes,
  difficulty,
  className = "",
}: {
  totalTimeMinutes: number;
  difficulty: Difficulty;
  className?: string;
}) {
  const time = formatMinutes(totalTimeMinutes);
  return (
    <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted ${className}`}>
      {time && (
        <span className="inline-flex items-center gap-1">
          <Clock aria-hidden className="size-3.5" />
          {time}
        </span>
      )}
      <span className="inline-flex items-center gap-1">
        <Gauge aria-hidden className="size-3.5" />
        {DIFFICULTY_LABEL[difficulty] ?? difficulty}
      </span>
    </div>
  );
}
