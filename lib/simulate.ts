import type { FindingDraft } from "./types";

export function simulatedAnchorFindings(url: string): {
  findings: FindingDraft[];
  log: string[];
  sessionId: string;
} {
  const sessionId = `sim-anchor-${Date.now()}`;
  return {
    sessionId,
    log: [
      `SIMULATED Anchor Browser session ${sessionId}`,
      "ANCHOR_API_KEY / ANCHORBROWSER_API_KEY is unset, so DOM inspection is labeled sample telemetry.",
      `Would open ${url} in a cloud browser, collect script sources, CSP, mixed content, and console errors.`,
    ],
    findings: [
      {
        severity: "Medium",
        category: "Client-Side",
        title: "Simulated third-party script inventory",
        summary:
          "Demo recon lists a third-party script that a live Anchor session would confirm.",
        evidence:
          "SIMULATED: script src=https://cdn.example-analytics.test/a.js observed in rendered DOM.",
        affected: `${url}  script[src]`,
        remediation:
          "Inventory third-party scripts, pin versions, and allowlist them in CSP.",
        source: "anchor",
        simulated: true,
      },
      {
        severity: "Low",
        category: "Client-Side",
        title: "Simulated console error during render",
        summary:
          "Demo telemetry includes a console error a live session would capture.",
        evidence: "SIMULATED: console.error Failed to load resource: net::ERR_BLOCKED_BY_CLIENT",
        affected: url,
        remediation: "Fix client-side load errors and re-run Anchor Browser recon.",
        source: "anchor",
        simulated: true,
      },
    ],
  };
}

export function simulatedDaytonaFindings(url: string): {
  findings: FindingDraft[];
  log: string[];
  sandboxId: string;
} {
  const sandboxId = `sim-daytona-${Date.now()}`;
  return {
    sandboxId,
    log: [
      `SIMULATED Daytona sandbox ${sandboxId}`,
      "DAYTONA_API_KEY is unset, so the isolated audit is labeled sample telemetry.",
      `Would boot an ephemeral sandbox, run a read-only header/TLS audit against ${url}, then delete the sandbox.`,
    ],
    findings: [
      {
        severity: "Low",
        category: "TLS",
        title: "Simulated sandbox TLS posture note",
        summary:
          "Demo sandbox output records a TLS inspection that a live Daytona run would execute.",
        evidence: "SIMULATED: openssl s_client reported TLS 1.3 with a public CA chain.",
        affected: `${url}  TLS`,
        remediation: "Keep TLS 1.2+ only and monitor certificate expiry.",
        source: "daytona",
        simulated: true,
      },
    ],
  };
}
