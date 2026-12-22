"use client";

import * as Sentry from "@sentry/react";
import { ConvexProvider, ConvexReactClient } from "convex/react";
import {
  createContext,
  ReactNode,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

export const ConvexReadyContext = createContext(false);

export function useConvexReady() {
  return useContext(ConvexReadyContext);
}

function ErrorFallback() {
  return (
    <div className="panel" style={{ margin: 24, padding: 24 }}>
      <h1>Something went wrong</h1>
      <p>ScopePulse captured the error. Reload the workbench to continue.</p>
    </div>
  );
}

export function Providers({ children }: { children: ReactNode }) {
  const [convexUrl, setConvexUrl] = useState("");

  useEffect(() => {
    fetch("/api/config")
      .then((response) => response.json())
      .then((config: { convexUrl?: string; sentryDsn?: string }) => {
        if (config.convexUrl) setConvexUrl(config.convexUrl);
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

  const client = useMemo(
    () => (convexUrl ? new ConvexReactClient(convexUrl) : null),
    [convexUrl],
  );

  const tree = client ? (
    <ConvexProvider client={client}>
      <ConvexReadyContext.Provider value={true}>{children}</ConvexReadyContext.Provider>
    </ConvexProvider>
  ) : (
    <ConvexReadyContext.Provider value={false}>{children}</ConvexReadyContext.Provider>
  );

  return (
    <Sentry.ErrorBoundary fallback={<ErrorFallback />}>{tree}</Sentry.ErrorBoundary>
  );
}
