function firstDefined(...values: Array<string | undefined>): string {
  for (const value of values) {
    const trimmed = value?.trim() ?? "";
    if (trimmed !== "") return trimmed;
  }
  return "";
}

export function convexUrl(): string {
  return firstDefined(process.env.CONVEX_URL);
}

export function convexAdminKey(): string {
  return firstDefined(process.env.CONVEX_DEPLOY_KEY);
}

export function convexLive(): boolean {
  return convexUrl() !== "" && convexAdminKey() !== "";
}

export function sentryDsn(): string {
  return firstDefined(
    process.env.SENTRY_DSN,
    process.env.NEXT_PUBLIC_SENTRY_DSN,
    process.env.VITE_SENTRY_DSN,
  );
}

export function daytonaApiKey(): string {
  return firstDefined(process.env.DAYTONA_API_KEY);
}

export function daytonaApiUrl(): string {
  return firstDefined(process.env.DAYTONA_API_URL);
}

export function anchorApiKey(): string {
  return firstDefined(
    process.env.ANCHOR_API_KEY,
    process.env.ANCHORBROWSER_API_KEY,
  );
}

export function publicRuntimeConfig() {
  return {
    sentryDsn: sentryDsn(),
    daytonaLive: daytonaApiKey() !== "",
    anchorLive: anchorApiKey() !== "",
    sentryLive: sentryDsn() !== "",
    convexLive: convexLive(),
  };
}
