import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useAuth } from "./auth/AuthContext";
import type { FontSize } from "./api/types";
import { isDark } from "./lib/color";
import { themeToCssVars, type ThemeTokens } from "./lib/themeVars";

export type { FontSize };

export interface ColorScheme extends ThemeTokens {
  name: string;
}

// eslint-disable-next-line react-refresh/only-export-components
export const presets: Record<string, ColorScheme> = {
  default: {
    name: "Default",
    sidebar: "#23324a",
    sidebarText: "#ffffff",
    sidebarHover: "#2d3f5d",
    sidebarActive: "#364b6f",
    sidebarBorder: "#1a2638",
    bg: "#1b2638",
    text: "#ffffff",
    textMuted: "#94a3b8",
    accent: "#60a5fa",
    border: "#2d3f5d",
    card: "#23324a",
    buttonBg: "#60a5fa",
    buttonText: "#1b2638",
  },
  midnight: {
    name: "Midnight",
    sidebar: "#0a0a0a",
    sidebarText: "#e5e5e5",
    sidebarHover: "#1a1a1a",
    sidebarActive: "#262626",
    sidebarBorder: "#262626",
    bg: "#0f0f0f",
    text: "#e5e5e5",
    textMuted: "#a3a3a3",
    accent: "#e5e5e5",
    border: "#262626",
    card: "#171717",
    buttonBg: "#e5e5e5",
    buttonText: "#0a0a0a",
  },
  warm: {
    name: "Warm",
    sidebar: "#faf7f2",
    sidebarText: "#44403c",
    sidebarHover: "#f5f0e8",
    sidebarActive: "#ede8df",
    sidebarBorder: "#e7e0d5",
    bg: "#fdfcfa",
    text: "#292524",
    textMuted: "#78716c",
    accent: "#b45309",
    border: "#e7e0d5",
    card: "#faf7f2",
    buttonBg: "#292524",
    buttonText: "#faf7f2",
  },
  ocean: {
    name: "Ocean",
    sidebar: "#f0f7ff",
    sidebarText: "#1e3a5f",
    sidebarHover: "#e0efff",
    sidebarActive: "#d0e5ff",
    sidebarBorder: "#c8ddf0",
    bg: "#f8fbff",
    text: "#0f2744",
    textMuted: "#5a7a9a",
    accent: "#2563eb",
    border: "#c8ddf0",
    card: "#f0f7ff",
    buttonBg: "#0f2744",
    buttonText: "#f0f7ff",
  },
  forest: {
    name: "Forest",
    sidebar: "#f2f7f2",
    sidebarText: "#1a3a2a",
    sidebarHover: "#e5f0e5",
    sidebarActive: "#d8e8d8",
    sidebarBorder: "#cce0cc",
    bg: "#f8faf8",
    text: "#1a3a2a",
    textMuted: "#5a7a6a",
    accent: "#16a34a",
    border: "#cce0cc",
    card: "#f2f7f2",
    buttonBg: "#1a3a2a",
    buttonText: "#f2f7f2",
  },
  rose: {
    name: "Rose",
    sidebar: "#fdf2f4",
    sidebarText: "#4a1d2e",
    sidebarHover: "#fce7ec",
    sidebarActive: "#f9d8e0",
    sidebarBorder: "#f0ccd4",
    bg: "#fef8f9",
    text: "#4a1d2e",
    textMuted: "#8a5a6a",
    accent: "#e11d48",
    border: "#f0ccd4",
    card: "#fdf2f4",
    buttonBg: "#4a1d2e",
    buttonText: "#fdf2f4",
  },
  nord: {
    name: "Nord",
    sidebar: "#2e3440",
    sidebarText: "#eceff4",
    sidebarHover: "#3b4252",
    sidebarActive: "#434c5e",
    sidebarBorder: "#434c5e",
    bg: "#3b4252",
    text: "#eceff4",
    textMuted: "#d8dee9",
    accent: "#88c0d0",
    border: "#4c566a",
    card: "#2e3440",
    buttonBg: "#88c0d0",
    buttonText: "#2e3440",
  },
  dracula: {
    name: "Dracula",
    sidebar: "#282a36",
    sidebarText: "#f8f8f2",
    sidebarHover: "#44475a",
    sidebarActive: "#6272a4",
    sidebarBorder: "#44475a",
    bg: "#1e1f29",
    text: "#f8f8f2",
    textMuted: "#6272a4",
    accent: "#bd93f9",
    border: "#44475a",
    card: "#282a36",
    buttonBg: "#ff79c6",
    buttonText: "#282a36",
  },
  sepia: {
    name: "Sepia",
    sidebar: "#efe7d5",
    sidebarText: "#5f4b32",
    sidebarHover: "#e6dac3",
    sidebarActive: "#ddd0b3",
    sidebarBorder: "#d3c5a1",
    bg: "#f4ecd8",
    text: "#5f4b32",
    textMuted: "#8c7a61",
    accent: "#964b00",
    border: "#d3c5a1",
    card: "#efe7d5",
    buttonBg: "#5f4b32",
    buttonText: "#efe7d5",
  },
  cyber: {
    name: "Cyber",
    sidebar: "#000000",
    sidebarText: "#00ff00",
    sidebarHover: "#001a00",
    sidebarActive: "#003300",
    sidebarBorder: "#00ff00",
    bg: "#050505",
    text: "#00ff00",
    textMuted: "#00b300",
    accent: "#00ff00",
    border: "#00ff00",
    card: "#000000",
    buttonBg: "#00ff00",
    buttonText: "#000000",
  },
  slate: {
    name: "Slate",
    sidebar: "#f8fafc",
    sidebarText: "#1e293b",
    sidebarHover: "#f1f5f9",
    sidebarActive: "#e2e8f0",
    sidebarBorder: "#cbd5e1",
    bg: "#ffffff",
    text: "#0f172a",
    textMuted: "#64748b",
    accent: "#334155",
    border: "#e2e8f0",
    card: "#f8fafc",
    buttonBg: "#0f172a",
    buttonText: "#ffffff",
  },
  carbon: {
    name: "Carbon",
    sidebar: "#292929",
    sidebarText: "#f2f2f2",
    sidebarHover: "#333333",
    sidebarActive: "#3d3d3d",
    sidebarBorder: "#3d3d3d",
    bg: "#323232",
    text: "#f2f2f2",
    textMuted: "#666666",
    accent: "#f66e0d",
    border: "#3d3d3d",
    card: "#292929",
    buttonBg: "#f66e0d",
    buttonText: "#292929",
  },
  miami_vice: {
    name: "Miami Vice",
    sidebar: "#24212b",
    sidebarText: "#f35588",
    sidebarHover: "#2d2936",
    sidebarActive: "#373242",
    sidebarBorder: "#05d9e8",
    bg: "#181819",
    text: "#05d9e8",
    textMuted: "#676767",
    accent: "#f35588",
    border: "#373242",
    card: "#24212b",
    buttonBg: "#05d9e8",
    buttonText: "#181819",
  },
  vaporwave: {
    name: "Vaporwave",
    sidebar: "#2d1b4d",
    sidebarText: "#ff71ce",
    sidebarHover: "#3d2566",
    sidebarActive: "#4d2f80",
    sidebarBorder: "#01cdfe",
    bg: "#1a0f2e",
    text: "#fff",
    textMuted: "#b967ff",
    accent: "#05ffa1",
    border: "#4d2f80",
    card: "#2d1b4d",
    buttonBg: "#ff71ce",
    buttonText: "#1a0f2e",
  },
  watermelon_punch: {
    name: "Watermelon",
    sidebar: "#2b3a2f",
    sidebarText: "#ff4d6d",
    sidebarHover: "#36493b",
    sidebarActive: "#415847",
    sidebarBorder: "#415847",
    bg: "#1e2b22",
    text: "#ff4d6d",
    textMuted: "#70a27d",
    accent: "#39ff14",
    border: "#415847",
    card: "#2b3a2f",
    buttonBg: "#ff4d6d",
    buttonText: "#1e2b22",
  },
  cyber_punk: {
    name: "Cyberpunk",
    sidebar: "#000b1e",
    sidebarText: "#ffee00",
    sidebarHover: "#001a3d",
    sidebarActive: "#002a5c",
    sidebarBorder: "#ff003c",
    bg: "#00050d",
    text: "#ffee00",
    textMuted: "#00ccff",
    accent: "#ff003c",
    border: "#002a5c",
    card: "#000b1e",
    buttonBg: "#ff003c",
    buttonText: "#00050d",
  },
  8008: {
    name: "8008",
    sidebar: "#333a45",
    sidebarText: "#f44c7f",
    sidebarHover: "#3e4652",
    sidebarActive: "#48525f",
    sidebarBorder: "#48525f",
    bg: "#2e343d",
    text: "#939eae",
    textMuted: "#5c6370",
    accent: "#f44c7f",
    border: "#48525f",
    card: "#333a45",
    buttonBg: "#f44c7f",
    buttonText: "#2e343d",
  },
  matcha: {
    name: "Matcha",
    sidebar: "#3b4b3b",
    sidebarText: "#ecf0f1",
    sidebarHover: "#485c48",
    sidebarActive: "#546d54",
    sidebarBorder: "#546d54",
    bg: "#2e3b2e",
    text: "#ecf0f1",
    textMuted: "#a3b18a",
    accent: "#f9e076",
    border: "#546d54",
    card: "#3b4b3b",
    buttonBg: "#f9e076",
    buttonText: "#2e3b2e",
  },
  lavender: {
    name: "Lavender",
    sidebar: "#4a4458",
    sidebarText: "#e6e1f3",
    sidebarHover: "#564f66",
    sidebarActive: "#625a74",
    sidebarBorder: "#625a74",
    bg: "#353140",
    text: "#e6e1f3",
    textMuted: "#9a94ad",
    accent: "#d0bcff",
    border: "#625a74",
    card: "#4a4458",
    buttonBg: "#d0bcff",
    buttonText: "#353140",
  },
  terracotta: {
    name: "Terracotta",
    sidebar: "#5d3a3a",
    sidebarText: "#f5e6e6",
    sidebarHover: "#6e4545",
    sidebarActive: "#7f5050",
    sidebarBorder: "#7f5050",
    bg: "#452b2b",
    text: "#f5e6e6",
    textMuted: "#a38181",
    accent: "#ffb4ab",
    border: "#7f5050",
    card: "#5d3a3a",
    buttonBg: "#ffb4ab",
    buttonText: "#452b2b",
  },
  denim: {
    name: "Denim",
    sidebar: "#2b3648",
    sidebarText: "#d6e2ff",
    sidebarHover: "#354359",
    sidebarActive: "#3f506a",
    sidebarBorder: "#3f506a",
    bg: "#1e2532",
    text: "#d6e2ff",
    textMuted: "#8e9bb3",
    accent: "#adc6ff",
    border: "#3f506a",
    card: "#2b3648",
    buttonBg: "#adc6ff",
    buttonText: "#1e2532",
  },
  olive: {
    name: "Olive",
    sidebar: "#424a2f",
    sidebarText: "#e3e6d8",
    sidebarHover: "#505a39",
    sidebarActive: "#5e6943",
    sidebarBorder: "#5e6943",
    bg: "#313723",
    text: "#e3e6d8",
    textMuted: "#949a83",
    accent: "#c0ca33",
    border: "#5e6943",
    card: "#424a2f",
    buttonBg: "#c0ca33",
    buttonText: "#313723",
  },
  dusk: {
    name: "Dusk",
    sidebar: "#3d3b50",
    sidebarText: "#f0f0f5",
    sidebarHover: "#494760",
    sidebarActive: "#555270",
    sidebarBorder: "#555270",
    bg: "#2d2b3a",
    text: "#f0f0f5",
    textMuted: "#a5a2bf",
    accent: "#ffafcc",
    border: "#555270",
    card: "#3d3b50",
    buttonBg: "#ffafcc",
    buttonText: "#2d2b3a",
  },
  desert: {
    name: "Desert",
    sidebar: "#52463e",
    sidebarText: "#f7ede2",
    sidebarHover: "#63554b",
    sidebarActive: "#746458",
    sidebarBorder: "#746458",
    bg: "#3d342e",
    text: "#f7ede2",
    textMuted: "#bda694",
    accent: "#f2cc8f",
    border: "#746458",
    card: "#52463e",
    buttonBg: "#f2cc8f",
    buttonText: "#3d342e",
  },
  honey: {
    name: "Honey",
    // Dark-on-honey: the original cream-on-amber text was ~1.5:1 contrast (unreadable).
    sidebar: "#fdb022",
    sidebarText: "#42210b",
    sidebarHover: "#fcd34d",
    sidebarActive: "#fac515",
    sidebarBorder: "#b54708",
    bg: "#fdb022",
    text: "#42210b",
    textMuted: "#7a2e0e",
    accent: "#7a2e0e",
    border: "#b54708",
    card: "#fde68a",
    buttonBg: "#7a2e0e",
    buttonText: "#fef3c7",
  },
  sweden: {
    name: "Sweden",
    sidebar: "#005293",
    sidebarText: "#fecc00",
    sidebarHover: "#005eb8",
    sidebarActive: "#0066cc",
    sidebarBorder: "#fecc00",
    bg: "#00457c",
    text: "#fecc00",
    textMuted: "#80b3ff",
    accent: "#fecc00",
    border: "#005eb8",
    card: "#005293",
    buttonBg: "#fecc00",
    buttonText: "#00457c",
  },
  mocha: {
    name: "Mocha",
    sidebar: "#3c2a21",
    sidebarText: "#e5e5cb",
    sidebarHover: "#4f392f",
    sidebarActive: "#5f4b41",
    sidebarBorder: "#5f4b41",
    bg: "#1a120b",
    text: "#d5cea3",
    textMuted: "#7c6d5d",
    accent: "#e5e5cb",
    border: "#3c2a21",
    card: "#3c2a21",
    buttonBg: "#d5cea3",
    buttonText: "#1a120b",
  },
  red_bull: {
    name: "Red Bull",
    sidebar: "#001d3d",
    sidebarText: "#ffffff",
    sidebarHover: "#003566",
    sidebarActive: "#001d3d",
    sidebarBorder: "#ff0000",
    bg: "#e5e5e5",
    text: "#001d3d",
    textMuted: "#5c6d7e",
    accent: "#ff0000",
    border: "#003566",
    card: "#ffffff",
    buttonBg: "#ffd60a",
    buttonText: "#001d3d",
  },
  salmon: {
    name: "Salmon",
    sidebar: "#ff8a8a",
    sidebarText: "#4a1d1d",
    sidebarHover: "#ff9999",
    sidebarActive: "#ff7a7a",
    sidebarBorder: "#e57373",
    bg: "#2d1b1b",
    text: "#ff8a8a",
    textMuted: "#ebdae4",
    accent: "#ff8a8a",
    border: "#4a2c2c",
    card: "#3d2525",
    buttonBg: "#ff8a8a",
    buttonText: "#2d1b1b",
  },
  mcdonalds: {
    name: "Golden Arches",
    sidebar: "#bd0018",
    sidebarText: "#ffbc0d",
    sidebarHover: "#ffbc0d",
    sidebarActive: "#9e0014",
    sidebarBorder: "#ffbc0d",
    bg: "#bd0018",
    text: "#ffbc0d",
    textMuted: "#fff",
    accent: "#ffbc0d",
    border: "#cb4c4e",
    card: "#bd0018",
    buttonBg: "#ffbc0d",
    buttonText: "#27251f",
  },
  copper: {
    name: "Copper",
    sidebar: "#3d2b1f",
    sidebarText: "#d97706",
    sidebarHover: "#4d3a2d",
    sidebarActive: "#5c483b",
    sidebarBorder: "#b45309",
    bg: "#1c140d",
    text: "#f59e0b",
    textMuted: "#78350f",
    accent: "#ea580c",
    border: "#4d3a2d",
    card: "#2d1e16",
    buttonBg: "#ea580c",
    buttonText: "#1c140d",
  },
  red_dragon: {
    name: "Red Dragon",
    sidebar: "#1a0000",
    sidebarText: "#ff4d4d",
    sidebarHover: "#2d0000",
    sidebarActive: "#400000",
    sidebarBorder: "#ff0000",
    bg: "#0d0000",
    text: "#ff4d4d",
    textMuted: "#800000",
    accent: "#ff0000",
    border: "#400000",
    card: "#1a0000",
    buttonBg: "#ff0000",
    buttonText: "#ffffff",
  },
  osaka: {
    name: "Solarized Osaka",
    sidebar: "#002b36",
    sidebarText: "#859900",
    sidebarHover: "#073642",
    sidebarActive: "#586e75",
    sidebarBorder: "#2aa198",
    bg: "#fdf6e3",
    text: "#073642",
    textMuted: "#93a1a1",
    accent: "#cb4b16",
    border: "#eee8d5",
    card: "#eee8d5",
    buttonBg: "#268bd2",
    buttonText: "#fdf6e3",
  },
  void: {
    name: "Ultra Void",
    sidebar: "#050505",
    sidebarText: "#333333",
    sidebarHover: "#0a0a0a",
    sidebarActive: "#0f0f0f",
    sidebarBorder: "#1a1a1a",
    bg: "#000000",
    text: "#444444",
    textMuted: "#222222",
    accent: "#ffffff",
    border: "#111111",
    card: "#030303",
    buttonBg: "#ffffff",
    buttonText: "#000000",
  },
};

interface ThemeContextType {
  theme: ColorScheme;
  themeName: string;
  setTheme: (name: string) => void;
  fontSize: FontSize;
  setFontSize: (size: FontSize) => void;
}

const ThemeContext = createContext<ThemeContextType>({
  theme: presets.default,
  themeName: "default",
  setTheme: () => {},
  fontSize: "default",
  setFontSize: () => {},
});

// eslint-disable-next-line react-refresh/only-export-components
export function useTheme() {
  return useContext(ThemeContext);
}

const THEME_KEY = "dinnerparty-theme";
const FONT_KEY = "dinnerparty-fontsize";
/** Read by public/theme-boot.js so the saved theme paints before the app bundle loads. */
const VARS_KEY = "dinnerparty-theme-vars";

function readLocal(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeLocal(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage can be unavailable (private mode, quota); the account copy is authoritative.
  }
}

const FONT_SIZE_PX: Record<FontSize, string> = {
  smallest: "12px",
  small: "14px",
  default: "16px",
  large: "18px",
  largest: "20px",
};

/**
 * Theme + font size. When signed in, the account's saved preferences are the source of truth
 * (so every device/tab on the same account matches) and changes are persisted to the API.
 * localStorage is only a cache so the last-used theme paints instantly before /api/me loads,
 * and the preference used while signed out.
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const { user, updatePreferences } = useAuth();
  const [localTheme, setLocalTheme] = useState(() => readLocal(THEME_KEY) || "default");
  const [localFont, setLocalFont] = useState<FontSize>(
    () => (readLocal(FONT_KEY) as FontSize) || "default"
  );

  const themeName = user?.preferences.theme ?? localTheme;
  const fontSize = user?.preferences.fontSize ?? localFont;
  const theme = presets[themeName] || presets.default;

  useEffect(() => {
    document.documentElement.style.fontSize = FONT_SIZE_PX[fontSize] ?? FONT_SIZE_PX.default;
    writeLocal(FONT_KEY, fontSize);
  }, [fontSize]);

  useEffect(() => {
    const root = document.documentElement;
    const vars = themeToCssVars(theme);
    for (const [name, value] of Object.entries(vars)) root.style.setProperty(name, value);
    root.style.colorScheme = isDark(theme.bg) ? "dark" : "light";
    root.style.backgroundColor = theme.bg;
    writeLocal(THEME_KEY, themeName);
    writeLocal(VARS_KEY, JSON.stringify(vars));
    // Phones tint the status bar / browser chrome with this; it sits above the page header (bg).
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme.bg);
  }, [themeName, theme]);

  const setTheme = useCallback(
    (name: string) => {
      if (!presets[name]) return;
      setLocalTheme(name);
      if (user) void updatePreferences({ theme: name }).catch(() => undefined);
    },
    [user, updatePreferences]
  );

  const setFontSize = useCallback(
    (size: FontSize) => {
      setLocalFont(size);
      if (user) void updatePreferences({ fontSize: size }).catch(() => undefined);
    },
    [user, updatePreferences]
  );

  return (
    <ThemeContext.Provider value={{ theme, themeName, setTheme, fontSize, setFontSize }}>
      {children}
    </ThemeContext.Provider>
  );
}
