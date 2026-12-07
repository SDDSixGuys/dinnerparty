import { isDark } from "./color";

/** The colour tokens every preset defines (see ThemeContext presets). */
export interface ThemeTokens {
  sidebar: string;
  sidebarText: string;
  sidebarHover: string;
  sidebarActive: string;
  sidebarBorder: string;
  bg: string;
  text: string;
  textMuted: string;
  accent: string;
  border: string;
  card: string;
  buttonBg: string;
  buttonText: string;
  danger?: string;
}

/**
 * Maps a preset onto the CSS custom properties that index.css exposes to Tailwind
 * (bg-bg, text-fg, border-line, bg-btn ...). Every colour on screen comes from the preset.
 */
export function themeToCssVars(theme: ThemeTokens): Record<string, string> {
  return {
    "--c-bg": theme.bg,
    "--c-text": theme.text,
    "--c-text-muted": theme.textMuted,
    "--c-accent": theme.accent,
    "--c-border": theme.border,
    "--c-card": theme.card,
    "--c-nav": theme.sidebar,
    "--c-nav-text": theme.sidebarText,
    "--c-nav-hover": theme.sidebarHover,
    "--c-nav-active": theme.sidebarActive,
    "--c-nav-border": theme.sidebarBorder,
    "--c-button": theme.buttonBg,
    "--c-button-text": theme.buttonText,
    "--c-danger": theme.danger ?? (isDark(theme.bg) ? "#ff6b6b" : "#c92a2a"),
  };
}
