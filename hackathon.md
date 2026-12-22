# Hackathon log

- **Project:** ScopePulse
- **Event:** Build Break
- **What it does:** Real-time authorized AppSec workbench for passive web checks, sandbox and browser recon, and collaborative findings triage.
- **Live app:** https://scopepulse.apps.grok.bot
- **Repo:** https://github.com/romilp619/scopepulse
- **Frontend:** Other
- **Convex deployment:** not deployed
- **Components:** none
- **Partner stack:** convex, daytona, sentry, anchorbrowser
- **Convex features:** schema, indexes, internal queries, internal mutations, internal actions, HTTP actions
- **Auth:** none
- **AI models:** none
- **Started:** 2026-12-22T12:09:34Z
- **Last updated:** 2026-12-22T14:25:00Z

## Partner evidence

- **Convex:** schema, indexes, internal queries, mutations, actions, HTTP health route, and seed data (`convex/schema.ts`, `convex/targets.ts`, `convex/scans.ts`, `convex/findings.ts`, `convex/actions.ts`, `convex/http.ts`, `convex/seed.ts`, `lib/store.ts`)
- **Daytona:** isolated sandbox create, read-only audit exec, JSON findings parse, and teardown (`lib/daytona.ts`, `lib/scan-engine.ts`)
- **Sentry:** Next.js and React SDK init, error boundary, scan breadcrumbs and spans (`instrumentation.ts`, `instrumentation-client.ts`, `sentry.server.config.ts`, `sentry.edge.config.ts`, `sentry.config.ts`, `app/providers.tsx`, `app/global-error.tsx`, `lib/scan-engine.ts`)
- **Anchor Browser:** cloud session create, CDP DOM/script/CSP/console inspection, and session delete (`lib/anchor.ts`, `lib/scan-engine.ts`)

## Log

### 2026-12-22 - bd18fc9
Scaffolded the Next.js app and added the Convex backend for targets, scans, and findings. Convex features: schema, indexes, queries, mutations, actions, HTTP actions (`convex/schema.ts`, `convex/scans.ts`, `convex/actions.ts`, `convex/http.ts`).

### 2026-12-22 - 444edf3
Added live passive header, cookie, TLS, and security.txt checks, plus Daytona sandbox audits and Anchor Browser recon with labeled simulated fallbacks when keys are unset. Sentry captures scan spans and request errors (`lib/passive.ts`, `lib/daytona.ts`, `lib/anchor.ts`, `lib/scan-engine.ts`, `sentry.server.config.ts`).

### 2026-12-22 - 67de52a
Shipped the workbench UI: authorized scan launcher, pipeline stepper, filterable triage board, finding drawer, and Markdown/JSON export. Convex realtime queries drive the board when a deployment URL is set (`components/Workbench.tsx`, `components/WorkbenchLoader.tsx`, `app/providers.tsx`).

### 2026-12-22 - 810d075
Moved Convex access onto the app server, kept the workbench on `/api/state`, and held scan slots until each run finishes (`lib/store.ts`, `components/WorkbenchLoader.tsx`, `app/api/scans/route.ts`, `convex/http.ts`).

### 2026-12-22 - 5c6dd28
Pinned passive HTTP and TLS checks to the addresses resolved during target validation, and lowered scan quotas (`lib/ssrf.ts`, `lib/passive.ts`, `app/api/scans/route.ts`).

### 2026-12-22 - ae269d6
Redesigned the workbench as a field console with a scope rail, posture gauge, custom scan controls, and a full-width findings table (`components/Workbench.tsx`, `app/globals.css`, `app/layout.tsx`).

### 2026-12-22 - 180e163
Added GSAP console motion with `@gsap/react` for the boot sequence, posture gauge, live scan radar, findings stagger, and evidence drawers (`components/Workbench.tsx`, `components/ScopeMark.tsx`).
