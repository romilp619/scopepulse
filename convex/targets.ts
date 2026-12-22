import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";

export const list = internalQuery({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query("targets").collect();
    return rows.sort((a, b) => b.createdAt - a.createdAt);
  },
});

export const add = internalMutation({
  args: {
    url: v.string(),
    label: v.string(),
    authorized: v.boolean(),
  },
  handler: async (ctx, args) => {
    if (!args.authorized) {
      throw new Error("Authorized scope confirmation is required.");
    }
    const existing = await ctx.db
      .query("targets")
      .withIndex("by_url", (q) => q.eq("url", args.url))
      .unique();
    if (existing) return existing._id;
    return await ctx.db.insert("targets", {
      url: args.url,
      label: args.label,
      authorized: true,
      sample: false,
      createdAt: Date.now(),
    });
  },
});
