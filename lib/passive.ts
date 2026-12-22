import { connect as tlsConnect } from "node:tls";
import { fetchPublic, assertPublicHttpUrl } from "./ssrf";
import type { FindingDraft } from "./types";

function header(headers: Headers, name: string): string {
  return headers.get(name) ?? "";
}

function cookieFindings(url: string, headers: Headers): FindingDraft[] {
  const cookies =
    typeof headers.getSetCookie === "function" ? headers.getSetCookie() : [];
  const findings: FindingDraft[] = [];
  for (const cookie of cookies) {
    const lower = cookie.toLowerCase();
    const name = cookie.split("=")[0] ?? "cookie";
    if (!lower.includes("secure")) {
      findings.push({
        severity: "Medium",
        category: "Cookies",
        title: `Cookie ${name} missing Secure`,
        summary: "A Set-Cookie header was issued without the Secure flag.",
        evidence: cookie,
        affected: `${url}  Set-Cookie`,
        remediation: `${name}=...; Secure; HttpOnly; SameSite=Lax`,
        source: "passive",
        simulated: false,
      });
    }
    if (!lower.includes("httponly")) {
      findings.push({
        severity: "Medium",
        category: "Cookies",
        title: `Cookie ${name} missing HttpOnly`,
        summary: "A Set-Cookie header was issued without HttpOnly.",
        evidence: cookie,
        affected: `${url}  Set-Cookie`,
        remediation: `${name}=...; Secure; HttpOnly; SameSite=Lax`,
        source: "passive",
        simulated: false,
      });
    }
    if (!lower.includes("samesite")) {
      findings.push({
        severity: "Low",
        category: "Cookies",
        title: `Cookie ${name} missing SameSite`,
        summary: "A Set-Cookie header was issued without SameSite.",
        evidence: cookie,
        affected: `${url}  Set-Cookie`,
        remediation: `${name}=...; Secure; HttpOnly; SameSite=Lax`,
        source: "passive",
        simulated: false,
      });
    }
  }
  return findings;
}

async function inspectTls(hostname: string): Promise<FindingDraft[]> {
  return await new Promise((resolve) => {
    const socket = tlsConnect(
      {
        host: hostname,
        port: 443,
        servername: hostname,
        timeout: 6000,
      },
      () => {
        const findings: FindingDraft[] = [];
        const protocol = socket.getProtocol() ?? "unknown";
        const cert = socket.getPeerCertificate();
        if (protocol === "TLSv1" || protocol === "TLSv1.1") {
          findings.push({
            severity: "High",
            category: "TLS",
            title: `Deprecated TLS protocol ${protocol}`,
            summary: "The target negotiated a deprecated TLS version.",
            evidence: `Negotiated protocol: ${protocol}`,
            affected: `${hostname}:443`,
            remediation: "Disable TLS 1.0 and TLS 1.1. Prefer TLS 1.2+.",
            source: "passive",
            simulated: false,
          });
        }
        if (cert && cert.valid_to) {
          const expires = Date.parse(cert.valid_to);
          if (!Number.isNaN(expires) && expires < Date.now()) {
            findings.push({
              severity: "Critical",
              category: "TLS",
              title: "TLS certificate expired",
              summary: "The presented certificate is past its validity window.",
              evidence: `valid_to=${cert.valid_to}; subject=${cert.subject?.CN ?? "unknown"}`,
              affected: `${hostname}:443`,
              remediation: "Renew the certificate and automate rotation.",
              source: "passive",
              simulated: false,
            });
          } else if (
            !Number.isNaN(expires) &&
            expires - Date.now() < 14 * 24 * 60 * 60 * 1000
          ) {
            findings.push({
              severity: "Medium",
              category: "TLS",
              title: "TLS certificate expires soon",
              summary: "The certificate expires in less than 14 days.",
              evidence: `valid_to=${cert.valid_to}`,
              affected: `${hostname}:443`,
              remediation: "Renew the certificate before it expires.",
              source: "passive",
              simulated: false,
            });
          }
        }
        socket.end();
        resolve(findings);
      },
    );
    socket.on("error", () => resolve([]));
    socket.on("timeout", () => {
      socket.destroy();
      resolve([]);
    });
  });
}

export async function runPassiveCheck(rawUrl: string): Promise<{
  findings: FindingDraft[];
  log: string[];
  status: number;
  finalUrl: string;
}> {
  const url = await assertPublicHttpUrl(rawUrl);
  const log: string[] = [];
  const { response, finalUrl } = await fetchPublic(url.toString());
  log.push(`Fetched ${finalUrl} → HTTP ${response.status}`);

  const findings: FindingDraft[] = [];
  const headers = response.headers;
  const hsts = header(headers, "strict-transport-security");
  const csp = header(headers, "content-security-policy");
  const xfo = header(headers, "x-frame-options");
  const referrer = header(headers, "referrer-policy");
  const permissions = header(headers, "permissions-policy");
  const acao = header(headers, "access-control-allow-origin");
  const server = header(headers, "server");
  const powered = header(headers, "x-powered-by");

  if (url.protocol === "https:" && !hsts) {
    findings.push({
      severity: "High",
      category: "Headers",
      title: "Missing Strict-Transport-Security",
      summary: "HTTPS responses do not advertise HSTS.",
      evidence: "Strict-Transport-Security header was absent.",
      affected: `${finalUrl}  Strict-Transport-Security`,
      remediation:
        "Strict-Transport-Security: max-age=31536000; includeSubDomains; preload",
      source: "passive",
      simulated: false,
    });
  } else if (hsts) {
    log.push(`HSTS: ${hsts}`);
  }

  if (!csp) {
    findings.push({
      severity: "Medium",
      category: "CSP",
      title: "No Content-Security-Policy header",
      summary: "The response does not send a Content-Security-Policy.",
      evidence: "Content-Security-Policy header was absent.",
      affected: `${finalUrl}  Content-Security-Policy`,
      remediation:
        "Content-Security-Policy: default-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
      source: "passive",
      simulated: false,
    });
  } else {
    log.push(`CSP: ${csp.slice(0, 180)}`);
    if (!/frame-ancestors/i.test(csp) && !xfo) {
      findings.push({
        severity: "Medium",
        category: "Headers",
        title: "Clickjacking defenses missing",
        summary: "Neither X-Frame-Options nor CSP frame-ancestors is set.",
        evidence: `CSP=${csp}; X-Frame-Options=${xfo || "(absent)"}`,
        affected: `${finalUrl}  X-Frame-Options`,
        remediation:
          "X-Frame-Options: DENY\nContent-Security-Policy: frame-ancestors 'none'",
        source: "passive",
        simulated: false,
      });
    }
  }

  if (!xfo && !/frame-ancestors/i.test(csp)) {
    if (!findings.some((item) => item.title === "Clickjacking defenses missing")) {
      findings.push({
        severity: "Medium",
        category: "Headers",
        title: "Clickjacking defenses missing",
        summary: "Neither X-Frame-Options nor CSP frame-ancestors is set.",
        evidence: "X-Frame-Options header was absent.",
        affected: `${finalUrl}  X-Frame-Options`,
        remediation: "X-Frame-Options: DENY",
        source: "passive",
        simulated: false,
      });
    }
  }

  if (!referrer) {
    findings.push({
      severity: "Low",
      category: "Headers",
      title: "Missing Referrer-Policy",
      summary: "The response does not set Referrer-Policy.",
      evidence: "Referrer-Policy header was absent.",
      affected: `${finalUrl}  Referrer-Policy`,
      remediation: "Referrer-Policy: strict-origin-when-cross-origin",
      source: "passive",
      simulated: false,
    });
  }

  if (!permissions) {
    findings.push({
      severity: "Low",
      category: "Headers",
      title: "Missing Permissions-Policy",
      summary: "The response does not set Permissions-Policy.",
      evidence: "Permissions-Policy header was absent.",
      affected: `${finalUrl}  Permissions-Policy`,
      remediation:
        "Permissions-Policy: camera=(), microphone=(), geolocation=()",
      source: "passive",
      simulated: false,
    });
  }

  if (acao === "*") {
    findings.push({
      severity: "Medium",
      category: "CORS",
      title: "Wildcard Access-Control-Allow-Origin",
      summary: "The target reflects Access-Control-Allow-Origin: *.",
      evidence: `Access-Control-Allow-Origin: ${acao}`,
      affected: `${finalUrl}  Access-Control-Allow-Origin`,
      remediation:
        "Restrict Access-Control-Allow-Origin to trusted origins. Never combine * with credentials.",
      source: "passive",
      simulated: false,
    });
  }

  if (server) {
    findings.push({
      severity: "Info",
      category: "Headers",
      title: "Server banner disclosed",
      summary: "The Server header reveals implementation details.",
      evidence: `Server: ${server}`,
      affected: `${finalUrl}  Server`,
      remediation: "Remove or genericize the Server header.",
      source: "passive",
      simulated: false,
    });
  }
  if (powered) {
    findings.push({
      severity: "Info",
      category: "Headers",
      title: "X-Powered-By disclosed",
      summary: "The X-Powered-By header reveals the application stack.",
      evidence: `X-Powered-By: ${powered}`,
      affected: `${finalUrl}  X-Powered-By`,
      remediation: "Disable the X-Powered-By header.",
      source: "passive",
      simulated: false,
    });
  }

  findings.push(...cookieFindings(finalUrl, headers));

  try {
    const securityTxt = new URL("/.well-known/security.txt", finalUrl).toString();
    const probe = await fetchPublic(securityTxt);
    log.push(
      `security.txt ${probe.finalUrl} → HTTP ${probe.response.status}`,
    );
    if (probe.response.status >= 400) {
      findings.push({
        severity: "Info",
        category: "Exposed Endpoints",
        title: "security.txt not published",
        summary:
          "No /.well-known/security.txt was found for vulnerability disclosure.",
        evidence: `GET ${probe.finalUrl} → HTTP ${probe.response.status}`,
        affected: probe.finalUrl,
        remediation:
          "Publish /.well-known/security.txt with Contact, Expires, and Policy fields.",
        source: "passive",
        simulated: false,
      });
    }
  } catch (error) {
    log.push(
      `security.txt check skipped: ${error instanceof Error ? error.message : "error"}`,
    );
  }

  if (url.protocol === "https:") {
    findings.push(...(await inspectTls(url.hostname)));
  }

  if (findings.length === 0) {
    findings.push({
      severity: "Info",
      category: "Headers",
      title: "Passive header check completed",
      summary: "No missing baseline headers were observed on this response.",
      evidence: `HTTP ${response.status} from ${finalUrl}`,
      affected: finalUrl,
      remediation: "Keep monitoring header drift after deploys.",
      source: "passive",
      simulated: false,
    });
  }

  return { findings, log, status: response.status, finalUrl };
}
