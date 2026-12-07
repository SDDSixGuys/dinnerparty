import { describe, expect, it } from "vitest";
import { isDark } from "./color";
import { themeToCssVars } from "./themeVars";

const base = {
  sidebar: "#111111",
  sidebarText: "#ffffff",
  sidebarHover: "#222222",
  sidebarActive: "#333333",
  sidebarBorder: "#444444",
  bg: "#000000",
  text: "#ffffff",
  textMuted: "#999999",
  accent: "#ff0000",
  border: "#555555",
  card: "#101010",
  buttonBg: "#ffffff",
  buttonText: "#000000",
};

describe("isDark", () => {
  it("classifies light and dark colours", () => {
    expect(isDark("#000000")).toBe(true);
    expect(isDark("#fff")).toBe(false);
    expect(isDark("#1b2638")).toBe(true);
    expect(isDark("not-a-colour")).toBe(false);
  });
});

describe("themeToCssVars", () => {
  it("maps every token to a CSS variable", () => {
    const vars = themeToCssVars(base);
    expect(vars["--c-bg"]).toBe("#000000");
    expect(vars["--c-button-text"]).toBe("#000000");
    expect(Object.keys(vars)).toHaveLength(14);
  });

  it("derives a readable danger colour unless the preset sets one", () => {
    expect(themeToCssVars(base)["--c-danger"]).toBe("#ff6b6b");
    expect(themeToCssVars({ ...base, bg: "#ffffff" })["--c-danger"]).toBe("#c92a2a");
    expect(themeToCssVars({ ...base, danger: "#abcdef" })["--c-danger"]).toBe("#abcdef");
  });
});
