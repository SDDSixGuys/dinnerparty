import { isIP } from "node:net";

/**
 * Rate-limit key for a client address. IPv6 clients are bucketed by their /64: a single
 * subscriber or VM is routinely assigned a whole /64 (2^64 addresses), so keying on the full
 * address would let one attacker rotate through effectively unlimited fresh buckets.
 */
export function ipKey(ip: string): string {
  if (isIP(ip) !== 6) return ip;
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  if (mapped) return mapped[1];

  const addr = ip.replace(/%.*$/, "");
  const [head, tail] = addr.split("::");
  const h = head ? head.split(":") : [];
  const t = tail ? tail.split(":") : [];
  const groups =
    tail === undefined ? h : [...h, ...new Array<string>(8 - h.length - t.length).fill("0"), ...t];
  return `${groups
    .slice(0, 4)
    .map((g) => parseInt(g, 16).toString(16))
    .join(":")}::/64`;
}
