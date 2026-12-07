import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

function findTests(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return findTests(path);
    return /\.test\.(ts|tsx|mjs)$/.test(entry.name) ? [path] : [];
  });
}

function run(args) {
  const result = spawnSync(process.execPath, args, { stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

process.chdir(fileURLToPath(new URL("../", import.meta.url)));

run([
  "--import",
  "tsx",
  "--test",
  ...["apps/web/src", "packages/design-system/src", "apps/linkedin-extension/test"]
    .flatMap(findTests)
    .sort(),
  "tests/ui/design-system-ownership.test.mjs",
]);
run(["apps/linkedin-extension/scripts/sync-design-system.mjs", "--check"]);
