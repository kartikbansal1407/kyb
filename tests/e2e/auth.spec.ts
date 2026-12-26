import { expect, test } from "@playwright/test";

test("unauthenticated dashboard requests redirect to login without HSTS", async ({ request }) => {
  const response = await request.get("/dashboard", { maxRedirects: 0 });
  expect(response.status()).toBe(307);
  expect(response.headers().location).toMatch(/\/login$/);
  expect(response.headers()["strict-transport-security"]).toBeUndefined();
  expect(response.headers()["x-frame-options"]).toBe("DENY");
});

test("foreign Host headers are rejected", async ({ request }) => {
  const response = await request.get("/dashboard", {
    maxRedirects: 0,
    headers: { host: "not-localhost.example" }
  });
  expect(response.status()).toBe(400);
});
