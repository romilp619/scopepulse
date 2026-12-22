/**
 * ScopePulse Sentry configuration.
 * DSNs are read from SENTRY_DSN, NEXT_PUBLIC_SENTRY_DSN, or VITE_SENTRY_DSN.
 * Never commit a real DSN value.
 */
export const sentryConfig = {
  tracesSampleRate: 0.2,
  sendDefaultPii: false,
};
