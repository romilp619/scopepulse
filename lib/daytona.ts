import { Daytona } from "@daytona/sdk";
import { daytonaApiKey, daytonaApiUrl } from "./env";
import { assertPublicHttpUrl } from "./ssrf";
import type { FindingDraft } from "./types";

const AUDIT_SCRIPT = `
const target = process.env.TARGET_URL;
if (!target) {
  console.log(JSON.stringify({ error: "TARGET_URL missing" }));
  process.exit(1);
}
const findings = [];
const log = [];
async function main() {
  const res = await fetch(target, { redirect: "manual", headers: { "user-agent": "ScopePulse-DaytonaAudit/1.0" } });
  log.push("sandbox fetch " + target + " -> " + res.status);
  const hsts = res.headers.get("strict-transport-security");
  const csp = res.headers.get("content-security-policy");
  const server = res.headers.get("server");
  if (!hsts) findings.push({ severity: "High", category: "Headers", title: "Sandbox: missing HSTS", summary: "Isolated sandbox fetch did not observe HSTS.", evidence: "Strict-Transport-Security absent", affected: target + "  Strict-Transport-Security", remediation: "Strict-Transport-Security: max-age=31536000; includeSubDomains", source: "daytona", simulated: false });
  if (!csp) findings.push({ severity: "Medium", category: "CSP", title: "Sandbox: missing CSP", summary: "Isolated sandbox fetch did not observe a CSP.", evidence: "Content-Security-Policy absent", affected: target + "  Content-Security-Policy", remediation: "Content-Security-Policy: default-src 'self'", source: "daytona", simulated: false });
  if (server) findings.push({ severity: "Info", category: "Headers", title: "Sandbox: server banner", summary: "Sandbox observed a Server header.", evidence: "Server: " + server, affected: target + "  Server", remediation: "Remove or genericize the Server header.", source: "daytona", simulated: false });
  try {
    const wellKnown = new URL("/.well-known/security.txt", target).toString();
    const st = await fetch(wellKnown, { redirect: "manual" });
    log.push("sandbox security.txt -> " + st.status);
    if (st.status >= 400) findings.push({ severity: "Info", category: "Exposed Endpoints", title: "Sandbox: security.txt missing", summary: "Sandbox could not retrieve security.txt.", evidence: "HTTP " + st.status, affected: wellKnown, remediation: "Publish /.well-known/security.txt", source: "daytona", simulated: false });
  } catch (err) {
    log.push("sandbox security.txt error");
  }
  console.log(JSON.stringify({ findings, log }));
}
main().catch((err) => {
  console.log(JSON.stringify({ error: String(err) }));
  process.exit(1);
});
`;

export function daytonaConfigured(): boolean {
  return daytonaApiKey() !== "";
}

export async function runDaytonaAudit(rawUrl: string): Promise<{
  findings: FindingDraft[];
  log: string[];
  sandboxId: string;
}> {
  const url = await assertPublicHttpUrl(rawUrl);
  const apiKey = daytonaApiKey();
  if (!apiKey) {
    throw new Error("DAYTONA_API_KEY is not configured.");
  }
  const apiUrl = daytonaApiUrl();
  const daytona = new Daytona({
    apiKey,
    ...(apiUrl ? { apiUrl } : {}),
  });
  const log: string[] = [];
  let sandboxId = "";
  try {
    const sandbox = await daytona.v2.create({
      env: { TARGET_URL: url.toString() },
      waitSeconds: 90,
    });
    sandboxId = sandbox.id;
    log.push(`Daytona sandbox ${sandboxId} started`);
    if (sandbox.state !== "started") {
      await sandbox.wait();
    }
    const result = await sandbox.exec(
      { argv: ["node", "-e", AUDIT_SCRIPT] },
      {
        env: { TARGET_URL: url.toString() },
        executionTimeoutSeconds: 40,
      },
    );
    log.push(`Daytona exec exit ${result.exitCode ?? "unknown"}`);
    const output = (result.stdout || result.output || "").trim();
    const parsed = JSON.parse(output.split("\n").filter(Boolean).at(-1) || "{}") as {
      findings?: FindingDraft[];
      log?: string[];
      error?: string;
    };
    if (parsed.error) throw new Error(parsed.error);
    if (parsed.log) log.push(...parsed.log);
    return {
      findings: parsed.findings ?? [],
      log,
      sandboxId,
    };
  } finally {
    if (sandboxId) {
      try {
        await daytona.v2.delete(sandboxId);
        log.push(`Daytona sandbox ${sandboxId} deleted`);
      } catch {
        log.push(`Daytona sandbox ${sandboxId} delete requested`);
      }
    }
    await daytona.close().catch(() => undefined);
  }
}
