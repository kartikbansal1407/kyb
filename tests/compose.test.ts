import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const compose = readFileSync(new URL("../docker-compose.yml", import.meta.url), "utf8");

describe("local-only deployment", () => {
  it("publishes only the app on loopback", () => {
    const publishedPorts = compose.match(/^\s+-\s+"[^"]+:\d+"$/gm) ?? [];
    expect(publishedPorts).toEqual(['      - "127.0.0.1:${KYB_PORT:-8080}:3000"']);
    const dbSection = compose.split(/^  db:\s*$/m)[1]?.split(/^  app:\s*$/m)[0] ?? "";
    expect(dbSection).not.toMatch(/^\s+ports:/m);
  });

  it("uses an external persistent volume and does not publish an all-interface binding", () => {
    expect(compose).toMatch(/kyb_pgdata:\s*\n\s+name: kyb_pgdata\s*\n\s+external: true/);
    expect(compose).not.toMatch(/0\.0\.0\.0|ports:\s*\n\s+-\s+\d+:/);
  });
});
