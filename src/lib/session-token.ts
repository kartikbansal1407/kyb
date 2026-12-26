import { CompactEncrypt, compactDecrypt } from "jose";

const SESSION_LIFETIME_SECONDS = 60 * 60 * 24 * 30;

export async function createSessionToken(
  sessionVersion: number,
  key: Uint8Array,
  nowSeconds = Math.floor(Date.now() / 1000)
): Promise<string> {
  const payload = JSON.stringify({
    sessionVersion,
    iat: nowSeconds,
    exp: nowSeconds + SESSION_LIFETIME_SECONDS
  });
  return new CompactEncrypt(new TextEncoder().encode(payload))
    .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
    .encrypt(key);
}

export async function readSessionToken(
  token: string,
  key: Uint8Array,
  nowSeconds = Math.floor(Date.now() / 1000)
): Promise<{ sessionVersion: number } | null> {
  try {
    const { plaintext } = await compactDecrypt(token, key, { keyManagementAlgorithms: ["dir"] });
    const payload: unknown = JSON.parse(new TextDecoder().decode(plaintext));
    if (
      typeof payload !== "object"
      || payload === null
      || !("sessionVersion" in payload)
      || typeof payload.sessionVersion !== "number"
      || !("exp" in payload)
      || typeof payload.exp !== "number"
      || payload.exp <= nowSeconds
    ) return null;
    return { sessionVersion: payload.sessionVersion };
  } catch {
    return null;
  }
}

export async function renewSessionToken(
  token: string,
  key: Uint8Array,
  nowSeconds = Math.floor(Date.now() / 1000)
): Promise<string | null> {
  const claims = await readSessionToken(token, key, nowSeconds);
  return claims ? createSessionToken(claims.sessionVersion, key, nowSeconds) : null;
}
