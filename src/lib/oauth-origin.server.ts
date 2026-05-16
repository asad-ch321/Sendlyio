import { getRequestHost, getRequestProtocol } from "@tanstack/react-start/server";

const LOVABLE_PREVIEW_PROXY_SUFFIX = ".lovableproject.com";

function getPublicOAuthHost(host: string) {
  if (host.endsWith(LOVABLE_PREVIEW_PROXY_SUFFIX)) {
    const projectId = host.slice(0, -LOVABLE_PREVIEW_PROXY_SUFFIX.length);
    return `id-preview--${projectId}.lovable.app`;
  }

  return host;
}

export function getGoogleOAuthRedirectUri() {
  const requestHost = getRequestHost({ xForwardedHost: true });
  const host = getPublicOAuthHost(requestHost);
  const proto = host.includes("localhost")
    ? "http"
    : getRequestProtocol({ xForwardedProto: true }) || "https";

  return `${proto}://${host}/api/oauth/google/callback`;
}

export function getCurrentRequestOrigin() {
  const host = getRequestHost({ xForwardedHost: true });
  const proto = host.includes("localhost")
    ? "http"
    : getRequestProtocol({ xForwardedProto: true }) || "https";

  return `${proto}://${host}`;
}