import { describe, expect, it } from "vitest";
import { formatQuantity, parseQuantity, scaleQuantity } from "./quantity";

describe("formatQuantity", () => {
  it("renders whole numbers and common fractions", () => {
    expect(formatQuantity(2)).toBe("2");
    expect(formatQuantity(0.5)).toBe("½");
    expect(formatQuantity(1.5)).toBe("1½");
    expect(formatQuantity(1 / 3)).toBe("⅓");
    expect(formatQuantity(2.75)).toBe("2¾");
  });

  it("snaps values that are very close to a whole number", () => {
    expect(formatQuantity(2.98)).toBe("3");
    expect(formatQuantity(3.01)).toBe("3");
  });

  it("falls back to two decimals for odd amounts and rounds large ones", () => {
    expect(formatQuantity(1.17)).toBe("1.17");
    expect(formatQuantity(333.33)).toBe("333");
  });

  it("returns an empty string for missing or non-positive amounts", () => {
    expect(formatQuantity(undefined)).toBe("");
    expect(formatQuantity(0)).toBe("");
    expect(formatQuantity(Number.NaN)).toBe("");
  });
});

describe("scaleQuantity", () => {
  it("multiplies by the servings factor", () => {
    expect(scaleQuantity(2, 1.5)).toBe(3);
    expect(scaleQuantity(1, 0.5)).toBe(0.5);
  });

  it("leaves missing quantities and bad factors alone", () => {
    expect(scaleQuantity(undefined, 2)).toBeUndefined();
    expect(scaleQuantity(4, 0)).toBe(4);
    expect(scaleQuantity(4, Number.POSITIVE_INFINITY)).toBe(4);
  });

  it("round-trips through formatting for a doubled recipe", () => {
    expect(formatQuantity(scaleQuantity(0.75, 2))).toBe("1½");
  });
});

describe("parseQuantity", () => {
  it("parses decimals, fractions, mixed numbers and glyphs", () => {
    expect(parseQuantity("2")).toBe(2);
    expect(parseQuantity("0.5")).toBe(0.5);
    expect(parseQuantity("1,5")).toBe(1.5);
    expect(parseQuantity("1/2")).toBe(0.5);
    expect(parseQuantity("1 1/2")).toBe(1.5);
    expect(parseQuantity("½")).toBe(0.5);
    expect(parseQuantity("2¼")).toBe(2.25);
  });

  it("returns undefined for blank and NaN for nonsense", () => {
    expect(parseQuantity("  ")).toBeUndefined();
    expect(parseQuantity("a pinch")).toBeNaN();
    expect(parseQuantity("1/0")).toBeNaN();
  });
});
