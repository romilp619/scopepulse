import { ConvexHttpClient } from "convex/browser";
import { internal } from "@/convex/_generated/api";
import { sql } from "./db";
import { convexAdminKey, convexUrl } from "./env";
import { newId } from "./ids";
import {
  memoryAddTarget,
  memoryAppendScanEvent,
  memoryCreateScan,
  memoryGetScan,
  memoryInsertFindings,
  memoryListFindings,
  memoryListScans,
  memoryListTargets,
  memoryUpdateFindingStatus,
} from "./memory-store";
import { SAMPLE_FINDINGS, SAMPLE_SCANS, SAMPLE_TARGETS } from "./seed-data";
import type {
  Finding,
  FindingDraft,
  Scan,
  ScanEvent,
  ScanModule,
  ScanStage,
  ScanStatus,
  Target,
  TriageStatus,
  RunMode,
} from "./types";

type TargetRow = {
  id: string;
  url: string;
  label: string;
  authorized: boolean;
  sample: boolean;
  created_at: string | number;
};

type ScanRow = {
  id: string;
  target_id: string;
  target_url: string;
  status: ScanStatus;
  stage: ScanStage;
  modules: ScanModule[] | string;
  mode: RunMode;
  events: ScanEvent[] | string;
  started_at: string | number;
  completed_at: string | number | null;
  error: string | null;
};

type FindingRow = {
  id: string;
  scan_id: string;
  target_id: string;
  target_url: string;
  severity: Finding["severity"];
  category: Finding["category"];
  title: string;
  summary: string;
  evidence: string;
  affected: string;
  remediation: string;
  status: TriageStatus;
  source: Finding["source"];
  simulated: boolean;
  created_at: string | number;
};

function asNumber(value: string | number | null | undefined): number | undefined {
  if (value === null || value === undefined) return undefined;
  return typeof value === "number" ? value : Number(value);
}

function parseJson<T>(value: T | string): T {
  return typeof value === "string" ? (JSON.parse(value) as T) : value;
}

function mapTarget(row: TargetRow): Target {
  return {
    id: row.id,
    url: row.url,
    label: row.label,
    authorized: Boolean(row.authorized),
    sample: Boolean(row.sample),
    createdAt: asNumber(row.created_at) ?? Date.now(),
  };
}

function mapScan(row: ScanRow): Scan {
  return {
    id: row.id,
    targetId: row.target_id,
    targetUrl: row.target_url,
    status: row.status,
    stage: row.stage,
    modules: parseJson(row.modules),
    mode: row.mode,
    events: parseJson(row.events),
    startedAt: asNumber(row.started_at) ?? Date.now(),
    completedAt: asNumber(row.completed_at),
    error: row.error ?? undefined,
  };
}

function mapFinding(row: FindingRow): Finding {
  return {
    id: row.id,
    scanId: row.scan_id,
    targetId: row.target_id,
    targetUrl: row.target_url,
    severity: row.severity,
    category: row.category,
    title: row.title,
    summary: row.summary,
    evidence: row.evidence,
    affected: row.affected,
    remediation: row.remediation,
    status: row.status,
    source: row.source,
    simulated: Boolean(row.simulated),
    createdAt: asNumber(row.created_at) ?? Date.now(),
  };
}

type ConvexTarget = {
  _id: string;
  url: string;
  label: string;
  authorized: boolean;
  sample: boolean;
  createdAt: number;
};

type ConvexScan = {
  _id: string;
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

type ConvexFinding = {
  _id: string;
  scanId: string;
  targetId: string;
  targetUrl: string;
  severity: Finding["severity"];
  category: Finding["category"];
  title: string;
  summary: string;
  evidence: string;
  affected: string;
  remediation: string;
  status: TriageStatus;
  source: Finding["source"];
  simulated: boolean;
  createdAt: number;
};

type AdminConvexClient = {
  query: (ref: unknown, args: unknown) => Promise<unknown>;
  mutation: (ref: unknown, args: unknown) => Promise<unknown>;
};

const backend = globalThis as unknown as {
  convexUnavailable?: boolean;
  sqlUnavailable?: boolean;
};

function logFallback(kind: string, error: unknown) {
  const message = error instanceof Error ? error.message : "unknown error";
  console.error(`ScopePulse ${kind} unavailable, using fallback store: ${message}`);
}

function convexClient(): AdminConvexClient | null {
  if (backend.convexUnavailable) return null;
  const url = convexUrl();
  const adminKey = convexAdminKey();
  if (!url || !adminKey) return null;
  const client = new ConvexHttpClient(url) as ConvexHttpClient & {
    setAdminAuth: (token: string) => void;
    query: (ref: unknown, args: unknown) => Promise<unknown>;
    mutation: (ref: unknown, args: unknown) => Promise<unknown>;
  };
  client.setAdminAuth(adminKey);
  return client;
}

async function withStore<T>(
  convexFn: (client: AdminConvexClient) => Promise<T>,
  sqlFn: () => Promise<T>,
  memoryFn: () => T,
): Promise<T> {
  const client = convexClient();
  if (client) {
    try {
      return await convexFn(client);
    } catch (error) {
      backend.convexUnavailable = true;
      logFallback("Convex", error);
    }
  }
  if (!backend.sqlUnavailable) {
    try {
      return await sqlFn();
    } catch (error) {
      backend.sqlUnavailable = true;
      logFallback("SQL", error);
    }
  }
  return memoryFn();
}

async function ensureSqlSeed(): Promise<void> {
  const existing = await sql<{ id: string }>("select id from targets limit 1");
  if (existing.length > 0) return;
  for (const target of SAMPLE_TARGETS) {
    await sql(
      `insert into targets (id, url, label, authorized, sample, created_at)
       values ($1,$2,$3,$4,$5,$6)
       on conflict (url) do nothing`,
      [
        target.id,
        target.url,
        target.label,
        target.authorized,
        target.sample,
        target.createdAt,
      ],
    );
  }
  for (const scan of SAMPLE_SCANS) {
    await sql(
      `insert into scans (id, target_id, target_url, status, stage, modules, mode, events, started_at, completed_at, error)
       values ($1,$2,$3,$4,$5,$6::jsonb,$7,$8::jsonb,$9,$10,$11)
       on conflict (id) do nothing`,
      [
        scan.id,
        scan.targetId,
        scan.targetUrl,
        scan.status,
        scan.stage,
        JSON.stringify(scan.modules),
        scan.mode,
        JSON.stringify(scan.events),
        scan.startedAt,
        scan.completedAt ?? null,
        scan.error ?? null,
      ],
    );
  }
  for (const finding of SAMPLE_FINDINGS) {
    await sql(
      `insert into findings (id, scan_id, target_id, target_url, severity, category, title, summary, evidence, affected, remediation, status, source, simulated, created_at)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
       on conflict (id) do nothing`,
      [
        finding.id,
        finding.scanId,
        finding.targetId,
        finding.targetUrl,
        finding.severity,
        finding.category,
        finding.title,
        finding.summary,
        finding.evidence,
        finding.affected,
        finding.remediation,
        finding.status,
        finding.source,
        finding.simulated,
        finding.createdAt,
      ],
    );
  }
}

function mapConvexTarget(row: ConvexTarget): Target {
  return {
    id: row._id,
    url: row.url,
    label: row.label,
    authorized: row.authorized,
    sample: row.sample,
    createdAt: row.createdAt,
  };
}

function mapConvexScan(row: ConvexScan): Scan {
  return {
    id: row._id,
    targetId: row.targetId,
    targetUrl: row.targetUrl,
    status: row.status,
    stage: row.stage,
    modules: row.modules,
    mode: row.mode,
    events: row.events,
    startedAt: row.startedAt,
    completedAt: row.completedAt,
    error: row.error,
  };
}

function mapConvexFinding(row: ConvexFinding): Finding {
  return {
    id: row._id,
    scanId: row.scanId,
    targetId: row.targetId,
    targetUrl: row.targetUrl,
    severity: row.severity,
    category: row.category,
    title: row.title,
    summary: row.summary,
    evidence: row.evidence,
    affected: row.affected,
    remediation: row.remediation,
    status: row.status,
    source: row.source,
    simulated: row.simulated,
    createdAt: row.createdAt,
  };
}

export async function listTargets(): Promise<Target[]> {
  return withStore(
    async (client) => {
      await client.mutation(internal.seed.ensureSampleData, {});
      const rows = (await client.query(internal.targets.list, {})) as ConvexTarget[];
      return rows.map(mapConvexTarget);
    },
    async () => {
      await ensureSqlSeed();
      const rows = await sql<TargetRow>(
        "select * from targets order by created_at desc",
      );
      return rows.map(mapTarget);
    },
    memoryListTargets,
  );
}

export async function addTarget(url: string, label: string): Promise<Target> {
  return withStore(
    async (client) => {
      const id = (await client.mutation(internal.targets.add, {
        url,
        label,
        authorized: true,
      })) as string;
      const rows = (await client.query(internal.targets.list, {})) as ConvexTarget[];
      const row = rows.find((item) => item._id === id);
      if (!row) throw new Error("Failed to store target.");
      return mapConvexTarget(row);
    },
    async () => {
      await ensureSqlSeed();
      const existing = await sql<TargetRow>("select * from targets where url = $1", [
        url,
      ]);
      if (existing[0]) return mapTarget(existing[0]);
      const target: Target = {
        id: newId("tgt"),
        url,
        label,
        authorized: true,
        sample: false,
        createdAt: Date.now(),
      };
      await sql(
        `insert into targets (id, url, label, authorized, sample, created_at)
         values ($1,$2,$3,$4,$5,$6)`,
        [
          target.id,
          target.url,
          target.label,
          target.authorized,
          target.sample,
          target.createdAt,
        ],
      );
      return target;
    },
    () => memoryAddTarget(url, label),
  );
}

export async function listScans(): Promise<Scan[]> {
  return withStore(
    async (client) => {
      await client.mutation(internal.seed.ensureSampleData, {});
      const rows = (await client.query(internal.scans.list, {})) as ConvexScan[];
      return rows.map(mapConvexScan);
    },
    async () => {
      await ensureSqlSeed();
      const rows = await sql<ScanRow>(
        "select * from scans order by started_at desc",
      );
      return rows.map(mapScan);
    },
    memoryListScans,
  );
}

export async function getScan(scanId: string): Promise<Scan | null> {
  const scans = await listScans();
  return scans.find((scan) => scan.id === scanId) ?? memoryGetScan(scanId);
}

export async function createScan(input: {
  targetId: string;
  modules: ScanModule[];
  mode: RunMode;
}): Promise<Scan> {
  return withStore(
    async (client) => {
      const id = (await client.mutation(internal.scans.create, {
        targetId: input.targetId as never,
        modules: input.modules,
        mode: input.mode,
      })) as string;
      const scan = (await client.query(internal.scans.get, { scanId: id })) as
        | ConvexScan
        | null;
      if (!scan) throw new Error("Failed to create scan.");
      return mapConvexScan(scan);
    },
    async () => {
      const targets = await listTargets();
      const target = targets.find((item) => item.id === input.targetId);
      if (!target) throw new Error("Target not found.");
      const scan: Scan = {
        id: newId("scan"),
        targetId: target.id,
        targetUrl: target.url,
        status: "queued",
        stage: "Queued",
        modules: input.modules,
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
      await sql(
        `insert into scans (id, target_id, target_url, status, stage, modules, mode, events, started_at)
         values ($1,$2,$3,$4,$5,$6::jsonb,$7,$8::jsonb,$9)`,
        [
          scan.id,
          scan.targetId,
          scan.targetUrl,
          scan.status,
          scan.stage,
          JSON.stringify(scan.modules),
          scan.mode,
          JSON.stringify(scan.events),
          scan.startedAt,
        ],
      );
      return scan;
    },
    () => memoryCreateScan(input),
  );
}

export async function appendScanEvent(
  scanId: string,
  update: {
    stage: ScanStage;
    status: ScanStatus;
    message: string;
    partner?: string;
    error?: string;
  },
): Promise<void> {
  await withStore(
    async (client) => {
      await client.mutation(internal.scans.appendEvent, {
        scanId: scanId as never,
        stage: update.stage,
        status: update.status,
        message: update.message,
        partner: update.partner,
        error: update.error,
      });
    },
    async () => {
      const rows = await sql<ScanRow>("select * from scans where id = $1", [scanId]);
      const scan = rows[0] ? mapScan(rows[0]) : null;
      if (!scan) throw new Error("Scan not found.");
      const events = [
        ...scan.events,
        {
          at: Date.now(),
          stage: update.stage,
          message: update.message,
          partner: update.partner,
        },
      ];
      const completedAt =
        update.status === "complete" || update.status === "failed"
          ? Date.now()
          : (scan.completedAt ?? null);
      await sql(
        `update scans set stage = $2, status = $3, events = $4::jsonb, error = $5, completed_at = $6 where id = $1`,
        [
          scanId,
          update.stage,
          update.status,
          JSON.stringify(events),
          update.error ?? null,
          completedAt,
        ],
      );
    },
    () => memoryAppendScanEvent(scanId, update),
  );
}

export async function listFindings(scanId?: string): Promise<Finding[]> {
  return withStore(
    async (client) => {
      await client.mutation(internal.seed.ensureSampleData, {});
      const rows = (await client.query(
        internal.findings.list,
        scanId ? { scanId: scanId as never } : {},
      )) as ConvexFinding[];
      return rows.map(mapConvexFinding);
    },
    async () => {
      await ensureSqlSeed();
      const rows = scanId
        ? await sql<FindingRow>(
            "select * from findings where scan_id = $1 order by created_at desc",
            [scanId],
          )
        : await sql<FindingRow>("select * from findings order by created_at desc");
      return rows.map(mapFinding);
    },
    () => memoryListFindings(scanId),
  );
}

export async function insertFindings(
  scanId: string,
  drafts: FindingDraft[],
): Promise<void> {
  if (drafts.length === 0) return;
  await withStore(
    async (client) => {
      await client.mutation(internal.findings.insertMany, {
        scanId: scanId as never,
        findings: drafts,
      });
    },
    async () => {
      const scan = await getScan(scanId);
      if (!scan) throw new Error("Scan not found.");
      for (const draft of drafts) {
        await sql(
          `insert into findings (id, scan_id, target_id, target_url, severity, category, title, summary, evidence, affected, remediation, status, source, simulated, created_at)
           values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
          [
            newId("fnd"),
            scan.id,
            scan.targetId,
            scan.targetUrl,
            draft.severity,
            draft.category,
            draft.title,
            draft.summary,
            draft.evidence,
            draft.affected,
            draft.remediation,
            "Open",
            draft.source,
            draft.simulated,
            Date.now(),
          ],
        );
      }
    },
    () => memoryInsertFindings(scanId, drafts),
  );
}

export async function updateFindingStatus(
  findingId: string,
  status: TriageStatus,
): Promise<void> {
  await withStore(
    async (client) => {
      await client.mutation(internal.findings.updateStatus, {
        findingId: findingId as never,
        status,
      });
    },
    async () => {
      await sql("update findings set status = $2 where id = $1", [
        findingId,
        status,
      ]);
    },
    () => memoryUpdateFindingStatus(findingId, status),
  );
}

export async function getWorkbenchSnapshot() {
  try {
    const [targets, scans, findings] = await Promise.all([
      listTargets(),
      listScans(),
      listFindings(),
    ]);
    return { targets, scans, findings };
  } catch (error) {
    logFallback("workbench snapshot", error);
    return {
      targets: memoryListTargets(),
      scans: memoryListScans(),
      findings: memoryListFindings(),
    };
  }
}
