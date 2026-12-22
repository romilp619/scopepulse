import { currentRunMode, partnerStatuses } from "@/lib/partners";
import { getWorkbenchSnapshot } from "@/lib/store";
import { convexUrl } from "@/lib/env";

export async function GET() {
  const snapshot = await getWorkbenchSnapshot();
  return Response.json({
    mode: currentRunMode(),
    convexLive: convexUrl() !== "",
    partners: partnerStatuses(),
    ...snapshot,
  });
}
