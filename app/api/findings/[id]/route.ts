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
  await updateFindingStatus(id, body.status);
  return Response.json({ ok: true });
}
