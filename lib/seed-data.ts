import type { Finding, Scan, Target } from "./types";

const now = Date.now();

export const SAMPLE_TARGETS: Target[] = [
  {
    id: "tgt_sample_example",
    url: "https://example.com",
    label: "IANA Example Domain",
    authorized: true,
    sample: true,
    createdAt: now - 86_400_000,
  },
  {
    id: "tgt_sample_httpbin",
    url: "https://httpbin.org",
    label: "HTTPBin sample target",
    authorized: true,
    sample: true,
    createdAt: now - 43_200_000,
  },
];

export const SAMPLE_SCANS: Scan[] = [
  {
    id: "scan_sample_example",
    targetId: "tgt_sample_example",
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
  },
  {
    id: "scan_sample_httpbin",
    targetId: "tgt_sample_httpbin",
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
  },
];

export const SAMPLE_FINDINGS: Finding[] = [
  {
    id: "fnd_sample_hsts",
    scanId: "scan_sample_example",
    targetId: "tgt_sample_example",
    targetUrl: "https://example.com",
    severity: "High",
    category: "Headers",
    title: "Missing Strict-Transport-Security",
    summary:
      "HTTPS responses do not advertise HSTS, so browsers may still attempt HTTP.",
    evidence:
      "Sample evidence: Strict-Transport-Security header was absent on the demo target.",
    affected: "https://example.com  Strict-Transport-Security",
    remediation:
      "Strict-Transport-Security: max-age=31536000; includeSubDomains; preload",
    status: "Open",
    source: "sample",
    simulated: true,
    createdAt: now - 3_300_000,
  },
  {
    id: "fnd_sample_csp",
    scanId: "scan_sample_example",
    targetId: "tgt_sample_example",
    targetUrl: "https://example.com",
    severity: "Medium",
    category: "CSP",
    title: "No Content-Security-Policy header",
    summary:
      "The sample target does not send a CSP, leaving XSS impact unconstrained.",
    evidence: "Sample evidence: Content-Security-Policy was not present.",
    affected: "https://example.com  Content-Security-Policy",
    remediation:
      "Content-Security-Policy: default-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
    status: "Open",
    source: "sample",
    simulated: true,
    createdAt: now - 3_290_000,
  },
  {
    id: "fnd_sample_xfo",
    scanId: "scan_sample_example",
    targetId: "tgt_sample_example",
    targetUrl: "https://example.com",
    severity: "Medium",
    category: "Headers",
    title: "Clickjacking defenses missing",
    summary:
      "Neither X-Frame-Options nor CSP frame-ancestors is set on the sample target.",
    evidence: "Sample evidence: X-Frame-Options and frame-ancestors were absent.",
    affected: "https://example.com  X-Frame-Options",
    remediation: "X-Frame-Options: DENY\nContent-Security-Policy: frame-ancestors 'none'",
    status: "Confirmed",
    source: "sample",
    simulated: true,
    createdAt: now - 3_280_000,
  },
  {
    id: "fnd_sample_cookie",
    scanId: "scan_sample_httpbin",
    targetId: "tgt_sample_httpbin",
    targetUrl: "https://httpbin.org",
    severity: "Low",
    category: "Cookies",
    title: "Session cookie missing Secure flag",
    summary: "A sample cookie was issued without the Secure attribute.",
    evidence: "Sample evidence: Set-Cookie: sessionid=demo; Path=/",
    affected: "https://httpbin.org  Set-Cookie",
    remediation: "Set-Cookie: sessionid=...; Secure; HttpOnly; SameSite=Lax",
    status: "Open",
    source: "sample",
    simulated: true,
    createdAt: now - 1_800_000,
  },
  {
    id: "fnd_sample_securitytxt",
    scanId: "scan_sample_example",
    targetId: "tgt_sample_example",
    targetUrl: "https://example.com",
    severity: "Info",
    category: "Exposed Endpoints",
    title: "security.txt not published",
    summary:
      "No /.well-known/security.txt was found, so researchers lack a disclosure contact.",
    evidence: "Sample evidence: GET /.well-known/security.txt returned 404.",
    affected: "https://example.com/.well-known/security.txt",
    remediation:
      "Publish /.well-known/security.txt with Contact, Expires, and Policy fields.",
    status: "Open",
    source: "sample",
    simulated: true,
    createdAt: now - 3_270_000,
  },
];
