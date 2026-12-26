import { describe, expect, it } from "vitest";
import { createSessionToken, readSessionToken } from "../src/lib/session-token";

const key = new Uint8Array(32).fill(7);

describe("session token", () => {
  it("decrypts a session with its session version", async () => {
    const token = await createSessionToken(4, key, 1000);
    await expect(readSessionToken(token, key, 1001)).resolves.toEqual({ sessionVersion: 4 });
  });

  it("rejects expired or altered session tokens", async () => {
    const token = await createSessionToken(4, key, 1000);
    await expect(readSessionToken(token, key, 1000 + 60 * 60 * 24 * 30)).resolves.toBeNull();
    const parts = token.split(".");
    const ciphertext = parts[3];
    parts[3] = `${ciphertext[0] === "A" ? "B" : "A"}${ciphertext.slice(1)}`;
    await expect(readSessionToken(parts.join("."), key, 1001)).resolves.toBeNull();
  });
});
