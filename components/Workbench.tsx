"use client";

import { useEffect, useMemo, useState } from "react";
import type {
  Category,
  Finding,
  PartnerStatus,
  ScanModule,
  Severity,
  Target,
  TriageStatus,
  WorkbenchState,
} from "@/lib/types";
import { CATEGORIES, SCAN_STAGES, SEVERITIES, TRIAGE_STATUSES } from "@/lib/types";
import { ScopeMark } from "./ScopeMark";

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

const MODULES: Array<[ScanModule, string]> = [
  ["passive", "Passive"],
  ["anchor", "Anchor"],
  ["daytona", "Daytona"],
];

const SEV_WEIGHT: Record<Severity, number> = {
  Critical: 28,
  High: 16,
  Medium: 8,
  Low: 3,
  Info: 1,
};

const SEV_COLOR: Record<Severity, string> = {
  Critical: "#ff5d73",
  High: "#ff8a4c",
  Medium: "#f59e0b",
  Low: "#6cb6ff",
  Info: "#9aa1ad",
};

function Switch({
  checked,
  disabled,
  label,
  onChange,
}: {
  checked: boolean;
  disabled?: boolean;
  label: string;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className="switch"
      onClick={() => onChange(!checked)}
    >
      <span className="switch-ui" aria-hidden="true" />
      {label}
    </button>
  );
}

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly T[];
  onChange: (next: T) => void;
}) {
  return (
    <div className="seg" role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <button
          key={option}
          type="button"
          role="radio"
          aria-checked={value === option}
          onClick={() => onChange(option)}
        >
          {option}
        </button>
      ))}
    </div>
  );
}

function partnerDotState(state: PartnerStatus["state"]) {
  return state;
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
  const [addAuthorized, setAddAuthorized] = useState(false);
  const [launchAuthorized, setLaunchAuthorized] = useState(false);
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
  const [openFinding, setOpenFinding] = useState<Finding | null>(null);
  const [copied, setCopied] = useState("");
  const [stackOpen, setStackOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [railOpen, setRailOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(true);

  const selected = state.targets.find((target) => target.id === selectedTarget);
  const targetScans = state.scans.filter((scan) => scan.targetId === selectedTarget);
  const activeScanId =
    activeScanIdState && targetScans.some((scan) => scan.id === activeScanIdState)
      ? activeScanIdState
      : (targetScans[0]?.id ?? state.scans[0]?.id ?? "");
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

  const scanFindings = state.findings.filter((finding) =>
    activeScanId ? finding.scanId === activeScanId : true,
  );
  const posture = Math.min(
    100,
    scanFindings.reduce((sum, finding) => sum + SEV_WEIGHT[finding.severity], 0),
  );
  const severityCounts = SEVERITIES.map((item) => ({
    severity: item,
    count: scanFindings.filter((finding) => finding.severity === item).length,
  }));
  const severityTotal = Math.max(
    1,
    severityCounts.reduce((sum, item) => sum + item.count, 0),
  );

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setOpenFinding(null);
      setStackOpen(false);
      setAddOpen(false);
      setRailOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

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

  function findingCount(target: Target) {
    return state.findings.filter((finding) => finding.targetId === target.id).length;
  }

  return (
    <div className="shell">
      <header className="topbar">
        <button
          type="button"
          className="btn mobile-only"
          onClick={() => setRailOpen(true)}
        >
          Scope
        </button>
        <div className="brand">
          <ScopeMark live={busy} />
          <div className="wordmark">
            ScopePulse
            <span>Field console</span>
          </div>
        </div>
        <div className="stack-dots" aria-label="Partner stack status">
          {state.partners.map((partner) => (
            <button
              key={partner.id}
              type="button"
              className="stack-dot"
              data-state={partnerDotState(partner.state)}
              onClick={() => setStackOpen(true)}
            >
              <i />
              <span className="label">{partner.name}</span>
            </button>
          ))}
        </div>
        <div className="top-actions">
          <button type="button" className="btn" onClick={() => void copyMarkdown()}>
            Markdown
          </button>
          <button type="button" className="btn" onClick={() => void exportJson()}>
            Export JSON
          </button>
        </div>
      </header>

      <div className="workbench">
        <button
          type="button"
          className={`rail-backdrop${railOpen ? " open" : ""}`}
          aria-label="Close scope rail"
          onClick={() => setRailOpen(false)}
        />
        <aside className={`rail${railOpen ? " open" : ""}`}>
          <div className="rail-head">
            <span>Scope rail</span>
            <button type="button" className="btn" onClick={() => setAddOpen(true)}>
              + Add target
            </button>
          </div>
          <div className="target-list">
            {state.targets.map((target) => (
              <button
                key={target.id}
                type="button"
                className="target-item"
                aria-current={selectedTarget === target.id}
                onClick={() => {
                  setSelectedTarget(target.id);
                  setActiveScanId("");
                  setRailOpen(false);
                }}
              >
                <strong>{target.label}</strong>
                <span className="mono">{target.url}</span>
                <span className="target-meta">
                  <span>{target.sample ? "Sample" : "Authorized"}</span>
                  <span className="mono">{findingCount(target)} findings</span>
                </span>
              </button>
            ))}
          </div>
        </aside>

        <main className="stage">
          <section className="hero">
            <div>
              <div className="stage-kicker">Active target posture</div>
              <h1>{selected?.label ?? "No target selected"}</h1>
              <div className="url mono">{selected?.url ?? "Add an authorized target to begin."}</div>
              <div className="hero-controls">
                <div className="module-row">
                  {MODULES.map(([id, name]) => (
                    <Switch
                      key={id}
                      label={name}
                      checked={modules.includes(id) || id === "passive"}
                      disabled={id === "passive" || busy}
                      onChange={(next) => {
                        setModules((current) =>
                          next
                            ? [...current, id]
                            : current.filter((item) => item !== id),
                        );
                      }}
                    />
                  ))}
                </div>
                <Switch
                  label="Authorized scope"
                  checked={launchAuthorized}
                  onChange={setLaunchAuthorized}
                />
                <button
                  type="button"
                  className="btn-accent"
                  disabled={busy || !selectedTarget || !launchAuthorized}
                  onClick={() =>
                    void onLaunch({
                      targetId: selectedTarget,
                      modules,
                      authorized: launchAuthorized,
                    }).then((scanId) => {
                      if (scanId) setActiveScanId(scanId);
                    })
                  }
                >
                  {busy ? "Recon running…" : "Run Recon"}
                </button>
              </div>
              {!launchAuthorized ? (
                <p className="notice" style={{ marginTop: 10 }}>
                  Arm authorized scope before running recon.
                </p>
              ) : null}
              {error ? <p className="error">{error}</p> : null}
              {copied ? <p className="ok">{copied}</p> : null}
            </div>
            <div className="gauge-wrap">
              <svg width="168" height="104" viewBox="0 0 168 104" aria-label={`Posture score ${posture}`}>
                <path
                  d="M24 84 A60 60 0 0 1 144 84"
                  fill="none"
                  stroke="#2c313a"
                  strokeWidth="10"
                />
                <path
                  d="M24 84 A60 60 0 0 1 144 84"
                  fill="none"
                  stroke="#c8f542"
                  strokeWidth="10"
                  pathLength={100}
                  strokeDasharray={`${posture} 100`}
                />
                <text
                  x="84"
                  y="72"
                  textAnchor="middle"
                  fill="#f3f1eb"
                  fontSize="24"
                  fontFamily="var(--font-jetbrains-mono), monospace"
                >
                  {posture}
                </text>
              </svg>
              <div className="gauge-label">Posture load</div>
              <div className="sev-bar" aria-hidden="true">
                {severityCounts.map((item) =>
                  item.count > 0 ? (
                    <span
                      key={item.severity}
                      style={{
                        width: `${(item.count / severityTotal) * 100}%`,
                        background: SEV_COLOR[item.severity],
                      }}
                    />
                  ) : null,
                )}
              </div>
            </div>
          </section>

          <section className="panel pipeline">
            <div className="stage-kicker">
              <span>Live pipeline</span>
              <button
                type="button"
                className="btn"
                onClick={() => setLogOpen((open) => !open)}
              >
                {logOpen ? "Hide log" : "Show log"}
              </button>
            </div>
            <div className="scan-chips" style={{ marginTop: 10 }}>
              {(targetScans.length > 0 ? targetScans : state.scans).slice(0, 6).map((scan) => (
                <button
                  key={scan.id}
                  type="button"
                  className="chip"
                  aria-pressed={activeScan?.id === scan.id}
                  onClick={() => setActiveScanId(scan.id)}
                >
                  <span className="mono">
                    {scan.targetUrl.replace(/^https?:\/\//, "")} · {scan.stage}
                  </span>
                </button>
              ))}
            </div>
            <ol className="stepper">
              {SCAN_STAGES.map((stage) => {
                const currentIndex = activeScan
                  ? SCAN_STAGES.indexOf(activeScan.stage)
                  : -1;
                const index = SCAN_STAGES.indexOf(stage);
                const stateName =
                  currentIndex === index && busy
                    ? "active"
                    : currentIndex >= index
                      ? "done"
                      : "idle";
                return (
                  <li key={stage} className="step" data-state={stateName}>
                    {stateName === "active" ? <span className="pulse-dot" /> : null}
                    {stage}
                  </li>
                );
              })}
            </ol>
            {logOpen ? (
              <div className="terminal mono" aria-live="polite">
                {(activeScan?.events ?? []).length === 0 ? (
                  <div>No pipeline events yet.</div>
                ) : (
                  (activeScan?.events ?? []).map((event, index) => (
                    <div key={`${event.at}-${index}`}>
                      <time>{new Date(event.at).toISOString().slice(11, 19)}</time>{" "}
                      [{event.stage}] {event.message}
                    </div>
                  ))
                )}
              </div>
            ) : null}
          </section>

          <section className="panel triage">
            <div className="stage-kicker">
              <span>Findings triage</span>
              <span className="mono">{findings.length} shown</span>
            </div>
            <div className="filters">
              <input
                className="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search findings"
                aria-label="Search findings"
              />
              <Segmented
                label="Filter by severity"
                value={severity}
                options={["All", ...SEVERITIES]}
                onChange={setSeverity}
              />
              <Segmented
                label="Filter by status"
                value={status}
                options={["All", ...TRIAGE_STATUSES]}
                onChange={setStatus}
              />
              <Segmented
                label="Filter by category"
                value={category}
                options={["All", ...CATEGORIES]}
                onChange={setCategory}
              />
            </div>
            <div className="table-wrap">
              {findings.length === 0 ? (
                <p className="notice">No findings match these filters.</p>
              ) : (
                <table className="findings">
                  <thead>
                    <tr>
                      <th>Severity</th>
                      <th>Finding</th>
                      <th>Status</th>
                      <th>Category</th>
                      <th>Source</th>
                    </tr>
                  </thead>
                  <tbody>
                    {findings.map((finding) => (
                      <tr
                        key={finding.id}
                        tabIndex={0}
                        onClick={() => setOpenFinding(finding)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            setOpenFinding(finding);
                          }
                        }}
                      >
                        <td className={`sev sev-${finding.severity}`}>{finding.severity}</td>
                        <td>
                          <div>{finding.title}</div>
                          <div className="mono notice">{finding.targetUrl}</div>
                        </td>
                        <td>{finding.status}</td>
                        <td>{finding.category}</td>
                        <td>
                          <span className="tag">
                            {finding.simulated ? "Simulated" : "Live"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>
        </main>
      </div>

      {addOpen ? (
        <div className="modal-wrap" role="dialog" aria-modal="true" aria-labelledby="add-target-title">
          <form
            className="modal"
            onSubmit={(event) => {
              event.preventDefault();
              void onAddTarget({ url, label, authorized: addAuthorized })
                .then(() => {
                  setAddOpen(false);
                  setAddAuthorized(false);
                })
                .catch(() => undefined);
            }}
          >
            <div className="stage-kicker">
              <span id="add-target-title">Add authorized target</span>
              <button type="button" className="btn" onClick={() => setAddOpen(false)}>
                Close
              </button>
            </div>
            <label className="field">
              Target URL
              <input
                className="mono"
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                placeholder="https://app.example"
              />
            </label>
            <label className="field">
              Label
              <input
                value={label}
                onChange={(event) => setLabel(event.target.value)}
              />
            </label>
            <div style={{ marginTop: 14 }}>
              <Switch
                label="I confirm this target is in authorized scope"
                checked={addAuthorized}
                onChange={setAddAuthorized}
              />
            </div>
            <div style={{ marginTop: 14 }}>
              <button
                type="submit"
                className="btn-accent"
                disabled={busy || !addAuthorized}
              >
                Add target
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {stackOpen ? (
        <div className="overlay">
          <button
            type="button"
            className="h-full flex-1"
            aria-label="Close stack telemetry"
            onClick={() => setStackOpen(false)}
            style={{ flex: 1, border: 0, background: "transparent" }}
          />
          <aside className="drawer" role="dialog" aria-modal="true" aria-labelledby="stack-title">
            <div className="stage-kicker">
              <span id="stack-title">Stack telemetry</span>
              <button type="button" className="btn" onClick={() => setStackOpen(false)}>
                Close
              </button>
            </div>
            <div style={{ display: "grid", gap: 10, marginTop: 16 }}>
              {state.partners.map((partner) => (
                <div key={partner.id} className="panel" style={{ padding: 12 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                    <strong>{partner.name}</strong>
                    <span className="tag">{partner.state}</span>
                  </div>
                  <p className="notice" style={{ margin: "8px 0 0" }}>
                    {partner.detail}
                  </p>
                </div>
              ))}
            </div>
            <p className="notice" style={{ marginTop: 16 }}>
              Passive checks fetch headers, cookies, TLS, and security.txt from the
              backend. Only test systems you own or are authorized to assess.
            </p>
          </aside>
        </div>
      ) : null}

      {openFinding ? (
        <div className="overlay">
          <button
            type="button"
            aria-label="Close finding"
            onClick={() => setOpenFinding(null)}
            style={{ flex: 1, border: 0, background: "transparent" }}
          />
          <aside className="drawer" role="dialog" aria-modal="true" aria-labelledby="finding-title">
            <div className="stage-kicker">
              <span className={`sev sev-${openFinding.severity}`}>{openFinding.severity}</span>
              <button type="button" className="btn" onClick={() => setOpenFinding(null)}>
                Close
              </button>
            </div>
            <h2 id="finding-title" style={{ margin: "10px 0 8px", fontSize: 22 }}>
              {openFinding.title}
            </h2>
            <p className="notice">{openFinding.summary}</p>
            <p className="mono notice">{openFinding.affected}</p>
            <div className="stage-kicker" style={{ marginTop: 16 }}>Evidence</div>
            <pre className="evidence mono">{openFinding.evidence}</pre>
            <div className="stage-kicker" style={{ marginTop: 16 }}>Remediation</div>
            <pre className="evidence mono">{openFinding.remediation}</pre>
            <div className="seg" style={{ marginTop: 16 }} role="radiogroup" aria-label="Triage status">
              {TRIAGE_STATUSES.map((item) => (
                <button
                  key={item}
                  type="button"
                  role="radio"
                  aria-checked={openFinding.status === item}
                  onClick={() => {
                    void onTriage(openFinding.id, item);
                    setOpenFinding({ ...openFinding, status: item });
                  }}
                >
                  {item}
                </button>
              ))}
            </div>
            <div className="top-actions" style={{ marginTop: 16 }}>
              <button type="button" className="btn" onClick={() => void copyMarkdown()}>
                Copy Markdown
              </button>
              <button type="button" className="btn" onClick={() => void exportJson()}>
                Export JSON
              </button>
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

export type { Target };
