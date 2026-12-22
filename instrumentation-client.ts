import * as Sentry from "@sentry/nextjs";

const dsn =
  process.env.NEXT_PUBLIC_SENTRY_DSN ||
  process.env.VITE_SENTRY_DSN ||
  "";

Sentry.init({
  dsn: dsn || undefined,
  enabled: dsn !== "",
  tracesSampleRate: process.env.NODE_ENV === "development" ? 1.0 : 0.2,
  sendDefaultPii: false,
});

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
