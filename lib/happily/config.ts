import { headers } from "next/headers";

import { PREVIEW_HEADER } from "./preview";
import type { HappilyEnv } from "./types";

const DEFAULT_API_BASE_URL = "https://app.happily.events";
const LOCAL_HOST_PATTERN = /^(localhost|127\.0\.0\.1)(:\d+)?$/;

export function getEventId() {
  const eventId = process.env.HAPPILY_EVENT_ID;

  if (!eventId) {
    throw new Error("Missing HAPPILY_EVENT_ID in .env.local");
  }

  return eventId;
}

// HAPPILY_API_BASE_URL is an optional override for development
// (e.g. pointing at a locally running CMS).
export function getApiBaseUrl() {
  return process.env.HAPPILY_API_BASE_URL || DEFAULT_API_BASE_URL;
}

// Defaults to "prod" (the published event). Set HAPPILY_EVENT_ENV=staging
// to always fetch draft data, or use ?preview=true on any page.
export function getEventEnv(): HappilyEnv {
  const env = process.env.HAPPILY_EVENT_ENV;

  if (env === "prod" || env === "staging") {
    return env;
  }

  return "prod";
}

// True when the proxy flagged this request as preview (?preview=true or
// the preview session cookie). Reading headers() opts the route into
// dynamic rendering, which matches how this kit already works (fresh
// data on every request).
export async function isPreviewRequest(): Promise<boolean> {
  const requestHeaders = await headers();

  return requestHeaders.get(PREVIEW_HEADER) === "1";
}

// Request-scoped env resolution: preview requests always render draft
// (staging) data; everything else falls back to the configured env.
export async function resolveEventEnv(): Promise<HappilyEnv> {
  return (await isPreviewRequest()) ? "staging" : getEventEnv();
}

// The request host is only a local fallback for events with no public URL
// configured in Arrived. It is never sent to the API.
export async function resolveShareUrl(
  publicUrl: string | null,
): Promise<string | null> {
  if (publicUrl !== null) {
    return publicUrl;
  }

  const requestHeaders = await headers();
  const host =
    firstHeaderValue(requestHeaders.get("x-forwarded-host")) ??
    firstHeaderValue(requestHeaders.get("host"));

  if (!host) {
    return null;
  }

  const forwardedProtocol = firstHeaderValue(
    requestHeaders.get("x-forwarded-proto"),
  );
  const protocol =
    forwardedProtocol === "http" || forwardedProtocol === "https"
      ? forwardedProtocol
      : LOCAL_HOST_PATTERN.test(host)
        ? "http"
        : "https";

  try {
    return new URL(`${protocol}://${host}`).origin;
  } catch {
    return null;
  }
}

function firstHeaderValue(headerValue: string | null): string | null {
  if (headerValue === null) {
    return null;
  }

  const [firstValue] = headerValue.split(",");

  return firstValue.trim() || null;
}
