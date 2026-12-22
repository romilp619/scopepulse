# ScopePulse

Authorized AppSec recon and sandbox workbench for defensive web checks, live findings triage, and partner-backed scan telemetry.

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Sample targets and findings load automatically. Live passive HTTP checks work immediately for authorized public URLs.

## Partner stack

- **Convex** — `convex/` schema, internal queries, mutations, actions, and HTTP health route. Set server-only `CONVEX_URL` and `CONVEX_DEPLOY_KEY` to use Convex from the app server.
- **Daytona** — isolated sandbox audits via `@daytona/sdk` when `DAYTONA_API_KEY` is set.
- **Anchor Browser** — cloud browser DOM and script inspection when `ANCHOR_API_KEY` or `ANCHORBROWSER_API_KEY` is set.
- **Sentry** — `@sentry/nextjs` and `@sentry/react` initialize from `SENTRY_DSN` / `NEXT_PUBLIC_SENTRY_DSN`.

Without partner keys, ScopePulse stays usable: passive checks run live, and sandbox/browser telemetry is labeled simulated.
