import { currentRunMode, partnerStatuses } from "@/lib/partners";
import { getWorkbenchSnapshot } from "@/lib/store";
import { convexLive } from "@/lib/env";
import { SAMPLE_FINDINGS, SAMPLE_SCANS, SAMPLE_TARGETS } from "@/lib/seed-data";

export async function GET() {
  try {
    const snapshot = await getWorkbenchSnapshot();
    return Response.json({
      mode: currentRunMode(),
      convexLive: convexLive(),
      partners: partnerStatuses(),
      ...snapshot,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown error";
    console.error(`ScopePulse /api/state fallback: ${message}`);
    return Response.json({
      mode: currentRunMode(),
      convexLive: false,
      partners: partnerStatuses(),
      targets: SAMPLE_TARGETS,
      scans: SAMPLE_SCANS,
      findings: SAMPLE_FINDINGS,
    });
  }
}
