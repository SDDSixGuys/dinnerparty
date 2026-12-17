/** iCloud link for the "Save to DinnerParty" Shortcut (built from docs/ios-shortcut.md). */
export const IOS_SHORTCUT_URL = "https://www.icloud.com/shortcuts/eaa5501d35494aeea309e96a0693ae50";

/** iPhone or iPad (iPadOS reports itself as a Mac, so touch support gives it away). */
export function isIOS(): boolean {
  if (typeof navigator === "undefined") return false;
  return (
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
  );
}

/** Running as the home-screen app, which keeps its sign-in separate from Safari's. */
export function isHomeScreenApp(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}
