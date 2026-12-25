import { updateFindingStatus } from "@/lib/store";
import { TRIAGE_STATUSES, type TriageStatus } from "@/lib/types";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const body = (await request.json()) as { status?: TriageStatus };
  if (!body.status || !TRIAGE_STATUSES.includes(body.status)) {
    return Response.json({ error: "Invalid triage status." }, { status: 400 });
  }
  try {
    await updateFindingStatus(id, body.status);
    return Response.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not update finding.";
    console.error(`ScopePulse finding update fallback: ${message}`);
    return Response.json({ error: "Could not update finding." }, { status: 500 });
  }
}
