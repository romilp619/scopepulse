import { anchorConfigured } from "./anchor";
import { daytonaConfigured } from "./daytona";
import { convexUrl, sentryDsn } from "./env";
import type { PartnerStatus, RunMode } from "./types";

export function currentRunMode(): RunMode {
  const daytona = daytonaConfigured();
  const anchor = anchorConfigured();
  if (daytona && anchor) return "live";
  if (daytona || anchor) return "mixed";
  return "passive";
}

export function partnerStatuses(): PartnerStatus[] {
  const convexLive = convexUrl() !== "";
  const daytonaLive = daytonaConfigured();
  const anchorLive = anchorConfigured();
  const sentryLive = sentryDsn() !== "";
  return [
    {
      id: "convex",
      name: "Convex",
      state: convexLive ? "live" : "ready",
      detail: convexLive
        ? "Reactive queries and mutations are connected."
        : "Fallback store is active until CONVEX_URL is set. convex/ schema and functions are checked in.",
    },
    {
      id: "daytona",
      name: "Daytona",
      state: daytonaLive ? "live" : "simulated",
      detail: daytonaLive
        ? "Isolated sandbox audits run with DAYTONA_API_KEY."
        : "DAYTONA_API_KEY unset. Sandbox telemetry is simulated and labeled.",
    },
    {
      id: "anchorbrowser",
      name: "Anchor Browser",
      state: anchorLive ? "live" : "simulated",
      detail: anchorLive
        ? "Cloud browser sessions inspect rendered DOM and scripts."
        : "Anchor API key unset. Client-side recon telemetry is simulated and labeled.",
    },
    {
      id: "sentry",
      name: "Sentry",
      state: sentryLive ? "live" : "idle",
      detail: sentryLive
        ? "Error and performance monitoring is initialized."
        : "SENTRY_DSN unset. SDK stays loaded and no-ops until a DSN is provided.",
    },
  ];
}
