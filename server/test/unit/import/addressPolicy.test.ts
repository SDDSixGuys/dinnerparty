import { describe, expect, it } from "vitest";
import { isBlockedAddress } from "../../../src/services/import/addressPolicy";
import { SafeFetcher } from "../../../src/services/import/SafeFetcher";

describe("isBlockedAddress", () => {
  it.each([
    "8.8.8.8",
    "1.1.1.1",
    "151.101.1.69",
    "2606:4700:4700::1111",
    "2a00:1450:4009:81f::200e",
    "::ffff:8.8.8.8",
  ])("allows public address %s", (ip) => expect(isBlockedAddress(ip)).toBe(false));

  it.each([
    "127.0.0.1",
    "127.255.255.254",
    "0.0.0.0",
    "10.1.2.3",
    "172.16.0.1",
    "172.31.255.255",
    "192.168.1.1",
    "169.254.169.254",
    "169.254.170.2",
    "100.64.0.1",
    "100.127.255.255",
    "224.0.0.1",
    "239.255.255.250",
    "240.0.0.1",
    "255.255.255.255",
    "192.0.2.1",
    "198.18.0.1",
    "::1",
    "::",
    "fc00::1",
    "fd12:3456::1",
    "fe80::1",
    "fe80::1%eth0",
    "ff02::1",
    "::ffff:127.0.0.1",
    "::ffff:7f00:1",
    "::ffff:169.254.169.254",
    "::ffff:10.0.0.1",
    "::ffff:0:127.0.0.1",
    "::127.0.0.1",
    "64:ff9b::7f00:1",
    "64:ff9b::808:808",
    "2001:db8::1",
    "2001:0:4136:e378::1",
    "2002:7f00:1::1",
    "[::1]",
    "not-an-ip",
    "",
  ])("blocks %s", (ip) => expect(isBlockedAddress(ip)).toBe(true));

  it("does not block 172.32.x (just outside 172.16/12)", () => {
    expect(isBlockedAddress("172.32.0.1")).toBe(false);
  });
});

describe("SafeFetcher.validateUrl", () => {
  it.each([
    "http://127.0.0.1:9001/2018-06-01/runtime/invocation/next",
    "http://localhost:8080/api",
    "http://localhost/",
    "http://foo.localhost/",
    "http://169.254.169.254/latest/meta-data/",
    "http://[::1]/",
    "http://[::ffff:127.0.0.1]/",
    "http://2130706433/",
    "http://0x7f.1/",
    "http://example.com:8080/",
    "https://user:pass@example.com/",
    "ftp://example.com/",
    "file:///etc/passwd",
  ])("rejects %s", (url) => {
    expect(() => SafeFetcher.validateUrl(url)).toThrow(/isn't allowed/);
  });

  it("accepts ordinary http(s) URLs on default ports and strips the fragment", () => {
    expect(SafeFetcher.validateUrl("https://example.com:443/r/1#jump").href).toBe(
      "https://example.com/r/1"
    );
    expect(SafeFetcher.validateUrl("http://example.com/x").href).toBe("http://example.com/x");
  });
});
