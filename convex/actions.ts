import { internalAction } from "./_generated/server";

export const partnerStatus = internalAction({
  args: {},
  handler: async () => {
    return {
      convex: "server-authenticated backend ready",
      checkedAt: Date.now(),
    };
  },
});
