import { getScan, listFindings } from "@/lib/store";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  try {
    const scan = await getScan(id);
    if (!scan) return Response.json({ error: "Scan not found." }, { status: 404 });
    const findings = await listFindings(id);
    return Response.json({ scan, findings });
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown error";
    console.error(`ScopePulse scan lookup fallback: ${message}`);
    return Response.json({ error: "Scan not found." }, { status: 404 });
  }
}
