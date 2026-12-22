import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

const BLOCKED_HOSTS = new Set([
  "localhost",
  "metadata.google.internal",
  "metadata.google.com",
  "kubernetes",
  "kubernetes.default",
  "kubernetes.default.svc",
]);

function ipv4ToInt(ip: string): number {
  return ip.split(".").reduce((acc, octet) => (acc << 8) + Number(octet), 0) >>> 0;
}

function inCidr(ip: string, cidr: string): boolean {
  const [range, bitsRaw] = cidr.split("/");
  const bits = Number(bitsRaw);
  const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
  return (ipv4ToInt(ip) & mask) === (ipv4ToInt(range) & mask);
}

function isPrivateIpv4(ip: string): boolean {
  return (
    inCidr(ip, "0.0.0.0/8") ||
    inCidr(ip, "10.0.0.0/8") ||
    inCidr(ip, "100.64.0.0/10") ||
    inCidr(ip, "127.0.0.0/8") ||
    inCidr(ip, "169.254.0.0/16") ||
    inCidr(ip, "172.16.0.0/12") ||
    inCidr(ip, "192.0.0.0/24") ||
    inCidr(ip, "192.168.0.0/16") ||
    inCidr(ip, "198.18.0.0/15") ||
    inCidr(ip, "224.0.0.0/4") ||
    inCidr(ip, "240.0.0.0/4")
  );
}

function isPrivateIpv6(ip: string): boolean {
  const normalized = ip.toLowerCase();
  if (normalized === "::1" || normalized === "::") return true;
  if (normalized.startsWith("fc") || normalized.startsWith("fd")) return true;
  if (normalized.startsWith("fe80:")) return true;
  if (normalized.startsWith("ff")) return true;
  const mapped = normalized.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return isPrivateIpv4(mapped[1]);
  return false;
}

export function isPrivateAddress(address: string): boolean {
  const version = isIP(address);
  if (version === 4) return isPrivateIpv4(address);
  if (version === 6) return isPrivateIpv6(address);
  return true;
}

export class TargetUrlError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TargetUrlError";
  }
}

export async function assertPublicHttpUrl(raw: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new TargetUrlError("Enter a valid http or https URL.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new TargetUrlError("Only http and https targets are allowed.");
  }
  if (url.username || url.password) {
    throw new TargetUrlError("URLs with embedded credentials are not allowed.");
  }
  if (url.port && url.port !== "80" && url.port !== "443") {
    throw new TargetUrlError("Only ports 80 and 443 are allowed.");
  }
  const hostname = url.hostname.replace(/\.$/, "").toLowerCase();
  if (
    BLOCKED_HOSTS.has(hostname) ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    hostname.endsWith(".lan")
  ) {
    throw new TargetUrlError("Local and internal hosts are blocked.");
  }
  if (isIP(hostname) && isPrivateAddress(hostname)) {
    throw new TargetUrlError("Private IP addresses are blocked.");
  }
  const records = await lookup(hostname, { all: true, verbatim: true });
  if (records.length === 0) {
    throw new TargetUrlError("The target hostname did not resolve.");
  }
  for (const record of records) {
    if (isPrivateAddress(record.address)) {
      throw new TargetUrlError("The target resolved to a private address.");
    }
  }
  return url;
}

export async function fetchPublic(
  rawUrl: string,
  init: RequestInit & { maxRedirects?: number } = {},
): Promise<{ response: Response; finalUrl: string }> {
  const maxRedirects = init.maxRedirects ?? 3;
  let current = await assertPublicHttpUrl(rawUrl);
  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(current.toString(), {
        method: init.method ?? "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "user-agent": "ScopePulse/1.0 (authorized defensive header check)",
          accept: "*/*",
          ...(init.headers ?? {}),
        },
      });
      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        if (!location) return { response, finalUrl: current.toString() };
        current = await assertPublicHttpUrl(new URL(location, current).toString());
        continue;
      }
      return { response, finalUrl: current.toString() };
    } finally {
      clearTimeout(timer);
    }
  }
  throw new TargetUrlError("Too many redirects.");
}
