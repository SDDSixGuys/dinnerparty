import { BlockList, isIP } from "node:net";

/*
 * Which IP addresses the importer may connect to. On Lambda, 127.0.0.1:9001 is the Runtime
 * API, localhost:8080 is this app and 169.254.x hosts credential/metadata endpoints, so
 * anything that isn't plainly public internet is refused.
 */

const blockedV4 = new BlockList();
for (const [net, prefix] of [
  ["0.0.0.0", 8], // "this network"
  ["10.0.0.0", 8], // private
  ["100.64.0.0", 10], // carrier-grade NAT
  ["127.0.0.0", 8], // loopback
  ["169.254.0.0", 16], // link-local (EC2/ECS metadata, Lambda creds)
  ["172.16.0.0", 12], // private
  ["192.0.0.0", 24], // IETF protocol assignments
  ["192.0.2.0", 24], // documentation
  ["192.88.99.0", 24], // 6to4 relay anycast
  ["192.168.0.0", 16], // private
  ["198.18.0.0", 15], // benchmarking
  ["198.51.100.0", 24], // documentation
  ["203.0.113.0", 24], // documentation
  ["224.0.0.0", 4], // multicast
  ["240.0.0.0", 4], // reserved + broadcast
] as const) {
  blockedV4.addSubnet(net, prefix, "ipv4");
}

// IPv6 is handled as an allow-list: only global unicast (2000::/3) is reachable, minus
// ranges inside it that tunnel to or embed IPv4 (Teredo, 6to4) or are documentation-only.
// This also excludes ::1, ::, fc00::/7, fe80::/10, ff00::/8 and NAT64 64:ff9b::/96.
const globalV6 = new BlockList();
globalV6.addSubnet("2000::", 3, "ipv6");
const blockedV6 = new BlockList();
for (const [net, prefix] of [
  ["2001::", 23], // IETF protocol assignments incl. Teredo 2001::/32
  ["2001:db8::", 32], // documentation
  ["2002::", 16], // 6to4 (embeds an arbitrary IPv4)
  ["3fff::", 20], // documentation
] as const) {
  blockedV6.addSubnet(net, prefix, "ipv6");
}

/** Expands an IPv6 literal into its eight 16-bit groups (handles "::" and dotted-quad tails). */
function ipv6Groups(address: string): number[] | undefined {
  let addr = address.replace(/^\[|\]$/g, "").replace(/%.*$/, "");
  const dotted = /(\d+\.\d+\.\d+\.\d+)$/.exec(addr);
  if (dotted) {
    const o = dotted[1].split(".").map(Number);
    addr =
      addr.slice(0, dotted.index) +
      `${((o[0] << 8) | o[1]).toString(16)}:${((o[2] << 8) | o[3]).toString(16)}`;
  }
  const [head, tail, ...rest] = addr.split("::");
  if (rest.length) return undefined;
  const parse = (s: string) => (s ? s.split(":").map((h) => parseInt(h, 16)) : []);
  const h = parse(head);
  const t = tail === undefined ? [] : parse(tail);
  const fill = tail === undefined ? 0 : 8 - h.length - t.length;
  const groups = [...h, ...new Array<number>(Math.max(0, fill)).fill(0), ...t];
  return groups.length === 8 && groups.every((g) => g >= 0 && g <= 0xffff) ? groups : undefined;
}

/** True when the importer must not connect to `address`. Unparseable input is blocked. */
export function isBlockedAddress(address: string): boolean {
  const addr = address.replace(/^\[|\]$/g, "");
  const family = isIP(addr);
  if (family === 4) return blockedV4.check(addr, "ipv4");
  if (family !== 6) return true;

  const g = ipv6Groups(addr);
  if (!g) return true;
  // IPv4-mapped (::ffff:a.b.c.d) and IPv4-translated (::ffff:0:a.b.c.d) addresses route to
  // the embedded IPv4 address, so judge them by that.
  const mapped =
    g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff
      ? true
      : g.slice(0, 4).every((x) => x === 0) && g[4] === 0xffff && g[5] === 0;
  if (mapped) {
    const v4 = `${g[6] >> 8}.${g[6] & 0xff}.${g[7] >> 8}.${g[7] & 0xff}`;
    return blockedV4.check(v4, "ipv4");
  }
  const canonical = g.map((x) => x.toString(16)).join(":");
  return !globalV6.check(canonical, "ipv6") || blockedV6.check(canonical, "ipv6");
}
