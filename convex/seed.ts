import { internalMutation } from "./_generated/server";

export const ensureSampleData = internalMutation({
  args: {},
  handler: async (ctx) => {
    const existing = await ctx.db.query("targets").take(1);
    if (existing.length > 0) return { seeded: false };

    const now = Date.now();
    const exampleId = await ctx.db.insert("targets", {
      url: "https://example.com",
      label: "IANA Example Domain",
      authorized: true,
      sample: true,
      createdAt: now - 86_400_000,
    });
    const httpbinId = await ctx.db.insert("targets", {
      url: "https://httpbin.org",
      label: "HTTPBin sample target",
      authorized: true,
      sample: true,
      createdAt: now - 43_200_000,
    });

    const scanId = await ctx.db.insert("scans", {
      targetId: exampleId,
      targetUrl: "https://example.com",
      status: "complete",
      stage: "Complete",
      modules: ["passive", "anchor", "daytona"],
      mode: "sample",
      events: [
        {
          at: now - 3_600_000,
          stage: "Queued",
          message: "Sample scan queued for the demo workbench.",
          partner: "convex",
        },
        {
          at: now - 3_500_000,
          stage: "Anchor Browser Recon",
          message: "Sample client-side recon recorded for the demo board.",
          partner: "anchorbrowser",
        },
        {
          at: now - 3_400_000,
          stage: "Daytona Sandbox Audit",
          message: "Sample isolated sandbox audit recorded for the demo board.",
          partner: "daytona",
        },
        {
          at: now - 3_300_000,
          stage: "Findings Triage",
          message: "Sample findings landed on the triage board.",
          partner: "convex",
        },
        {
          at: now - 3_200_000,
          stage: "Complete",
          message: "Sample scan complete.",
        },
      ],
      startedAt: now - 3_600_000,
      completedAt: now - 3_200_000,
    });

    await ctx.db.insert("findings", {
      scanId,
      targetId: exampleId,
      targetUrl: "https://example.com",
      severity: "High",
      category: "Headers",
      title: "Missing Strict-Transport-Security",
      summary: "HTTPS responses do not advertise HSTS, so browsers may still attempt HTTP.",
      evidence: "Sample evidence: Strict-Transport-Security header was absent on the demo target.",
      affected: "https://example.com  Strict-Transport-Security",
      remediation:
        "Strict-Transport-Security: max-age=31536000; includeSubDomains; preload",
      status: "Open",
      source: "sample",
      simulated: true,
      createdAt: now - 3_300_000,
    });

    await ctx.db.insert("findings", {
      scanId,
      targetId: exampleId,
      targetUrl: "https://example.com",
      severity: "Medium",
      category: "CSP",
      title: "No Content-Security-Policy header",
      summary: "The sample target does not send a CSP, leaving XSS impact unconstrained.",
      evidence: "Sample evidence: Content-Security-Policy was not present.",
      affected: "https://example.com  Content-Security-Policy",
      remediation:
        "Content-Security-Policy: default-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
      status: "Open",
      source: "sample",
      simulated: true,
      createdAt: now - 3_290_000,
    });

    await ctx.db.insert("scans", {
      targetId: httpbinId,
      targetUrl: "https://httpbin.org",
      status: "complete",
      stage: "Complete",
      modules: ["passive"],
      mode: "sample",
      events: [
        {
          at: now - 1_800_000,
          stage: "Complete",
          message: "Sample passive run stored for the second demo target.",
        },
      ],
      startedAt: now - 1_860_000,
      completedAt: now - 1_800_000,
    });

    return { seeded: true };
  },
});
