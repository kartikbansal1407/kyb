import { spawnSync } from "node:child_process";

const env = {
  ...process.env,
  DATABASE_URL: process.env.DATABASE_URL ?? "postgresql://build:build@127.0.0.1:5432/kyb",
  SESSION_SECRET: process.env.SESSION_SECRET ?? "0000000000000000000000000000000000000000000000000000000000000000",
  KYB_PORT: process.env.KYB_PORT ?? "8080",
  TZ: "Asia/Kolkata"
};

for (const args of [["prisma", "generate"], ["next", "build"]]) {
  const result = spawnSync("npx", args, { env, stdio: "inherit", shell: process.platform === "win32" });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
