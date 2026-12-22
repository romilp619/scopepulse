# ScopePulse

**Real-Time Authorized AppSec Recon & Sandbox Workbench**

ScopePulse is a field-console style workbench for defensive security checks on websites you own or are authorized to assess. It runs live passive HTTP, header, cookie, TLS, and `security.txt` checks, adds Daytona sandbox audits and Anchor Browser DOM inspection, then streams every finding into a triage board where you can confirm, mitigate, or dismiss issues and export a report.

- **Live demo:** https://scopepulse.apps.grok.bot
- **Build Break log:** [hackathon.md](hackathon.md)
- **Repository:** https://github.com/romilp619/scopepulse

> ScopePulse only tests targets you confirm are in authorized scope. The **Run Recon** button stays disabled until the **Authorized scope** switch is armed.

## Demo screenshots

| Desktop field console | Evidence drawer |
| --- | --- |
| ![ScopePulse desktop console showing the Scope Rail, Posture Load gauge, live pipeline log, and findings triage board for example.com](docs/screenshots/desktop-console.png) | ![Evidence drawer for the Missing Strict-Transport-Security finding with evidence, remediation, triage status buttons, Copy Markdown, and Export JSON](docs/screenshots/evidence-drawer.png) |
| Scope Rail, target controls, Posture Load gauge, 5-stage live pipeline, and the full-width Findings Triage board. | Finding detail with raw evidence, copy-ready remediation, triage status, and per-finding export. |

<p align="center">
  <img src="docs/screenshots/mobile-console.png" alt="ScopePulse mobile console with the Scope button, partner status dots, Posture Load gauge, pipeline, and findings" width="360" />
</p>

<p align="center"><em>Mobile layout: the Scope Rail opens from the <strong>Scope</strong> button, and the console stacks into a single column.</em></p>

## How to Use ScopePulse

1. **Pick or add a target in the Scope Rail.** Select a sample target (for example *IANA Example Domain*, `https://example.com`) from the **Scope rail** on the left. To test your own site, click **+ Add target**, enter the **Target URL** and a **Label**, tick **I confirm this target is in authorized scope**, and click **Add target**. On mobile, open the rail with the **Scope** button.
2. **Confirm authorization and choose modules.** Under the target, **Passive** is always on. Toggle **Anchor** (Anchor Browser DOM, script, CSP, and console inspection) and **Daytona** (isolated sandbox audit) as needed. Then turn on the **Authorized scope** switch. Until it is on, the console shows *Arm authorized scope before running recon.*
3. **Launch recon.** Click **Run Recon**. The **Live pipeline** moves through five stages: **Queued** (live passive HTTP security checks run here) → **Anchor Browser Recon** → **Daytona Sandbox Audit** → **Findings Triage** → **Complete**. The timestamped log shows each step and which partner produced it. The **Posture Load** gauge animates to the target's score. Earlier runs for the target appear as tabs above the pipeline. The partner status dots in the top bar (`Convex · Daytona · Anchor Browser · Sentry`) show which integrations are live.
4. **Filter and triage findings.** In **Findings triage**, search by text and use the segmented pills to filter by severity (**Critical, High, Medium, Low, Info**), status (**Open, Confirmed, Mitigated, False Positive**), or category (**Headers, CORS, CSP, Cookies, Client-Side, Exposed Endpoints, TLS**). Each row shows its severity, status, category, and source (**Live** or **Simulated**). Simulated results only appear when a partner key is not configured, and they are always labeled.
5. **Inspect a finding in the Evidence Drawer.** Click a row to open the drawer. It shows the summary, the affected URL or header, the raw **Evidence**, and a **Remediation** snippet. Set the **Triage status** to **Open**, **Confirmed**, **Mitigated**, or **False Positive**. The change is saved and stays after a reload.
6. **Export the report.** Use **Markdown** in the top bar to copy a Markdown report to the clipboard, or **Export JSON** to download the findings as JSON. The drawer has **Copy Markdown** and **Export JSON** buttons for a single finding.

## Partner Integrations

| Partner | What it does in ScopePulse | Checked-in files |
| --- | --- | --- |
| **Convex** | Backend for targets, scans, findings, and partner telemetry. Includes the schema with indexes, internal queries, mutations, actions, a seed function, and an HTTP `/health` route. The app server calls Convex; if Convex is not configured, a built-in fallback store keeps the app working. | `convex/schema.ts`, `convex/targets.ts`, `convex/scans.ts`, `convex/findings.ts`, `convex/actions.ts`, `convex/http.ts`, `convex/seed.ts`, `convex/_generated/`, `convex.json`, `lib/store.ts`, `lib/env.ts` |
| **Daytona** | Creates an isolated sandbox, runs a read-only header and `security.txt` audit against the target, parses the JSON findings, and tears the sandbox down. Results are labeled simulated when no key is set. | `lib/daytona.ts`, `lib/scan-engine.ts`, `lib/partners.ts` |
| **Anchor Browser** | Opens a cloud browser session and uses CDP to inspect the rendered DOM, scripts, CSP, mixed content, and console errors, then deletes the session. Results are labeled simulated when no key is set. | `lib/anchor.ts`, `lib/scan-engine.ts`, `lib/partners.ts` |
| **Sentry** | Initializes the Next.js and React SDKs on the server, edge, and client, reports errors through the global error boundary, and records scan breadcrumbs and spans. | `instrumentation.ts`, `instrumentation-client.ts`, `sentry.server.config.ts`, `sentry.edge.config.ts`, `sentry.config.ts`, `app/providers.tsx`, `app/global-error.tsx`, `lib/scan-engine.ts` |

Motion and transitions (boot sequence, gauge, radar, findings stagger, drawers) use **GSAP** with `@gsap/react` and respect `prefers-reduced-motion` (`components/Workbench.tsx`, `components/ScopeMark.tsx`).

### Safety controls

- Target URLs are validated, and passive HTTP and TLS checks are pinned to the addresses resolved during validation to block SSRF (`lib/ssrf.ts`, `lib/passive.ts`).
- Scans are rate-limited and scan slots are held until each run finishes (`lib/rate-limit.ts`, `app/api/scans/route.ts`).
- Convex access stays server-side; the browser talks only to the app's own API routes (`app/api/`).

## Local Setup

Requires Node.js 20+.

```bash
git clone https://github.com/romilp619/scopepulse.git
cd scopepulse
npm install
cp .env.example .env.local   # optional: fill in partner keys
npm run dev
```

Open http://localhost:3000. Sample targets and findings load automatically, and live passive checks work without any partner keys.

Environment variables (names only, see `.env.example`; never commit real values):

| Variable | Purpose |
| --- | --- |
| `CONVEX_URL` | Server-only Convex deployment URL. If unset, the fallback store is used. |
| `CONVEX_DEPLOY_KEY` | Server-only Convex admin key for calling internal functions. |
| `DAYTONA_API_KEY` | Enables live Daytona sandbox audits. |
| `DAYTONA_API_URL` | Optional custom Daytona API endpoint. |
| `ANCHOR_API_KEY` / `ANCHORBROWSER_API_KEY` | Enables live Anchor Browser sessions (either name works). |
| `SENTRY_DSN` / `NEXT_PUBLIC_SENTRY_DSN` / `VITE_SENTRY_DSN` | Enables Sentry monitoring. |
| `DATABASE_URL` / `DATABASE_URL_UNPOOLED` | Postgres connection for the published app's persistent store (`lib/db.ts`, `scripts/migrate.mjs`). Locally, an embedded PGlite database is used. |

Production build: `npm run build && npm start`.

## Tech stack

Next.js 16, React 19, TypeScript, Tailwind CSS 4, GSAP, Convex, Daytona SDK, Playwright Core (Anchor Browser CDP), Sentry, PostgreSQL / PGlite.

