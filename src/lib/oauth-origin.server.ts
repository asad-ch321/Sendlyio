import { getRequestHost, getRequestProtocol } from "@tanstack/react-start/server";

const STABLE_OAUTH_ORIGIN = "https://sendly-ai-spark.lovable.app";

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