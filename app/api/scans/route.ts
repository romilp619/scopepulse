import { launchScan } from "@/lib/scan-engine";
import { beginScan, clientKey, endScan, takeRateLimit } from "@/lib/rate-limit";
import { listTargets } from "@/lib/store";
import type { ScanModule } from "@/lib/types";

const ALLOWED: ScanModule[] = ["passive", "anchor", "daytona"];

export async function POST(request: Request) {
  const key = clientKey(request);
  const limit = takeRateLimit(`scans:${key}`, 8, 10 * 60_000);
  if (!limit.ok) {
    return Response.json(
      { error: "Scan rate limit reached. Wait a few minutes." },
      { status: 429, headers: { "retry-after": String(limit.retryAfter) } },
    );
  }
  if (!beginScan(key)) {
    return Response.json(
      { error: "A scan is already running. Wait for it to finish." },
      { status: 409 },
    );
  }
  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    endScan(key);
  };
  try {
    const body = (await request.json()) as {
      targetId?: string;
      modules?: ScanModule[];
      authorized?: boolean;
    };
    if (!body.authorized) {
      release();
      return Response.json(
        { error: "Confirm authorized scope before launching a scan." },
        { status: 400 },
      );
    }
    const modules = (body.modules ?? ["passive"]).filter((item) =>
      ALLOWED.includes(item),
    );
    if (!modules.includes("passive")) modules.unshift("passive");
    const targets = await listTargets();
    const target = targets.find((item) => item.id === body.targetId);
    if (!target) {
      release();
      return Response.json({ error: "Target not found." }, { status: 404 });
    }
    if (!target.authorized) {
      release();
      return Response.json(
        { error: "Target is not marked as authorized." },
        { status: 400 },
      );
    }
    const scan = await launchScan({
      targetId: target.id,
      targetUrl: target.url,
      modules,
      onDone: release,
    });
    return Response.json({ scan });
  } catch (error) {
    release();
    return Response.json(
      {
        error: error instanceof Error ? error.message : "Could not launch scan.",
      },
      { status: 400 },
    );
  }
}
