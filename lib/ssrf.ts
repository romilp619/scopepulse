import { lookup } from "node:dns/promises";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { isIP } from "node:net";
import { checkServerIdentity } from "node:tls";

const BLOCKED_HOSTS = new Set([
  "localhost",
  "metadata.google.internal",
  "metadata.google.com",
  "kubernetes",
  "kubernetes.default",
  "kubernetes.default.svc",
]);

export type ResolvedPublicTarget = {
  url: URL;
  addresses: string[];
};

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

function normalizeAddress(address: string): string {
  return address.toLowerCase().replace(/^::ffff:/, "");
}

export async function resolvePublicTarget(
  raw: string,
): Promise<ResolvedPublicTarget> {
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
  if (isIP(hostname)) {
    if (isPrivateAddress(hostname)) {
      throw new TargetUrlError("Private IP addresses are blocked.");
    }
    return { url, addresses: [hostname] };
  }
  const records = await lookup(hostname, { all: true, verbatim: true });
  if (records.length === 0) {
    throw new TargetUrlError("The target hostname did not resolve.");
  }
  const addresses: string[] = [];
  for (const record of records) {
    if (isPrivateAddress(record.address)) {
      throw new TargetUrlError("The target resolved to a private address.");
    }
    if (!addresses.includes(record.address)) addresses.push(record.address);
  }
  return { url, addresses };
}

export async function assertPublicHttpUrl(raw: string): Promise<URL> {
  const resolved = await resolvePublicTarget(raw);
  return resolved.url;
}

function headerValue(
  value: string | string[] | undefined,
): string[] {
  if (value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

async function requestPinned(
  url: URL,
  address: string,
  init: RequestInit & { timeoutMs?: number } = {},
): Promise<Response> {
  const isHttps = url.protocol === "https:";
  const port = url.port ? Number(url.port) : isHttps ? 443 : 80;
  const timeoutMs = init.timeoutMs ?? 8000;
  const hostname = url.hostname.replace(/\.$/, "");
  const headers: Record<string, string> = {
    host: url.host,
    "user-agent": "ScopePulse/1.0 (authorized defensive header check)",
    accept: "*/*",
  };
  if (init.headers) {
    const extra = new Headers(init.headers);
    extra.forEach((value, key) => {
      headers[key] = value;
    });
    headers.host = url.host;
  }

  return await new Promise((resolve, reject) => {
    let settled = false;
    const requestFn = isHttps ? httpsRequest : httpRequest;
    const req = requestFn(
      {
        host: address,
        port,
        path: `${url.pathname}${url.search}`,
        method: init.method ?? "GET",
        headers,
        timeout: timeoutMs,
        ...(isHttps
          ? {
              servername: isIP(hostname) ? undefined : hostname,
              checkServerIdentity: (_host, cert) =>
                checkServerIdentity(hostname, cert),
            }
          : {}),
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk) => {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        });
        res.on("end", () => {
          if (settled) return;
          settled = true;
          const responseHeaders = new Headers();
          for (const [key, value] of Object.entries(res.headers)) {
            for (const item of headerValue(value)) {
              responseHeaders.append(key, item);
            }
          }
          resolve(
            new Response(Buffer.concat(chunks), {
              status: res.statusCode ?? 0,
              statusText: res.statusMessage,
              headers: responseHeaders,
            }),
          );
        });
      },
    );

    const fail = (error: Error) => {
      if (settled) return;
      settled = true;
      req.destroy();
      reject(error);
    };

    req.on("socket", (socket) => {
      const verifyRemote = () => {
        const remote = socket.remoteAddress
          ? normalizeAddress(socket.remoteAddress)
          : "";
        const expected = normalizeAddress(address);
        if (!remote || remote !== expected || isPrivateAddress(remote)) {
          fail(new TargetUrlError("The target connection left the validated address."));
        }
      };
      if (socket.connecting) socket.once("connect", verifyRemote);
      else verifyRemote();
    });
    req.on("timeout", () => {
      fail(new TargetUrlError("The target request timed out."));
    });
    req.on("error", (error) => {
      fail(error);
    });
    if (init.signal) {
      if (init.signal.aborted) {
        fail(new TargetUrlError("The target request was aborted."));
        return;
      }
      init.signal.addEventListener(
        "abort",
        () => fail(new TargetUrlError("The target request was aborted.")),
        { once: true },
      );
    }
    req.end();
  });
}

export async function connectPinnedTls(
  hostname: string,
  address: string,
  port = 443,
): Promise<import("node:tls").TLSSocket> {
  const tls = await import("node:tls");
  if (isPrivateAddress(address)) {
    throw new TargetUrlError("Private IP addresses are blocked.");
  }
  return await new Promise((resolve, reject) => {
    const socket = tls.connect(
      {
        host: address,
        port,
        servername: isIP(hostname) ? undefined : hostname,
        timeout: 6000,
        checkServerIdentity: (_host, cert) => checkServerIdentity(hostname, cert),
      },
      () => {
        const remote = socket.remoteAddress
          ? normalizeAddress(socket.remoteAddress)
          : "";
        if (!remote || remote !== normalizeAddress(address) || isPrivateAddress(remote)) {
          socket.destroy();
          reject(new TargetUrlError("The TLS connection left the validated address."));
          return;
        }
        resolve(socket);
      },
    );
    socket.on("error", reject);
    socket.on("timeout", () => {
      socket.destroy();
      reject(new TargetUrlError("The TLS connection timed out."));
    });
  });
}

export async function fetchPublic(
  rawUrl: string,
  init: RequestInit & { maxRedirects?: number } = {},
): Promise<{ response: Response; finalUrl: string }> {
  const maxRedirects = init.maxRedirects ?? 3;
  let current = await resolvePublicTarget(rawUrl);
  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    if (current.addresses.length === 0) {
      throw new TargetUrlError("The target hostname did not resolve.");
    }
    let response: Response | undefined;
    let lastError: unknown;
    for (const address of current.addresses) {
      try {
        response = await requestPinned(current.url, address, init);
        break;
      } catch (error) {
        lastError = error;
      }
    }
    if (!response) {
      throw lastError instanceof Error
        ? lastError
        : new TargetUrlError("The target request failed.");
    }
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) return { response, finalUrl: current.url.toString() };
      current = await resolvePublicTarget(
        new URL(location, current.url).toString(),
      );
      continue;
    }
    return { response, finalUrl: current.url.toString() };
  }
  throw new TargetUrlError("Too many redirects.");
}
