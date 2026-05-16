import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "crypto";

function getKey(): Buffer {
  const material = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!material) throw new Error("Missing key material for OAuth encryption");
  return createHash("sha256").update(`oauth-token-v1:${material}`).digest();
}

function getHmacKey(): Buffer {
  const material = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!material) throw new Error("Missing key material for OAuth state");
  return createHash("sha256").update(`oauth-state-v1:${material}`).digest();
}

export function encryptToken(plaintext: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getKey(), iv);
  const ct = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${ct.toString("base64url")}.${tag.toString("base64url")}`;
}

export function decryptToken(payload: string): string {
  const [ivB64, ctB64, tagB64] = payload.split(".");
  if (!ivB64 || !ctB64 || !tagB64) throw new Error("Invalid encrypted payload");
  const decipher = createDecipheriv("aes-256-gcm", getKey(), Buffer.from(ivB64, "base64url"));
  decipher.setAuthTag(Buffer.from(tagB64, "base64url"));
  const pt = Buffer.concat([decipher.update(Buffer.from(ctB64, "base64url")), decipher.final()]);
  return pt.toString("utf8");
}

export function signState(userId: string, returnOrigin?: string): string {
  const payload = Buffer.from(
    JSON.stringify({ userId, nonce: randomBytes(16).toString("base64url"), returnOrigin }),
    "utf8"
  ).toString("base64url");
  const sig = createHmac("sha256", getHmacKey()).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyState(state: string): { userId: string; returnOrigin?: string } | null {
  const parts = state.split(".");
  if (parts.length === 2) {
    const [payload, sig] = parts;
    const expected = createHmac("sha256", getHmacKey()).update(payload).digest("base64url");
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
    try {
      const decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
        userId?: string;
        returnOrigin?: string;
      };
      return decoded.userId ? { userId: decoded.userId, returnOrigin: decoded.returnOrigin } : null;
    } catch {
      return null;
    }
  }

  if (parts.length !== 3) return null;
  const [userId, nonce, sig] = parts;
  const expected = createHmac("sha256", getHmacKey()).update(`${userId}.${nonce}`).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  return { userId };
}
