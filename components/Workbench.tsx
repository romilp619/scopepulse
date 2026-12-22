"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { useEffect, useMemo, useRef, useState } from "react";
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

gsap.registerPlugin(useGSAP);

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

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
  const containerRef = useRef<HTMLDivElement>(null);
  const sweepRef = useRef<SVGGElement>(null);
  const gaugeArcRef = useRef<SVGPathElement>(null);
  const gaugeScoreRef = useRef<SVGTextElement>(null);
  const findingOverlayRef = useRef<HTMLDivElement>(null);
  const findingDrawerRef = useRef<HTMLElement>(null);
  const stackOverlayRef = useRef<HTMLDivElement>(null);
  const stackDrawerRef = useRef<HTMLElement>(null);
  const bootedRef = useRef(false);
  const displayedScoreRef = useRef(0);
  const lastLogCountRef = useRef(0);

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

  const { contextSafe } = useGSAP({ scope: containerRef });

  const pulseButton = (target: EventTarget | null) => {
    contextSafe(() => {
      if (!(target instanceof HTMLElement) || prefersReducedMotion()) return;
      gsap.fromTo(
        target,
        { scale: 0.98 },
        { scale: 1, duration: 0.18, ease: "power3.out", overwrite: "auto" },
      );
    })();
  };

  const closeFinding = () => {
    contextSafe(() => {
      const overlay = findingOverlayRef.current;
      const drawer = findingDrawerRef.current;
      if (!overlay || !drawer || prefersReducedMotion()) {
        setOpenFinding(null);
        return;
      }
      gsap
        .timeline({
          defaults: { duration: 0.22, ease: "power3.out" },
          onComplete: () => setOpenFinding(null),
        })
        .to(drawer, { x: 28, opacity: 0 })
        .to(overlay, { opacity: 0 }, "<");
    })();
  };

  const closeStack = () => {
    contextSafe(() => {
      const overlay = stackOverlayRef.current;
      const drawer = stackDrawerRef.current;
      if (!overlay || !drawer || prefersReducedMotion()) {
        setStackOpen(false);
        return;
      }
      gsap
        .timeline({
          defaults: { duration: 0.22, ease: "power3.out" },
          onComplete: () => setStackOpen(false),
        })
        .to(drawer, { x: 28, opacity: 0 })
        .to(overlay, { opacity: 0 }, "<");
    })();
  };

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(
        {
          reduce: "(prefers-reduced-motion: reduce)",
          motion: "(prefers-reduced-motion: no-preference)",
        },
        (context) => {
          if (bootedRef.current || state.targets.length === 0) return;
          bootedRef.current = true;
          if (context.conditions?.reduce) return;
          const timeline = gsap.timeline({
            defaults: { duration: 0.45, ease: "power3.out" },
          });
          timeline
            .from(".topbar", { y: -8, opacity: 0, duration: 0.28 })
            .from(
              ".target-item",
              { y: 8, opacity: 0, stagger: 0.04, duration: 0.26 },
              "<0.06",
            )
            .from(".hero", { y: 10, opacity: 0, duration: 0.3 }, "<0.06")
            .from(
              ".step",
              { y: 6, opacity: 0, stagger: 0.035, duration: 0.22 },
              "<0.06",
            );
        },
      );
      return () => mm.revert();
    },
    { scope: containerRef, dependencies: [state.targets.length] },
  );

  useGSAP(
    () => {
      const arc = gaugeArcRef.current;
      const scoreNode = gaugeScoreRef.current;
      if (!arc || !scoreNode) return;
      const mm = gsap.matchMedia();
      mm.add(
        {
          reduce: "(prefers-reduced-motion: reduce)",
          motion: "(prefers-reduced-motion: no-preference)",
        },
        (context) => {
          const nextOffset = 100 - posture;
          const fromScore = displayedScoreRef.current;
          if (context.conditions?.reduce) {
            gsap.set(arc, { strokeDashoffset: nextOffset });
            scoreNode.textContent = String(posture);
            displayedScoreRef.current = posture;
            return;
          }
          scoreNode.textContent = String(Math.round(fromScore));
          const counter = { value: fromScore };
          const timeline = gsap.timeline({
            defaults: { duration: 0.45, ease: "power3.out" },
          });
          timeline
            .fromTo(
              arc,
              { strokeDashoffset: 100 - fromScore },
              { strokeDashoffset: nextOffset, duration: 0.55, overwrite: "auto" },
            )
            .to(
              counter,
              {
                value: posture,
                duration: 0.55,
                onUpdate: () => {
                  scoreNode.textContent = String(Math.round(counter.value));
                  displayedScoreRef.current = counter.value;
                },
                onComplete: () => {
                  displayedScoreRef.current = posture;
                },
              },
              "<",
            );
        },
      );
      return () => mm.revert();
    },
    { scope: containerRef, dependencies: [posture, selectedTarget, activeScan?.status] },
  );

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        const rows = gsap.utils.toArray<HTMLElement>(".findings tbody tr");
        if (rows.length === 0) return;
        gsap.fromTo(
          rows,
          { y: 10, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.32,
            stagger: 0.025,
            ease: "power3.out",
            overwrite: "auto",
          },
        );
      });
      return () => mm.revert();
    },
    {
      scope: containerRef,
      dependencies: [findings.map((finding) => finding.id).join("|"), activeScanId],
    },
  );

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        const steps = gsap.utils.toArray<HTMLElement>(
          '.step[data-state="done"], .step[data-state="active"]',
        );
        if (steps.length === 0) return;
        gsap.fromTo(
          steps,
          { y: 4, opacity: 0.45 },
          {
            y: 0,
            opacity: 1,
            duration: 0.28,
            stagger: 0.04,
            ease: "power3.out",
            overwrite: "auto",
          },
        );
      });
      return () => mm.revert();
    },
    { scope: containerRef, dependencies: [activeScan?.stage, busy] },
  );

  useGSAP(
    () => {
      const count = activeScan?.events.length ?? 0;
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        if (count <= lastLogCountRef.current) {
          lastLogCountRef.current = count;
          return;
        }
        const lines = gsap.utils.toArray<HTMLElement>(".terminal > div");
        const fresh = lines.slice(lastLogCountRef.current);
        lastLogCountRef.current = count;
        if (fresh.length === 0) return;
        gsap.from(fresh, {
          y: 6,
          opacity: 0,
          duration: 0.22,
          stagger: 0.03,
          ease: "power3.out",
          overwrite: "auto",
        });
      });
      if (prefersReducedMotion()) lastLogCountRef.current = count;
      return () => mm.revert();
    },
    { scope: containerRef, dependencies: [activeScan?.events.length, logOpen] },
  );

  useGSAP(
    () => {
      const sweep = sweepRef.current;
      if (!sweep) return;
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        if (!busy) {
          gsap.set(sweep, { rotation: 0, opacity: 1 });
          return;
        }
        gsap.to(sweep, {
          rotation: 360,
          duration: 1.35,
          ease: "none",
          repeat: -1,
          svgOrigin: "16 16",
        });
        gsap.to(sweep, {
          opacity: 0.45,
          duration: 0.42,
          yoyo: true,
          repeat: -1,
          ease: "power1.inOut",
        });
      });
      return () => mm.revert();
    },
    { scope: containerRef, dependencies: [busy] },
  );

  useGSAP(
    () => {
      if (!openFinding) return;
      const overlay = findingOverlayRef.current;
      const drawer = findingDrawerRef.current;
      if (!overlay || !drawer) return;
      const mm = gsap.matchMedia();
      mm.add(
        {
          reduce: "(prefers-reduced-motion: reduce)",
          motion: "(prefers-reduced-motion: no-preference)",
        },
        (context) => {
          if (context.conditions?.reduce) {
            gsap.set([overlay, drawer], { opacity: 1, x: 0 });
            return;
          }
          gsap
            .timeline({ defaults: { duration: 0.45, ease: "power3.out" } })
            .fromTo(overlay, { opacity: 0 }, { opacity: 1, duration: 0.2 })
            .fromTo(drawer, { x: 32, opacity: 0 }, { x: 0, opacity: 1 }, "<0.04");
        },
      );
      return () => mm.revert();
    },
    { scope: containerRef, dependencies: [openFinding?.id] },
  );

  useGSAP(
    () => {
      if (!stackOpen) return;
      const overlay = stackOverlayRef.current;
      const drawer = stackDrawerRef.current;
      if (!overlay || !drawer) return;
      const mm = gsap.matchMedia();
      mm.add(
        {
          reduce: "(prefers-reduced-motion: reduce)",
          motion: "(prefers-reduced-motion: no-preference)",
        },
        (context) => {
          if (context.conditions?.reduce) {
            gsap.set([overlay, drawer], { opacity: 1, x: 0 });
            return;
          }
          gsap
            .timeline({ defaults: { duration: 0.45, ease: "power3.out" } })
            .fromTo(overlay, { opacity: 0 }, { opacity: 1, duration: 0.2 })
            .fromTo(drawer, { x: 32, opacity: 0 }, { x: 0, opacity: 1 }, "<0.04");
        },
      );
      return () => mm.revert();
    },
    { scope: containerRef, dependencies: [stackOpen] },
  );

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (openFinding) closeFinding();
      if (stackOpen) closeStack();
      setAddOpen(false);
      setRailOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // closeFinding/closeStack are recreated each render and only read current refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openFinding, stackOpen]);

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
    <div className="shell" ref={containerRef}>
      <header className="topbar">
        <button
          type="button"
          className="btn mobile-only"
          onClick={() => setRailOpen(true)}
        >
          Scope
        </button>
        <div className="brand">
          <ScopeMark ref={sweepRef} live={busy} />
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
              aria-label={`${partner.name} ${partner.state}`}
              onClick={(event) => {
                pulseButton(event.currentTarget);
                setStackOpen(true);
              }}
            >
              <i />
              <span className="label">{partner.name}</span>
            </button>
          ))}
        </div>
        <div className="top-actions">
          <button
            type="button"
            className="btn"
            onClick={(event) => {
              pulseButton(event.currentTarget);
              void copyMarkdown();
            }}
          >
            Markdown
          </button>
          <button
            type="button"
            className="btn"
            onClick={(event) => {
              pulseButton(event.currentTarget);
              void exportJson();
            }}
          >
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
                onClick={(event) => {
                  pulseButton(event.currentTarget);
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
                  onClick={(event) => {
                    pulseButton(event.currentTarget);
                    void onLaunch({
                      targetId: selectedTarget,
                      modules,
                      authorized: launchAuthorized,
                    }).then((scanId) => {
                      if (scanId) setActiveScanId(scanId);
                    });
                  }}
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
                  ref={gaugeArcRef}
                  d="M24 84 A60 60 0 0 1 144 84"
                  fill="none"
                  stroke="#c8f542"
                  strokeWidth="10"
                  pathLength={100}
                  strokeDasharray="100 100"
                  strokeDashoffset={100 - posture}
                />
                <text
                  ref={gaugeScoreRef}
                  x="84"
                  y="72"
                  textAnchor="middle"
                  fill="#f3f1eb"
                  fontSize="24"
                  fontFamily="var(--font-jetbrains-mono), monospace"
                />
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
                onChange={(next) => {
                  setSeverity(next);
                }}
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
        <div className="overlay" ref={stackOverlayRef}>
          <button
            type="button"
            className="h-full flex-1"
            aria-label="Close stack telemetry"
            onClick={() => closeStack()}
            style={{ flex: 1, border: 0, background: "transparent" }}
          />
          <aside
            className="drawer"
            ref={stackDrawerRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="stack-title"
          >
            <div className="stage-kicker">
              <span id="stack-title">Stack telemetry</span>
              <button type="button" className="btn" onClick={() => closeStack()}>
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
        <div className="overlay" ref={findingOverlayRef}>
          <button
            type="button"
            aria-label="Close finding"
            onClick={() => closeFinding()}
            style={{ flex: 1, border: 0, background: "transparent" }}
          />
          <aside
            className="drawer"
            ref={findingDrawerRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="finding-title"
          >
            <div className="stage-kicker">
              <span className={`sev sev-${openFinding.severity}`}>{openFinding.severity}</span>
              <button type="button" className="btn" onClick={() => closeFinding()}>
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
