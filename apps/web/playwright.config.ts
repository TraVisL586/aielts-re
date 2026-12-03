import { defineConfig, devices } from "@playwright/test";

/**
 * Một config duy nhất, mỗi UC một project (tests/e2e/README.md). Chạy riêng một UC:
 *   npx playwright test --project=writing
 * Spec của UC đặt tên tests/e2e/<project>.spec.ts hoặc tests/e2e/<project>/*.spec.ts.
 */
const PROJECTS = ["shell", "hub", "auth", "writing", "speaking", "vocabulary", "study", "panel", "reporting"] as const;

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  outputDir: "test-results",
  use: {
    baseURL: "http://127.0.0.1:5173",
    trace: "retain-on-failure",
    locale: "vi-VN",
  },
  webServer: {
    command: "npm run dev",
    url: "http://127.0.0.1:5173",
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
  projects: PROJECTS.map((name) => ({
    name,
    testMatch: [`${name}.spec.ts`, `${name}/**/*.spec.ts`],
    use: {
      ...devices["Desktop Chrome"],
      viewport: { width: 1440, height: 900 },
    },
  })),
});
