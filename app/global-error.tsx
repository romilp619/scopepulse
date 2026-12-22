"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

export default function GlobalError({
  error,
}: {
  error: Error & { digest?: string };
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          background: "#090a0c",
          color: "#f3f1eb",
          fontFamily: "ui-sans-serif, system-ui",
          padding: 32,
        }}
      >
        <h1>ScopePulse hit an unexpected error</h1>
        <p>The incident was recorded for monitoring. Reload to continue.</p>
      </body>
    </html>
  );
}
