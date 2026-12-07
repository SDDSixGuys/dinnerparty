import { ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";
import IconButton from "./IconButton";

interface PageHeaderProps {
  title: string;
  /** Leave the title out of the bar when the page renders its own big <h1>. */
  hideTitle?: boolean;
  onBack?: () => void;
  backLabel?: string;
  actions?: ReactNode;
}

/**
 * Sticky top bar. Clears the notch/status bar via the safe-area inset, and gives every
 * nested page an explicit back button (there's no browser chrome in the home-screen app).
 */
export default function PageHeader({
  title,
  hideTitle = false,
  onBack,
  backLabel = "Back",
  actions,
}: PageHeaderProps) {
  return (
    <header className="sticky top-0 z-30 bg-bg/85 pt-safe backdrop-blur-xl supports-[not(backdrop-filter:blur(1px))]:bg-bg">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-1 px-safe md:h-16 md:px-8">
        {onBack && (
          <IconButton label={backLabel} onClick={onBack} className="-ml-2.5">
            <ChevronLeft className="size-6" />
          </IconButton>
        )}
        {hideTitle ? (
          <div className="flex-1" />
        ) : (
          <h1 className="min-w-0 flex-1 truncate text-lg font-semibold md:text-xl">{title}</h1>
        )}
        {actions && <div className="-mr-2 flex items-center gap-1">{actions}</div>}
      </div>
    </header>
  );
}
