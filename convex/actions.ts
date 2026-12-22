"use node";

import { v } from "convex/values";
import { action } from "./_generated/server";

function isBlockedHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "metadata.google.internal"
  );
}

export const probeTarget = action({
  args: { url: v.string() },
  handler: async (_ctx, args) => {
    let parsed: URL;
    try {
      parsed = new URL(args.url);
    } catch {
      throw new Error("Invalid URL.");
    }
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      throw new Error("Only http and https targets are allowed.");
    }
    if (parsed.username || parsed.password) {
      throw new Error("Credentials in URLs are not allowed.");
    }
    if (isBlockedHost(parsed.hostname)) {
      throw new Error("Private or local hosts are blocked.");
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(parsed.toString(), {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: { "user-agent": "ScopePulse-ConvexProbe/1.0" },
      });
      const headers: Record<string, string> = {};
      response.headers.forEach((value, key) => {
        headers[key] = value;
      });
      return {
        status: response.status,
        headers,
        checkedAt: Date.now(),
      };
    } finally {
      clearTimeout(timer);
    }
  },
});

export const partnerStatus = action({
  args: {},
  handler: async () => {
    return {
      convex: "reactive backend ready",
      checkedAt: Date.now(),
    };
  },
});
