# ScopePulse

Authorized AppSec recon and sandbox workbench for defensive web checks, live findings triage, and partner-backed scan telemetry.

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Sample targets and findings load automatically. Live passive HTTP checks work immediately for authorized public URLs.

## Partner stack

- **Convex** — `convex/` schema, queries, mutations, actions, and HTTP routes. Set `CONVEX_URL` or `NEXT_PUBLIC_CONVEX_URL` for reactive sync.
- **Daytona** — isolated sandbox audits via `@daytona/sdk` when `DAYTONA_API_KEY` is set.
- **Anchor Browser** — cloud browser DOM and script inspection when `ANCHOR_API_KEY` or `ANCHORBROWSER_API_KEY` is set.
- **Sentry** — `@sentry/nextjs` and `@sentry/react` initialize from `SENTRY_DSN` / `NEXT_PUBLIC_SENTRY_DSN`.

Without partner keys, ScopePulse stays usable: passive checks run live, and sandbox/browser telemetry is labeled simulated.
