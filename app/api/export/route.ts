import { listFindings, listScans, listTargets } from "@/lib/store";

function toMarkdown(
  findings: Awaited<ReturnType<typeof listFindings>>,
): string {
  const lines = [
    "# ScopePulse findings report",
    "",
    `Generated: ${new Date().toISOString()}`,
    "",
  ];
  for (const finding of findings) {
    lines.push(`## ${finding.severity}: ${finding.title}`);
    lines.push(`- Target: ${finding.targetUrl}`);
    lines.push(`- Category: ${finding.category}`);
    lines.push(`- Status: ${finding.status}`);
    lines.push(`- Source: ${finding.source}${finding.simulated ? " (simulated)" : ""}`);
    lines.push(`- Affected: ${finding.affected}`);
    lines.push("");
    lines.push(finding.summary);
    lines.push("");
    lines.push("Evidence:");
    lines.push("```");
    lines.push(finding.evidence);
    lines.push("```");
    lines.push("");
    lines.push("Remediation:");
    lines.push("```");
    lines.push(finding.remediation);
    lines.push("```");
    lines.push("");
  }
  return lines.join("\n");
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const format = url.searchParams.get("format") ?? "json";
  const scanId = url.searchParams.get("scanId") ?? undefined;
  let targets: Awaited<ReturnType<typeof listTargets>> = [];
  let scans: Awaited<ReturnType<typeof listScans>> = [];
  let findings: Awaited<ReturnType<typeof listFindings>> = [];
  try {
    [targets, scans, findings] = await Promise.all([
      listTargets(),
      listScans(),
      listFindings(scanId),
    ]);
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown error";
    console.error(`ScopePulse export fallback: ${message}`);
  }
  if (format === "markdown") {
    return new Response(toMarkdown(findings), {
      headers: {
        "content-type": "text/markdown; charset=utf-8",
        "content-disposition": "attachment; filename=scopepulse-report.md",
      },
    });
  }
  return Response.json({ targets, scans, findings });
}
