/**
 * Modal <dialog>s render in the browser's top layer, above any z-index, so toasts rendered in
 * the normal document would sit dimmed behind an open sheet. The toaster lives in a manual
 * popover (also top layer); re-showing it moves it above the most recently opened dialog.
 */
export const TOAST_LAYER_EVENT = "dinnerparty:raise-toasts";

export function raiseToasts(): void {
  window.dispatchEvent(new Event(TOAST_LAYER_EVENT));
}
