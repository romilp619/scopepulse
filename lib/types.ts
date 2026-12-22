export const SEVERITIES = ["Critical", "High", "Medium", "Low", "Info"] as const;
export type Severity = (typeof SEVERITIES)[number];

export const CATEGORIES = [
  "Headers",
  "CORS",
  "CSP",
  "Cookies",
  "Client-Side",
  "Exposed Endpoints",
  "TLS",
] as const;
export type Category = (typeof CATEGORIES)[number];

export const TRIAGE_STATUSES = [
  "Open",
  "Confirmed",
  "Mitigated",
  "False Positive",
] as const;
export type TriageStatus = (typeof TRIAGE_STATUSES)[number];

export const SCAN_MODULES = [
  "passive",
  "anchor",
  "daytona",
] as const;
export type ScanModule = (typeof SCAN_MODULES)[number];

export const SCAN_STAGES = [
  "Queued",
  "Anchor Browser Recon",
  "Daytona Sandbox Audit",
  "Findings Triage",
  "Complete",
] as const;
export type ScanStage = (typeof SCAN_STAGES)[number];

export type ScanStatus = "queued" | "running" | "complete" | "failed";
export type RunMode = "sample" | "passive" | "mixed" | "live";

export type ScanEvent = {
  at: number;
  stage: string;
  message: string;
  partner?: string;
};

export type Target = {
  id: string;
  url: string;
  label: string;
  authorized: boolean;
  sample: boolean;
  createdAt: number;
};

export type Scan = {
  id: string;
  targetId: string;
  targetUrl: string;
  status: ScanStatus;
  stage: ScanStage;
  modules: ScanModule[];
  mode: RunMode;
  events: ScanEvent[];
  startedAt: number;
  completedAt?: number;
  error?: string;
};

export type Finding = {
  id: string;
  scanId: string;
  targetId: string;
  targetUrl: string;
  severity: Severity;
  category: Category;
  title: string;
  summary: string;
  evidence: string;
  affected: string;
  remediation: string;
  status: TriageStatus;
  source: "passive" | "anchor" | "daytona" | "sample";
  simulated: boolean;
  createdAt: number;
};

export type PartnerId = "convex" | "daytona" | "anchorbrowser" | "sentry";

export type PartnerStatus = {
  id: PartnerId;
  name: string;
  state: "live" | "ready" | "simulated" | "idle" | "error";
  detail: string;
};

export type WorkbenchState = {
  mode: RunMode;
  convexLive: boolean;
  partners: PartnerStatus[];
  targets: Target[];
  scans: Scan[];
  findings: Finding[];
};

export type FindingDraft = Omit<Finding, "id" | "scanId" | "targetId" | "targetUrl" | "status" | "createdAt">;
