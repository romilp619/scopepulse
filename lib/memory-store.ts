import { newId } from "./ids";
import { SAMPLE_FINDINGS, SAMPLE_SCANS, SAMPLE_TARGETS } from "./seed-data";
import type {
  Finding,
  FindingDraft,
  RunMode,
  Scan,
  ScanEvent,
  ScanModule,
  ScanStage,
  ScanStatus,
  Target,
  TriageStatus,
} from "./types";

type MemoryState = {
  targets: Target[];
  scans: Scan[];
  findings: Finding[];
};

const cache = globalThis as unknown as { scopepulseMemory?: MemoryState };

function cloneTarget(target: Target): Target {
  return { ...target };
}

function cloneScan(scan: Scan): Scan {
  return {
    ...scan,
    modules: [...scan.modules],
    events: scan.events.map((event) => ({ ...event })),
  };
}

function cloneFinding(finding: Finding): Finding {
  return { ...finding };
}

function state(): MemoryState {
  cache.scopepulseMemory ??= {
    targets: SAMPLE_TARGETS.map(cloneTarget),
    scans: SAMPLE_SCANS.map(cloneScan),
    findings: SAMPLE_FINDINGS.map(cloneFinding),
  };
  return cache.scopepulseMemory;
}

export function memoryListTargets(): Target[] {
  return [...state().targets].sort((a, b) => b.createdAt - a.createdAt);
}

export function memoryAddTarget(url: string, label: string): Target {
  const existing = state().targets.find((target) => target.url === url);
  if (existing) return cloneTarget(existing);
  const target: Target = {
    id: newId("tgt"),
    url,
    label,
    authorized: true,
    sample: false,
    createdAt: Date.now(),
  };
  state().targets.push(target);
  return cloneTarget(target);
}

export function memoryListScans(): Scan[] {
  return [...state().scans]
    .sort((a, b) => b.startedAt - a.startedAt)
    .map(cloneScan);
}

export function memoryGetScan(scanId: string): Scan | null {
  const scan = state().scans.find((item) => item.id === scanId);
  return scan ? cloneScan(scan) : null;
}

export function memoryCreateScan(input: {
  targetId: string;
  modules: ScanModule[];
  mode: RunMode;
}): Scan {
  const target = state().targets.find((item) => item.id === input.targetId);
  if (!target) throw new Error("Target not found.");
  const scan: Scan = {
    id: newId("scan"),
    targetId: target.id,
    targetUrl: target.url,
    status: "queued",
    stage: "Queued",
    modules: [...input.modules],
    mode: input.mode,
    events: [
      {
        at: Date.now(),
        stage: "Queued",
        message: "Scan queued for authorized target.",
        partner: "convex",
      },
    ],
    startedAt: Date.now(),
  };
  state().scans.unshift(scan);
  return cloneScan(scan);
}

export function memoryAppendScanEvent(
  scanId: string,
  update: {
    stage: ScanStage;
    status: ScanStatus;
    message: string;
    partner?: string;
    error?: string;
  },
): void {
  const scan = state().scans.find((item) => item.id === scanId);
  if (!scan) throw new Error("Scan not found.");
  const event: ScanEvent = {
    at: Date.now(),
    stage: update.stage,
    message: update.message,
    partner: update.partner,
  };
  scan.events = [...scan.events, event];
  scan.stage = update.stage;
  scan.status = update.status;
  if (update.error) scan.error = update.error;
  if (update.status === "complete" || update.status === "failed") {
    scan.completedAt = Date.now();
  }
}

export function memoryListFindings(scanId?: string): Finding[] {
  return state()
    .findings.filter((finding) => (scanId ? finding.scanId === scanId : true))
    .sort((a, b) => b.createdAt - a.createdAt)
    .map(cloneFinding);
}

export function memoryInsertFindings(scanId: string, drafts: FindingDraft[]): void {
  const scan = memoryGetScan(scanId);
  if (!scan) throw new Error("Scan not found.");
  for (const draft of drafts) {
    state().findings.push({
      id: newId("fnd"),
      scanId: scan.id,
      targetId: scan.targetId,
      targetUrl: scan.targetUrl,
      severity: draft.severity,
      category: draft.category,
      title: draft.title,
      summary: draft.summary,
      evidence: draft.evidence,
      affected: draft.affected,
      remediation: draft.remediation,
      status: "Open",
      source: draft.source,
      simulated: draft.simulated,
      createdAt: Date.now(),
    });
  }
}

export function memoryUpdateFindingStatus(
  findingId: string,
  status: TriageStatus,
): void {
  const finding = state().findings.find((item) => item.id === findingId);
  if (finding) finding.status = status;
}
