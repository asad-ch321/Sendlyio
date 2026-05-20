// Cryptographically strong URL-safe token generators for security-sensitive use.
export function secureToken(byteLen = 32): string {
  const bytes = new Uint8Array(byteLen);
  crypto.getRandomValues(bytes);
  // base64url
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function secureUuidHex(): string {
  return (crypto.randomUUID() + crypto.randomUUID()).replace(/-/g, "");
}
