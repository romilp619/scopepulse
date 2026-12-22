import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";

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

export const list = internalQuery({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query("scans").withIndex("by_started").collect();
    return rows.sort((a, b) => b.startedAt - a.startedAt);
  },
});

export const get = internalQuery({
  args: { scanId: v.id("scans") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.scanId);
  },
});

export const create = internalMutation({
  args: {
    targetId: v.id("targets"),
    modules: v.array(scanModule),
    mode: v.union(
      v.literal("sample"),
      v.literal("passive"),
      v.literal("mixed"),
      v.literal("live"),
    ),
  },
  handler: async (ctx, args) => {
    const target = await ctx.db.get(args.targetId);
    if (!target) throw new Error("Target not found.");
    if (!target.authorized) {
      throw new Error("Target is not marked as authorized.");
    }
    return await ctx.db.insert("scans", {
      targetId: args.targetId,
      targetUrl: target.url,
      status: "queued",
      stage: "Queued",
      modules: args.modules,
      mode: args.mode,
      events: [
        {
          at: Date.now(),
          stage: "Queued",
          message: "Scan queued for authorized target.",
          partner: "convex",
        },
      ],
      startedAt: Date.now(),
    });
  },
});

export const appendEvent = internalMutation({
  args: {
    scanId: v.id("scans"),
    stage: scanStage,
    status: v.union(
      v.literal("queued"),
      v.literal("running"),
      v.literal("complete"),
      v.literal("failed"),
    ),
    message: v.string(),
    partner: v.optional(v.string()),
    error: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const scan = await ctx.db.get(args.scanId);
    if (!scan) throw new Error("Scan not found.");
    const events = [
      ...scan.events,
      {
        at: Date.now(),
        stage: args.stage,
        message: args.message,
        partner: args.partner,
      },
    ];
    await ctx.db.patch(args.scanId, {
      stage: args.stage,
      status: args.status,
      events,
      error: args.error,
      completedAt:
        args.status === "complete" || args.status === "failed"
          ? Date.now()
          : scan.completedAt,
    });
  },
});
