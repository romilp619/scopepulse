"use client";

import * as Sentry from "@sentry/react";
import { ReactNode, useEffect } from "react";

function ErrorFallback() {
  return (
    <div className="panel" style={{ margin: 24, padding: 24, background: "#101216", border: "1px solid #22262e" }}>
      <h1>Something went wrong</h1>
      <p>ScopePulse captured the error. Reload the workbench to continue.</p>
    </div>
  );
}

export function Providers({ children }: { children: ReactNode }) {
  useEffect(() => {
    fetch("/api/config")
      .then((response) => response.json())
      .then((config: { sentryDsn?: string }) => {
        if (config.sentryDsn) {
          Sentry.init({
            dsn: config.sentryDsn,
            tracesSampleRate: 0.2,
            sendDefaultPii: false,
          });
        }
      })
      .catch(() => undefined);
  }, []);

  return (
    <Sentry.ErrorBoundary fallback={<ErrorFallback />}>{children}</Sentry.ErrorBoundary>
  );
}
