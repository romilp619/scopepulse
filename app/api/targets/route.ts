import { assertPublicHttpUrl, TargetUrlError } from "@/lib/ssrf";
import { addTarget } from "@/lib/store";
import { clientKey, takeRateLimit } from "@/lib/rate-limit";

export async function POST(request: Request) {
  const limit = takeRateLimit(`targets:${clientKey(request)}`, 20, 10 * 60_000);
  if (!limit.ok) {
    return Response.json(
      { error: "Too many target submissions. Try again shortly." },
      { status: 429, headers: { "retry-after": String(limit.retryAfter) } },
    );
  }
  const body = (await request.json()) as {
    url?: string;
    label?: string;
    authorized?: boolean;
  };
  if (!body.authorized) {
    return Response.json(
      { error: "Confirm you are authorized to test this target." },
      { status: 400 },
    );
  }
  try {
    const url = await assertPublicHttpUrl(body.url ?? "");
    const target = await addTarget(
      url.toString().replace(/\/$/, "") === url.origin
        ? url.origin
        : url.toString(),
      (body.label ?? url.hostname).slice(0, 80),
    );
    return Response.json({ target });
  } catch (error) {
    const message =
      error instanceof TargetUrlError
        ? error.message
        : error instanceof Error
          ? error.message
          : "Could not add target.";
    return Response.json({ error: message }, { status: 400 });
  }
}
