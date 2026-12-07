import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { raiseToasts } from "../lib/toastLayer";
import IconButton from "./IconButton";

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
}

/**
 * Modal built on <dialog>: focus trapping, Escape and the top layer come from the browser.
 * Renders as a bottom sheet on phones (thumb-reachable) and a centred panel on larger screens.
 * Content only mounts while open, so form state resets each time.
 */
export default function Sheet({ open, onClose, title, description, children, footer }: SheetProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      raiseToasts();
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        // A click on the dialog element itself (not its content) is a click on the backdrop.
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {open && (
        <>
          <div className="flex items-start gap-3 px-5 pt-3 pb-2 md:pt-4">
            <div className="min-w-0 flex-1 pt-2.5">
              <h2 id={titleId} className="text-xl font-semibold leading-tight">
                {title}
              </h2>
              {description && (
                <p id={descId} className="mt-1 text-sm text-muted">
                  {description}
                </p>
              )}
            </div>
            <IconButton label="Close" onClick={onClose} className="-mr-2">
              <X className="size-5" />
            </IconButton>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-4">
            {children}
          </div>
          {footer && (
            <div className="flex gap-3 border-t border-line px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:pb-4">
              {footer}
            </div>
          )}
          {!footer && <div className="pb-[env(safe-area-inset-bottom)]" />}
        </>
      )}
    </dialog>
  );
}
