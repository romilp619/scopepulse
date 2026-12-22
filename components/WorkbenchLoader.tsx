"use client";

import { useCallback, useEffect, useState } from "react";
import type { TriageStatus, WorkbenchState } from "@/lib/types";
import { emptyState, Workbench } from "./Workbench";

async function fetchState(): Promise<WorkbenchState> {
  const response = await fetch("/api/state", { cache: "no-store" });
  if (!response.ok) throw new Error("Could not load workbench state.");
  return (await response.json()) as WorkbenchState;
}

function useWorkbenchState() {
  const [state, setState] = useState<WorkbenchState>(emptyState());
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    try {
      const next = await fetchState();
      setState(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Load failed.");
    }
  }, []);

  useEffect(() => {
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
  }, []);

  return { state, error, refresh, setError };
}

export function WorkbenchLoader() {
  const { state, error, refresh, setError } = useWorkbenchState();
  const [busy, setBusy] = useState(false);

  return (
    <Workbench
      state={state}
      busy={busy}
      error={error}
      onAddTarget={async ({ url, label, authorized }) => {
        setBusy(true);
        setError("");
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
          throw err;
        } finally {
          setBusy(false);
        }
      }}
      onLaunch={async ({ targetId, modules, authorized }) => {
        setBusy(true);
        setError("");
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
      onTriage={async (findingId: string, status: TriageStatus) => {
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
