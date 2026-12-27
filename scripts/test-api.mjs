/**
 * Runs every apps/api test.
 *
 * DATABASE_URL is always a dummy, because Prisma loads the root .env for anything that is unset.
 * Database tests run only with ISOLATION_TEST_DATABASE_URL (a local database ending in _test,
 * already migrated). In CI they are required, and a skipped test fails the run.
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

function fail(message) {
  console.error(message);
  process.exit(1);
}

const ci = Boolean(process.env.CI) && process.env.CI !== "false";
const env = { ...process.env, DATABASE_URL: "postgresql://x:x@127.0.0.1:1/x" };

env.ISOLATION_TEST_DATABASE_URL ||= "";
env.COMPANY_RESEARCH_TEST_DATABASE_URL ||= env.ISOLATION_TEST_DATABASE_URL;

for (const name of ["ISOLATION_TEST_DATABASE_URL", "COMPANY_RESEARCH_TEST_DATABASE_URL"]) {
  if (!env[name]) continue;
  const { hostname, pathname, searchParams } = new URL(env[name]);
  if (!["localhost", "127.0.0.1"].includes(hostname) || !/^\/[^/]+_test$/.test(pathname) || searchParams.has("host")) {
    fail(`${name} must be a local database whose name ends in _test`);
  }
}
if (ci && !env.ISOLATION_TEST_DATABASE_URL) {
  fail("CI must set ISOLATION_TEST_DATABASE_URL so the database tests run");
}

const files = readdirSync("apps/api/src", { recursive: true })
  .filter((file) => file.endsWith(".test.ts"))
  .map((file) => join("apps/api/src", file))
  .sort();
if (!files.length) fail("No API tests found");

const output = mkdtempSync(join(tmpdir(), "api-test-"));
const tap = join(output, "results.tap");
const result = spawnSync(
  process.execPath,
  [
    "--import",
    "tsx",
    "--test",
    "--test-reporter=spec",
    "--test-reporter-destination=stdout",
    "--test-reporter=tap",
    `--test-reporter-destination=${tap}`,
    "--test-timeout=120000",
    ...files,
  ],
  { stdio: "inherit", env }
);
const report = result.status === 0 ? readFileSync(tap, "utf8") : "";
rmSync(output, { recursive: true, force: true });

if (result.status !== 0) process.exit(result.status ?? 1);
const skipped = Number(report.match(/^# skipped (\d+)$/m)?.[1]);
if (ci && skipped !== 0) fail(`CI must run every API test; skipped: ${skipped}`);
