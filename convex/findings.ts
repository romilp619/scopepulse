import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";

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

export const list = internalQuery({
  args: {
    scanId: v.optional(v.id("scans")),
  },
  handler: async (ctx, args) => {
    if (args.scanId) {
      return await ctx.db
        .query("findings")
        .withIndex("by_scan", (q) => q.eq("scanId", args.scanId!))
        .collect();
    }
    return await ctx.db.query("findings").collect();
  },
});

export const insertMany = internalMutation({
  args: {
    scanId: v.id("scans"),
    findings: v.array(
      v.object({
        severity,
        category,
        title: v.string(),
        summary: v.string(),
        evidence: v.string(),
        affected: v.string(),
        remediation: v.string(),
        source: v.union(
          v.literal("passive"),
          v.literal("anchor"),
          v.literal("daytona"),
          v.literal("sample"),
        ),
        simulated: v.boolean(),
      }),
    ),
  },
  handler: async (ctx, args) => {
    const scan = await ctx.db.get(args.scanId);
    if (!scan) throw new Error("Scan not found.");
    const ids = [];
    for (const finding of args.findings) {
      ids.push(
        await ctx.db.insert("findings", {
          scanId: args.scanId,
          targetId: scan.targetId,
          targetUrl: scan.targetUrl,
          status: "Open",
          createdAt: Date.now(),
          ...finding,
        }),
      );
    }
    return ids;
  },
});

export const updateStatus = internalMutation({
  args: {
    findingId: v.id("findings"),
    status: triage,
  },
  handler: async (ctx, args) => {
    const finding = await ctx.db.get(args.findingId);
    if (!finding) throw new Error("Finding not found.");
    await ctx.db.patch(args.findingId, { status: args.status });
  },
});
