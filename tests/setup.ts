import { beforeAll } from "vitest";
import { env } from "cloudflare:workers";
import { applyD1Migrations } from "cloudflare:test";
import type { Env } from "../src/types";

beforeAll(async () => {
  const testEnv = env as unknown as Env & { TEST_MIGRATIONS: Parameters<typeof applyD1Migrations>[1] };
  await applyD1Migrations(testEnv.DB, testEnv.TEST_MIGRATIONS);
});
