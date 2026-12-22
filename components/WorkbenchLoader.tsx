"use client";

import { useMutation, useQuery } from "convex/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useConvexReady } from "@/app/providers";
import { api } from "@/convex/_generated/api";
import type {
  Finding,
  Scan,
  Target,
  TriageStatus,
  WorkbenchState,
} from "@/lib/types";
import { emptyState, Workbench } from "./Workbench";

async function fetchState(): Promise<WorkbenchState> {
  const response = await fetch("/api/state", { cache: "no-store" });
  if (!response.ok) throw new Error("Could not load workbench state.");
  return (await response.json()) as WorkbenchState;
}

function useFallbackState(enabled: boolean) {
  const [state, setState] = useState<WorkbenchState>(emptyState());
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    try {
      const next = await fetchState();
      setState(next);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Load failed.");
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const load = () => {
      fetch("/api/state", { cache: "no-store" })
        .then((response) => {
          if (!response.ok) throw new Error("Could not load workbench state.");
          return response.json() as Promise<WorkbenchState>;
        })
        .then((next) => {
          if (!cancelled) {
            setState(next);
            setError("");
          }
        })
        .catch((err: unknown) => {
          if (!cancelled) {
            setError(err instanceof Error ? err.message : "Load failed.");
          }
        });
    };
    load();
    const timer = setInterval(load, 1200);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [enabled]);

  return { state, error, refresh, setError };
}

function FallbackWorkbench() {
  const { state, error, refresh, setError } = useFallbackState(true);
  const [busy, setBusy] = useState(false);

  return (
    <Workbench
      state={state}
      busy={busy}
      error={error}
      onAddTarget={async ({ url, label, authorized }) => {
        setBusy(true);
        try {
          const response = await fetch("/api/targets", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ url, label, authorized }),
          });
          const body = (await response.json()) as { error?: string };
          if (!response.ok) throw new Error(body.error ?? "Could not add target.");
          await refresh();
        } catch (err) {
          setError(err instanceof Error ? err.message : "Could not add target.");
        } finally {
          setBusy(false);
        }
      }}
      onLaunch={async ({ targetId, modules, authorized }) => {
        setBusy(true);
        try {
          const response = await fetch("/api/scans", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ targetId, modules, authorized }),
          });
          const body = (await response.json()) as {
            error?: string;
            scan?: { id: string };
          };
          if (!response.ok) throw new Error(body.error ?? "Could not launch scan.");
          const scanId = body.scan?.id;
          if (scanId) {
            for (let i = 0; i < 40; i += 1) {
              await refresh();
              const poll = await fetch(`/api/scans/${scanId}`, { cache: "no-store" });
              const payload = (await poll.json()) as { scan?: { status: string } };
              if (payload.scan?.status === "complete" || payload.scan?.status === "failed") {
                break;
              }
              await new Promise((resolve) => setTimeout(resolve, 400));
            }
          }
          await refresh();
          return scanId;
        } catch (err) {
          setError(err instanceof Error ? err.message : "Could not launch scan.");
        } finally {
          setBusy(false);
        }
      }}
      onTriage={async (findingId, status) => {
        const response = await fetch(`/api/findings/${findingId}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ status }),
        });
        if (!response.ok) {
          setError("Could not update finding.");
          return;
        }
        await refresh();
      }}
    />
  );
}

function ConvexWorkbench() {
  const seed = useMutation(api.seed.ensureSampleData);
  const updateStatus = useMutation(api.findings.updateStatus);
  const targetsQuery = useQuery(api.targets.list, {});
  const scansQuery = useQuery(api.scans.list, {});
  const findingsQuery = useQuery(api.findings.list, {});
  const [partners, setPartners] = useState<WorkbenchState["partners"]>([]);
  const [mode, setMode] = useState<WorkbenchState["mode"]>("passive");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    void seed({});
    fetch("/api/config")
      .then((response) => response.json())
      .then((config: { partners: WorkbenchState["partners"]; mode: WorkbenchState["mode"] }) => {
        setPartners(config.partners);
        setMode(config.mode);
      })
      .catch(() => undefined);
  }, [seed]);

  const state: WorkbenchState = useMemo(() => {
    const targets: Target[] = (targetsQuery ?? []).map((row) => ({
      id: row._id,
      url: row.url,
      label: row.label,
      authorized: row.authorized,
      sample: row.sample,
      createdAt: row.createdAt,
    }));
    const scans: Scan[] = (scansQuery ?? []).map((row) => ({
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
    }));
    const findings: Finding[] = (findingsQuery ?? []).map((row) => ({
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
    }));
    return {
      mode,
      convexLive: true,
      partners,
      targets,
      scans,
      findings,
    };
  }, [targetsQuery, scansQuery, findingsQuery, partners, mode]);

  return (
    <Workbench
      state={state}
      busy={busy}
      error={error}
      onAddTarget={async ({ url, label, authorized }) => {
        setBusy(true);
        try {
          const response = await fetch("/api/targets", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ url, label, authorized }),
          });
          const body = (await response.json()) as { error?: string };
          if (!response.ok) throw new Error(body.error ?? "Could not add target.");
        } catch (err) {
          setError(err instanceof Error ? err.message : "Could not add target.");
        } finally {
          setBusy(false);
        }
      }}
      onLaunch={async ({ targetId, modules, authorized }) => {
        setBusy(true);
        try {
          const response = await fetch("/api/scans", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ targetId, modules, authorized }),
          });
          const body = (await response.json()) as {
            error?: string;
            scan?: { id: string };
          };
          if (!response.ok) throw new Error(body.error ?? "Could not launch scan.");
          return body.scan?.id;
        } catch (err) {
          setError(err instanceof Error ? err.message : "Could not launch scan.");
        } finally {
          setBusy(false);
        }
      }}
      onTriage={async (findingId: string, status: TriageStatus) => {
        await updateStatus({ findingId: findingId as never, status });
      }}
    />
  );
}

export function WorkbenchLoader() {
  const convexReady = useConvexReady();
  const [convexConfigured, setConvexConfigured] = useState<boolean | null>(null);

  useEffect(() => {
    fetch("/api/config")
      .then((response) => response.json())
      .then((config: { convexUrl?: string }) => {
        setConvexConfigured(Boolean(config.convexUrl));
      })
      .catch(() => setConvexConfigured(false));
  }, []);

  if (convexConfigured === null || (convexConfigured && !convexReady)) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-[#8ea0b8]">
        Loading ScopePulse…
      </div>
    );
  }

  return convexConfigured ? <ConvexWorkbench /> : <FallbackWorkbench />;
}
