import { resolve } from "node:path";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-pool-workers";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    cloudflareTest(async () => ({
      wrangler: { configPath: "./wrangler.example.jsonc" },
      miniflare: {
        bindings: {
          TEST_MIGRATIONS: await readD1Migrations(resolve("migrations")),
          BASE_DOMAIN: "pages.arham.im",
          DASHBOARD_HOST: "pages.arham.im",
          OWNER_EMAIL: "arham@example.com",
          TEAM_DOMAIN: "https://test.cloudflareaccess.com",
          ACCESS_AUD_DASHBOARD: "dashboard-audience",
          ACCESS_AUD_PAGES: "pages-audience",
          LOCAL_AUTH_BYPASS: "true",
        },
      },
    })),
  ],
  test: {
    include: ["tests/**/*.test.ts"],
    setupFiles: ["./tests/setup.ts"],
    maxWorkers: 1,
    sequence: { concurrent: false },
  },
});
