import { useState } from "react";
import Button from "./Button";
import Sheet from "./Sheet";

interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => Promise<unknown> | void;
  title: string;
  description: string;
  confirmLabel: string;
  /** When set, the user must type this exact text to enable the confirm button. */
  confirmText?: string;
  pending?: boolean;
}

function ConfirmBody({
  confirmText,
  onTyped,
}: {
  confirmText: string;
  onTyped: (ok: boolean) => void;
}) {
  return (
    <label className="mt-2 block">
      <span className="text-sm text-muted">
        Type <strong className="text-fg">{confirmText}</strong> to confirm
      </span>
      <input
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        className="mt-2 h-12 w-full rounded-xl border border-line bg-bg px-3 text-fg outline-none focus:border-accent"
        onChange={(e) => onTyped(e.target.value.trim().toLowerCase() === confirmText.toLowerCase())}
      />
    </label>
  );
}

export default function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel,
  confirmText,
  pending = false,
}: ConfirmDialogProps) {
  const [typedOk, setTypedOk] = useState(false);
  const close = () => {
    setTypedOk(false);
    onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={close}
      title={title}
      description={description}
      footer={
        <>
          <Button className="flex-1" onClick={close} disabled={pending}>
            Cancel
          </Button>
          <Button
            variant="danger"
            className="flex-1"
            loading={pending}
            disabled={!!confirmText && !typedOk}
            onClick={() => void onConfirm()}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      {confirmText ? <ConfirmBody confirmText={confirmText} onTyped={setTypedOk} /> : null}
    </Sheet>
  );
}
