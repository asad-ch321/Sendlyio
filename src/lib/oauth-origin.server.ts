import { getRequestHost, getRequestProtocol } from "@tanstack/react-start/server";

// Stable origin used for the Google OAuth redirect URI. Must exactly match the
// "Authorized redirect URI" registered in Google Cloud Console (Google requires
// an exact match, so this can't follow per-deploy preview URLs).
const STABLE_OAUTH_ORIGIN = "https://sendlyio.com";

export function getGoogleOAuthRedirectUri() {
  const requestHost = getRequestHost({ xForwardedHost: true });
  if (requestHost.includes("localhost")) {
    const proto = getRequestProtocol({ xForwardedProto: true }) || "http";
    return `${proto}://${requestHost}/api/oauth/google/callback`;
  }

  return `${STABLE_OAUTH_ORIGIN}/api/oauth/google/callback`;
}

export function getCurrentRequestOrigin() {
  const host = getRequestHost({ xForwardedHost: true });
  const proto = host.includes("localhost")
    ? "http"
    : getRequestProtocol({ xForwardedProto: true }) || "https";

  return `${proto}://${host}`;
}