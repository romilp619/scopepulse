import { chromium } from "playwright-core";
import { anchorApiKey } from "./env";
import { assertPublicHttpUrl } from "./ssrf";
import type { FindingDraft } from "./types";

const ANCHOR_API = "https://api.anchorbrowser.io/v1";

type SessionResponse = {
  data?: {
    id?: string;
    cdp_url?: string;
    live_view_url?: string;
  };
};

export function anchorConfigured(): boolean {
  return anchorApiKey() !== "";
}

async function createSession(): Promise<{
  id: string;
  cdpUrl: string;
  liveViewUrl?: string;
}> {
  const response = await fetch(`${ANCHOR_API}/sessions`, {
    method: "POST",
    headers: {
      "anchor-api-key": anchorApiKey(),
      "content-type": "application/json",
    },
    body: JSON.stringify({}),
  });
  if (!response.ok) {
    throw new Error(`Anchor Browser session create failed (${response.status}).`);
  }
  const body = (await response.json()) as SessionResponse;
  const id = body.data?.id;
  const cdpUrl = body.data?.cdp_url;
  if (!id || !cdpUrl) {
    throw new Error("Anchor Browser session response was missing id or cdp_url.");
  }
  return { id, cdpUrl, liveViewUrl: body.data?.live_view_url };
}

async function deleteSession(id: string): Promise<void> {
  await fetch(`${ANCHOR_API}/sessions/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: { "anchor-api-key": anchorApiKey() },
  });
}

export async function runAnchorRecon(rawUrl: string): Promise<{
  findings: FindingDraft[];
  log: string[];
  sessionId: string;
  liveViewUrl?: string;
}> {
  const url = await assertPublicHttpUrl(rawUrl);
  if (!anchorConfigured()) {
    throw new Error("Anchor Browser API key is not configured.");
  }
  const session = await createSession();
  const log = [`Anchor Browser session ${session.id} created`];
  const findings: FindingDraft[] = [];
  let browser: Awaited<ReturnType<typeof chromium.connectOverCDP>> | undefined;
  try {
    browser = await chromium.connectOverCDP(session.cdpUrl);
    const context = browser.contexts()[0] ?? (await browser.newContext());
    const page = context.pages()[0] ?? (await context.newPage());
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (error) => {
      consoleErrors.push(error.message);
    });
    const response = await page.goto(url.toString(), {
      waitUntil: "domcontentloaded",
      timeout: 20000,
    });
    log.push(`Anchor navigated to ${page.url()} (${response?.status() ?? "n/a"})`);
    const csp =
      response?.headers()["content-security-policy"] ??
      (await page.locator("meta[http-equiv='Content-Security-Policy']").getAttribute("content").catch(() => null));
    const scripts = await page.$$eval("script[src]", (nodes) =>
      nodes.map((node) => (node as HTMLScriptElement).src).slice(0, 25),
    );
    const mixed = await page.$$eval(
      "img[src^='http:'], script[src^='http:'], link[href^='http:']",
      (nodes) =>
        nodes
          .map((node) => (node as HTMLElement).outerHTML.slice(0, 180))
          .slice(0, 10),
    );
    log.push(`Anchor collected ${scripts.length} script sources`);
    if (!csp) {
      findings.push({
        severity: "Medium",
        category: "CSP",
        title: "Rendered page has no CSP",
        summary: "Anchor Browser did not observe a CSP header or meta tag.",
        evidence: "No Content-Security-Policy on the rendered document.",
        affected: page.url(),
        remediation:
          "Content-Security-Policy: default-src 'self'; object-src 'none'; base-uri 'self'",
        source: "anchor",
        simulated: false,
      });
    }
    const thirdParty = scripts.filter((src) => {
      try {
        return new URL(src).hostname !== url.hostname;
      } catch {
        return false;
      }
    });
    if (thirdParty.length > 0) {
      findings.push({
        severity: "Low",
        category: "Client-Side",
        title: "Third-party scripts in rendered DOM",
        summary: "The cloud browser observed scripts loaded from other hosts.",
        evidence: thirdParty.join("\n"),
        affected: `${page.url()}  script[src]`,
        remediation: "Allowlist required third-party hosts in CSP and pin versions.",
        source: "anchor",
        simulated: false,
      });
    }
    if (url.protocol === "https:" && mixed.length > 0) {
      findings.push({
        severity: "High",
        category: "Client-Side",
        title: "Mixed content on HTTPS page",
        summary: "The rendered DOM referenced HTTP assets.",
        evidence: mixed.join("\n"),
        affected: page.url(),
        remediation: "Serve every script, image, and stylesheet over HTTPS.",
        source: "anchor",
        simulated: false,
      });
    }
    if (consoleErrors.length > 0) {
      findings.push({
        severity: "Info",
        category: "Client-Side",
        title: "Browser console errors during recon",
        summary: "Anchor Browser captured console or page errors.",
        evidence: consoleErrors.slice(0, 8).join("\n"),
        affected: page.url(),
        remediation: "Fix client-side errors and re-run recon.",
        source: "anchor",
        simulated: false,
      });
    }
    if (findings.length === 0) {
      findings.push({
        severity: "Info",
        category: "Client-Side",
        title: "Anchor Browser recon completed",
        summary: "Cloud browser inspection finished without high-signal client issues.",
        evidence: `scripts=${scripts.length}; consoleErrors=${consoleErrors.length}`,
        affected: page.url(),
        remediation: "Re-run recon after frontend deploys.",
        source: "anchor",
        simulated: false,
      });
    }
    return {
      findings,
      log,
      sessionId: session.id,
      liveViewUrl: session.liveViewUrl,
    };
  } finally {
    await browser?.close().catch(() => undefined);
    await deleteSession(session.id).catch(() => undefined);
    log.push(`Anchor Browser session ${session.id} deleted`);
  }
}
