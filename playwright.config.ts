import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  use: {
    baseURL: "http://127.0.0.1:8080",
    browserName: "chromium"
  },
  webServer: {
    command: "npm run dev",
    url: "http://127.0.0.1:8080/robots.txt",
    reuseExistingServer: !process.env.CI,
    env: {
      TZ: "Asia/Kolkata",
      KYB_PORT: "8080",
      SESSION_SECRET: "0000000000000000000000000000000000000000000000000000000000000000",
      DATABASE_URL: "postgresql://test:test@127.0.0.1:5432/kyb_test"
    }
  }
});
