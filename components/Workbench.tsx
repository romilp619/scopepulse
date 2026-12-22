"use client";

import { useMemo, useState } from "react";
import type {
  Category,
  Finding,
  PartnerStatus,
  RunMode,
  Scan,
  ScanModule,
  Severity,
  Target,
  TriageStatus,
  WorkbenchState,
} from "@/lib/types";
import { CATEGORIES, SCAN_STAGES, SEVERITIES, TRIAGE_STATUSES } from "@/lib/types";

type Props = {
  state: WorkbenchState;
  busy: boolean;
  error: string;
  onAddTarget: (input: { url: string; label: string; authorized: boolean }) => Promise<void>;
  onLaunch: (input: {
    targetId: string;
    modules: ScanModule[];
    authorized: boolean;
  }) => Promise<string | void>;
  onTriage: (findingId: string, status: TriageStatus) => Promise<void>;
};

function modeLabel(mode: RunMode, convexLive: boolean) {
  if (mode === "live" && convexLive) return "Live partner mode";
  if (mode === "live") return "Live Daytona + Anchor";
  if (mode === "mixed") return "Mixed live / simulated";
  return "Sample + live passive mode";
}

function partnerTone(state: PartnerStatus["state"]) {
  if (state === "live") return "#3ee0c5";
  if (state === "ready") return "#7aa2ff";
  if (state === "simulated") return "#f5c451";
  if (state === "error") return "#ff5d73";
  return "#8ea0b8";
}

export function Workbench({
  state,
  busy,
  error,
  onAddTarget,
  onLaunch,
  onTriage,
}: Props) {
  const [url, setUrl] = useState("https://example.com");
  const [label, setLabel] = useState("Authorized target");
  const [authorized, setAuthorized] = useState(false);
  const [selectedTargetState, setSelectedTarget] = useState("");
  const selectedTarget = selectedTargetState || state.targets[0]?.id || "";
  const [modules, setModules] = useState<ScanModule[]>([
    "passive",
    "anchor",
    "daytona",
  ]);
  const [query, setQuery] = useState("");
  const [severity, setSeverity] = useState<Severity | "All">("All");
  const [category, setCategory] = useState<Category | "All">("All");
  const [status, setStatus] = useState<TriageStatus | "All">("All");
  const [activeScanIdState, setActiveScanId] = useState("");
  const activeScanId = activeScanIdState || state.scans[0]?.id || "";
  const [openFinding, setOpenFinding] = useState<Finding | null>(null);
  const [copied, setCopied] = useState("");

  const activeScan =
    state.scans.find((scan) => scan.id === activeScanId) ?? state.scans[0];

  const findings = useMemo(() => {
    const rank = { Critical: 0, High: 1, Medium: 2, Low: 3, Info: 4 };
    return state.findings
      .filter((finding) => {
        const hay = `${finding.title} ${finding.targetUrl} ${finding.affected} ${finding.evidence}`.toLowerCase();
        if (query && !hay.includes(query.toLowerCase())) return false;
        if (severity !== "All" && finding.severity !== severity) return false;
        if (category !== "All" && finding.category !== category) return false;
        if (status !== "All" && finding.status !== status) return false;
        if (activeScanId && finding.scanId !== activeScanId) return false;
        return true;
      })
      .sort((a, b) => rank[a.severity] - rank[b.severity] || a.title.localeCompare(b.title));
  }, [state.findings, query, severity, category, status, activeScanId]);

  async function copyMarkdown() {
    const response = await fetch(
      `/api/export?format=markdown${activeScanId ? `&scanId=${encodeURIComponent(activeScanId)}` : ""}`,
    );
    const text = await response.text();
    await navigator.clipboard.writeText(text);
    setCopied("Markdown report copied");
    setTimeout(() => setCopied(""), 2000);
  }

  async function exportJson() {
    const response = await fetch(
      `/api/export?format=json${activeScanId ? `&scanId=${encodeURIComponent(activeScanId)}` : ""}`,
    );
    const blob = await response.blob();
    const href = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = href;
    link.download = "scopepulse-report.json";
    link.click();
    URL.revokeObjectURL(href);
    setCopied("JSON report downloaded");
    setTimeout(() => setCopied(""), 2000);
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-[1600px] flex-col gap-4 px-4 py-4 md:px-6">
      <header className="panel flex flex-col gap-4 p-4 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-[#3ee0c5] text-center text-lg font-black leading-9 text-[#06221c]">
              S
            </div>
            <div>
              <h1 className="text-xl font-semibold tracking-tight">ScopePulse</h1>
              <p className="text-sm text-[#8ea0b8]">
                Authorized AppSec recon and sandbox workbench
              </p>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="badge" style={{ borderColor: "#3ee0c5", color: "#3ee0c5" }}>
            {modeLabel(state.mode, state.convexLive)}
          </span>
          {state.mode !== "live" || !state.convexLive ? (
            <span className="badge">Demo / fallback labeled in telemetry</span>
          ) : null}
        </div>
      </header>

      {state.mode !== "live" ? (
        <div className="panel px-4 py-3 text-sm text-[#f5c451]">
          Running without full partner keys. Live passive HTTP checks still run
          against authorized public URLs. Anchor Browser and Daytona steps emit
          clearly labeled simulated telemetry until their API keys are set.
        </div>
      ) : null}

      <section className="grid gap-4 xl:grid-cols-[280px_minmax(0,1fr)_280px]">
        <aside className="panel flex flex-col gap-4 p-4">
          <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-[#8ea0b8]">
            Authorized targets
          </h2>
          <div className="flex flex-col gap-2">
            {state.targets.map((target) => (
              <button
                key={target.id}
                type="button"
                onClick={() => setSelectedTarget(target.id)}
                className={`rounded-xl border px-3 py-2 text-left ${
                  selectedTarget === target.id
                    ? "border-[#3ee0c5] bg-[#10241f]"
                    : "border-[#243044] bg-[#0e131b]"
                }`}
              >
                <div className="text-sm font-medium">{target.label}</div>
                <div className="mono truncate text-xs text-[#8ea0b8]">{target.url}</div>
                {target.sample ? (
                  <div className="mt-1 text-[10px] uppercase tracking-wider text-[#f5c451]">
                    Sample target
                  </div>
                ) : null}
              </button>
            ))}
          </div>
          <form
            className="flex flex-col gap-2 border-t border-[#243044] pt-4"
            onSubmit={(event) => {
              event.preventDefault();
              void onAddTarget({ url, label, authorized });
            }}
          >
            <label className="text-xs text-[#8ea0b8]">Target URL</label>
            <input
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              className="mono rounded-lg border border-[#243044] bg-[#0b1017] px-3 py-2 text-sm"
              placeholder="https://app.example"
            />
            <label className="text-xs text-[#8ea0b8]">Label</label>
            <input
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              className="rounded-lg border border-[#243044] bg-[#0b1017] px-3 py-2 text-sm"
            />
            <label className="flex items-start gap-2 text-xs text-[#c5d2e4]">
              <input
                type="checkbox"
                checked={authorized}
                onChange={(event) => setAuthorized(event.target.checked)}
                className="mt-0.5"
              />
              I confirm this target is in authorized scope for defensive testing.
            </label>
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-[#3ee0c5] px-3 py-2 text-sm font-semibold text-[#06221c] disabled:opacity-50"
            >
              Add target
            </button>
          </form>
        </aside>

        <main className="flex flex-col gap-4">
          <section className="panel p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-[#8ea0b8]">
                Scan launcher
              </h2>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void copyMarkdown()}
                  className="rounded-lg border border-[#243044] px-3 py-1.5 text-xs"
                >
                  Copy Markdown Report
                </button>
                <button
                  type="button"
                  onClick={() => void exportJson()}
                  className="rounded-lg border border-[#243044] px-3 py-1.5 text-xs"
                >
                  Export JSON
                </button>
              </div>
            </div>
            <div className="mb-3 flex flex-wrap gap-3 text-sm">
              {(
                [
                  ["passive", "Passive Security Headers & TLS"],
                  ["anchor", "Anchor Browser Client-Side Recon"],
                  ["daytona", "Daytona Isolated Sandbox Audit"],
                ] as Array<[ScanModule, string]>
              ).map(([id, name]) => (
                <label key={id} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={modules.includes(id) || id === "passive"}
                    disabled={id === "passive"}
                    onChange={(event) => {
                      setModules((current) =>
                        event.target.checked
                          ? [...current, id]
                          : current.filter((item) => item !== id),
                      );
                    }}
                  />
                  {name}
                  {id === "passive" ? (
                    <span className="text-[10px] uppercase tracking-wider text-[#3ee0c5]">
                      always on
                    </span>
                  ) : null}
                </label>
              ))}
            </div>
            <label className="mb-3 flex items-start gap-2 text-xs text-[#c5d2e4]">
              <input
                type="checkbox"
                checked={authorized}
                onChange={(event) => setAuthorized(event.target.checked)}
                className="mt-0.5"
              />
              I confirm the selected target is in authorized scope for defensive testing.
            </label>
            <button
              type="button"
              disabled={busy || !selectedTarget || !authorized}
              onClick={() =>
                void onLaunch({
                  targetId: selectedTarget,
                  modules,
                  authorized,
                }).then((scanId) => {
                  if (scanId) setActiveScanId(scanId);
                })
              }
              className="rounded-lg bg-[#7aa2ff] px-4 py-2 text-sm font-semibold text-[#071226] disabled:opacity-50"
            >
              {busy ? "Scan running…" : "Launch authorized scan"}
            </button>
            {!authorized ? (
              <p className="mt-2 text-xs text-[#8ea0b8]">
                Check the authorization box before launching.
              </p>
            ) : null}
            {error ? <p className="mt-2 text-sm text-[#ff5d73]">{error}</p> : null}
            {copied ? <p className="mt-2 text-sm text-[#3ee0c5]">{copied}</p> : null}
          </section>

          <section className="panel p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-[#8ea0b8]">
                Pipeline
              </h2>
              <select
                value={activeScan?.id ?? ""}
                onChange={(event) => setActiveScanId(event.target.value)}
                className="rounded-lg border border-[#243044] bg-[#0b1017] px-2 py-1 text-xs"
              >
                {state.scans.map((scan) => (
                  <option key={scan.id} value={scan.id}>
                    {scan.targetUrl} · {scan.stage}
                  </option>
                ))}
              </select>
            </div>
            <ol className="mb-4 grid gap-2 md:grid-cols-5">
              {SCAN_STAGES.map((stage) => {
                const reached =
                  activeScan &&
                  SCAN_STAGES.indexOf(activeScan.stage) >= SCAN_STAGES.indexOf(stage);
                return (
                  <li
                    key={stage}
                    className={`rounded-xl border px-3 py-2 text-xs leading-4 ${
                      reached
                        ? "border-[#3ee0c5] bg-[#10241f] text-[#d7fff6]"
                        : "border-[#243044] text-[#8ea0b8]"
                    }`}
                  >
                    {stage}
                  </li>
                );
              })}
            </ol>
            <div className="max-h-48 overflow-auto rounded-xl border border-[#243044] bg-[#0b1017] p-3">
              {(activeScan?.events ?? []).map((event, index) => (
                <div key={`${event.at}-${index}`} className="mono mb-1 text-xs text-[#c5d2e4]">
                  <span className="text-[#8ea0b8]">
                    {new Date(event.at).toISOString().slice(11, 19)}
                  </span>{" "}
                  [{event.stage}] {event.message}
                </div>
              ))}
            </div>
          </section>

          <section className="panel p-4">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <h2 className="mr-auto text-sm font-semibold uppercase tracking-[0.14em] text-[#8ea0b8]">
                Findings triage
              </h2>
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search findings"
                className="rounded-lg border border-[#243044] bg-[#0b1017] px-2 py-1 text-xs"
              />
              <select
                value={severity}
                onChange={(event) => setSeverity(event.target.value as Severity | "All")}
                className="rounded-lg border border-[#243044] bg-[#0b1017] px-2 py-1 text-xs"
              >
                <option>All</option>
                {SEVERITIES.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
              <select
                value={category}
                onChange={(event) => setCategory(event.target.value as Category | "All")}
                className="rounded-lg border border-[#243044] bg-[#0b1017] px-2 py-1 text-xs"
              >
                <option>All</option>
                {CATEGORIES.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
              <select
                value={status}
                onChange={(event) =>
                  setStatus(event.target.value as TriageStatus | "All")
                }
                className="rounded-lg border border-[#243044] bg-[#0b1017] px-2 py-1 text-xs"
              >
                <option>All</option>
                {TRIAGE_STATUSES.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-2">
              {findings.length === 0 ? (
                <p className="text-sm text-[#8ea0b8]">No findings match these filters.</p>
              ) : (
                findings.map((finding) => (
                  <button
                    key={finding.id}
                    type="button"
                    onClick={() => setOpenFinding(finding)}
                    className="rounded-xl border border-[#243044] bg-[#0e131b] px-3 py-3 text-left"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`text-xs font-semibold sev-${finding.severity}`}>
                        {finding.severity}
                      </span>
                      <span className="text-sm font-medium">{finding.title}</span>
                      {finding.simulated ? (
                        <span className="badge text-[#f5c451]">Simulated</span>
                      ) : (
                        <span className="badge text-[#3ee0c5]">Live evidence</span>
                      )}
                    </div>
                    <div className="mt-1 text-xs text-[#8ea0b8]">
                      {finding.category} · {finding.status} · {finding.targetUrl}
                    </div>
                  </button>
                ))
              )}
            </div>
          </section>
        </main>

        <aside className="panel flex flex-col gap-3 p-4">
          <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-[#8ea0b8]">
            Partner telemetry
          </h2>
          {state.partners.map((partner) => (
            <div key={partner.id} className="rounded-xl border border-[#243044] bg-[#0e131b] p-3">
              <div className="flex items-center justify-between">
                <div className="font-medium">{partner.name}</div>
                <span
                  className="badge"
                  style={{ color: partnerTone(partner.state), borderColor: partnerTone(partner.state) }}
                >
                  {partner.state}
                </span>
              </div>
              <p className="mt-2 text-xs leading-5 text-[#8ea0b8]">{partner.detail}</p>
            </div>
          ))}
          <div className="rounded-xl border border-[#243044] bg-[#0e131b] p-3 text-xs text-[#8ea0b8]">
            Passive checks fetch headers, cookies, TLS, and security.txt from the
            backend with private-network blocking. Only test systems you own or
            are authorized to assess.
          </div>
        </aside>
      </section>

      {openFinding ? (
        <div className="fixed inset-0 z-20 flex justify-end bg-black/50">
          <button
            type="button"
            className="h-full flex-1"
            aria-label="Close finding"
            onClick={() => setOpenFinding(null)}
          />
          <aside className="h-full w-full max-w-lg overflow-auto border-l border-[#243044] bg-[#0c1118] p-5">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <div className={`text-xs font-semibold sev-${openFinding.severity}`}>
                  {openFinding.severity}
                </div>
                <h3 className="text-lg font-semibold">{openFinding.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setOpenFinding(null)}
                className="rounded-lg border border-[#243044] px-2 py-1 text-xs"
              >
                Close
              </button>
            </div>
            <p className="text-sm text-[#c5d2e4]">{openFinding.summary}</p>
            <dl className="mt-4 space-y-3 text-sm">
              <div>
                <dt className="text-xs uppercase tracking-wider text-[#8ea0b8]">Affected</dt>
                <dd className="mono mt-1 text-xs">{openFinding.affected}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wider text-[#8ea0b8]">Evidence</dt>
                <dd className="mono mt-1 whitespace-pre-wrap rounded-lg bg-[#0b1017] p-3 text-xs">
                  {openFinding.evidence}
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wider text-[#8ea0b8]">Remediation</dt>
                <dd className="mono mt-1 whitespace-pre-wrap rounded-lg bg-[#0b1017] p-3 text-xs">
                  {openFinding.remediation}
                </dd>
              </div>
            </dl>
            <div className="mt-4 flex flex-wrap gap-2">
              {TRIAGE_STATUSES.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => {
                    void onTriage(openFinding.id, item);
                    setOpenFinding({ ...openFinding, status: item });
                  }}
                  className={`rounded-lg border px-3 py-1.5 text-xs ${
                    openFinding.status === item
                      ? "border-[#3ee0c5] text-[#3ee0c5]"
                      : "border-[#243044]"
                  }`}
                >
                  {item}
                </button>
              ))}
            </div>
          </aside>
        </div>
      ) : null}
    </div>
  );
}

export function emptyState(): WorkbenchState {
  return {
    mode: "passive",
    convexLive: false,
    partners: [],
    targets: [],
    scans: [],
    findings: [],
  };
}

export type { Target, Scan };
