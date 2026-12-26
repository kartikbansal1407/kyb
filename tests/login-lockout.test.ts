import { describe, expect, it } from "vitest";
import { activeLockUntil } from "../src/lib/login-lockout";

describe("database login lockout window", () => {
  const now = new Date("2026-12-15T10:00:00.000Z");
  const recentFailures = Array.from({ length: 10 }, (_, index) =>
    new Date(now.getTime() - index * 1000)
  );

  it("waits one minute after ten failures in five minutes", () => {
    expect(activeLockUntil(recentFailures.slice(0, 9), now)).toBeNull();
    expect(activeLockUntil(recentFailures, now)?.getTime()).toBe(now.getTime() - 9_000 + 60_000);
  });

  it("allows login when the one-minute wait expires", () => {
    const expiredAt = new Date(recentFailures[9].getTime() + 60_000);
    expect(activeLockUntil(recentFailures, expiredAt)).toBeNull();
  });
});
