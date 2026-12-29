import { BlockList, isIP } from "node:net";

// https://www.cloudflare.com/ips/
const CLOUDFLARE = new BlockList();
for (const range of [
  "173.245.48.0/20",
  "103.21.244.0/22",
  "103.22.200.0/22",
  "103.31.4.0/22",
  "141.101.64.0/18",
  "108.162.192.0/18",
  "190.93.240.0/20",
  "188.114.96.0/20",
  "197.234.240.0/22",
  "198.41.128.0/17",
  "162.158.0.0/15",
  "104.16.0.0/13",
  "104.24.0.0/14",
  "172.64.0.0/13",
  "131.0.72.0/22",
  "2400:cb00::/32",
  "2606:4700::/32",
  "2803:f800::/32",
  "2405:b500::/32",
  "2405:8100::/32",
  "2a06:98c0::/29",
  "2c0f:f248::/32",
]) {
  const [address, bits] = range.split("/");
  CLOUDFLARE.addSubnet(
    address,
    Number(bits),
    address.includes(":") ? "ipv6" : "ipv4",
  );
}

/**
 * The visitor's address. amidaddy.in sits behind Cloudflare, so the address
 * Vercel sees is usually a Cloudflare server shared by many visitors; Cloudflare
 * names the real one in cf-connecting-ip. Anyone can type that header when
 * calling Vercel directly, so it counts only when Cloudflare is the caller.
 */
export function clientIp(headers: { get(name: string): string | null }) {
  const caller = headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  const version = isIP(caller);
  if (!version) return null;
  const visitor = headers.get("cf-connecting-ip")?.trim() ?? "";
  return isIP(visitor) &&
    CLOUDFLARE.check(caller, version === 6 ? "ipv6" : "ipv4")
    ? visitor
    : caller;
}

/** One IPv6 connection owns a whole /64, so counting single addresses would
 *  hand an attacker unlimited fresh ones. */
export function ipNetwork(ip: string) {
  if (isIP(ip) !== 6 || ip.includes(".")) return ip;
  const [head, tail] = ip.toLowerCase().split("::");
  const start = head ? head.split(":") : [];
  const end = tail ? tail.split(":") : [];
  const groups =
    tail === undefined
      ? start
      : [...start, ...Array(8 - start.length - end.length).fill("0"), ...end];
  return `${groups
    .slice(0, 4)
    .map((group) => parseInt(group, 16).toString(16))
    .join(":")}::/64`;
}
