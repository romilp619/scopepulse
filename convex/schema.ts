import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

const severity = v.union(
  v.literal("Critical"),
  v.literal("High"),
  v.literal("Medium"),
  v.literal("Low"),
  v.literal("Info"),
);

const category = v.union(
  v.literal("Headers"),
  v.literal("CORS"),
  v.literal("CSP"),
  v.literal("Cookies"),
  v.literal("Client-Side"),
  v.literal("Exposed Endpoints"),
  v.literal("TLS"),
);

const triage = v.union(
  v.literal("Open"),
  v.literal("Confirmed"),
  v.literal("Mitigated"),
  v.literal("False Positive"),
);

const scanModule = v.union(
  v.literal("passive"),
  v.literal("anchor"),
  v.literal("daytona"),
);

const scanStage = v.union(
  v.literal("Queued"),
  v.literal("Anchor Browser Recon"),
  v.literal("Daytona Sandbox Audit"),
  v.literal("Findings Triage"),
  v.literal("Complete"),
);

export default defineSchema({
  targets: defineTable({
    url: v.string(),
    label: v.string(),
    authorized: v.boolean(),
    sample: v.boolean(),
    createdAt: v.number(),
  }).index("by_url", ["url"]),

  scans: defineTable({
    targetId: v.id("targets"),
    targetUrl: v.string(),
    status: v.union(
      v.literal("queued"),
      v.literal("running"),
      v.literal("complete"),
      v.literal("failed"),
    ),
    stage: scanStage,
    modules: v.array(scanModule),
    mode: v.union(
      v.literal("sample"),
      v.literal("passive"),
      v.literal("mixed"),
      v.literal("live"),
    ),
    events: v.array(
      v.object({
        at: v.number(),
        stage: v.string(),
        message: v.string(),
        partner: v.optional(v.string()),
      }),
    ),
    startedAt: v.number(),
    completedAt: v.optional(v.number()),
    error: v.optional(v.string()),
  })
    .index("by_target", ["targetId"])
    .index("by_started", ["startedAt"]),

  findings: defineTable({
    scanId: v.id("scans"),
    targetId: v.id("targets"),
    targetUrl: v.string(),
    severity,
    category,
    title: v.string(),
    summary: v.string(),
    evidence: v.string(),
    affected: v.string(),
    remediation: v.string(),
    status: triage,
    source: v.union(
      v.literal("passive"),
      v.literal("anchor"),
      v.literal("daytona"),
      v.literal("sample"),
    ),
    simulated: v.boolean(),
    createdAt: v.number(),
  })
    .index("by_scan", ["scanId"])
    .index("by_status", ["status"])
    .index("by_severity", ["severity"]),

  partnerTelemetry: defineTable({
    scanId: v.optional(v.id("scans")),
    partner: v.string(),
    status: v.string(),
    detail: v.string(),
    at: v.number(),
  }).index("by_partner", ["partner"]),
});
