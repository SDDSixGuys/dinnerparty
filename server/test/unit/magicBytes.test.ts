import { describe, expect, it } from "vitest";
import { matchesMagicBytes } from "../../src/services/ImageService";

const bytes = (s: string) => Uint8Array.from(Buffer.from(s, "latin1"));

describe("matchesMagicBytes", () => {
  it("accepts real signatures", () => {
    expect(matchesMagicBytes(bytes("RIFF\x00\x00\x00\x00WEBP"), "image/webp")).toBe(true);
    expect(matchesMagicBytes(bytes("\xff\xd8\xff\xe0"), "image/jpeg")).toBe(true);
  });

  it("rejects mismatched or spoofed content", () => {
    expect(matchesMagicBytes(bytes("<svg onload=alert(1)>"), "image/webp")).toBe(false);
    expect(matchesMagicBytes(bytes("RIFF\x00\x00\x00\x00WAVE"), "image/webp")).toBe(false);
    expect(matchesMagicBytes(bytes("\x89PNG\r\n\x1a\n"), "image/jpeg")).toBe(false);
    expect(matchesMagicBytes(new Uint8Array(), "image/jpeg")).toBe(false);
  });
});
