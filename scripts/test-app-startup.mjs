import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { copyFile, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const run = promisify(execFile);
const root = fileURLToPath(new URL("../", import.meta.url));
const next = createRequire(import.meta.url).resolve("next/dist/bin/next");

test("production CLI exits on unsafe settings before serving any requests", async t => {
  const fixture = await mkdtemp(path.join(os.tmpdir(), "planet-startup-"));
  t.after(async () => {
    assert.equal(path.dirname(fixture), path.resolve(os.tmpdir()));
    assert.ok(path.basename(fixture).startsWith("planet-startup-"));
    await rm(fixture, { recursive: true, force: true });
  });
  await mkdir(path.join(fixture, "src/lib"), { recursive: true });
  await copyFile(path.join(root, "next.config.ts"), path.join(fixture, "next.config.ts"));
  await copyFile(path.join(root, "src/lib/auth-config.mjs"), path.join(fixture, "src/lib/auth-config.mjs"));
  await writeFile(path.join(fixture, "package.json"), "{\"private\":true}");
  const base = {
    ...process.env,
    NODE_ENV: "production",
    NEXT_TELEMETRY_DISABLED: "1",
    AUTH_SECRET: "startup-test-secret-".repeat(4),
    READER_PASSWORD: "startup-test-reader",
    AUTHOR_PASSWORD: "startup-test-author",
  };
  for (const [key, value] of [["AUTH_SECRET", ""], ["READER_PASSWORD", "0520"], ["AUTHOR_PASSWORD", "write-for-her"], [null, null]]) {
    const env = key ? { ...base, [key]: value } : base;
    await assert.rejects(
      run(process.execPath, [next, "start", fixture, "--hostname", "127.0.0.1", "--port", "0"], { env, timeout: 15_000 }),
      error => {
        assert.equal(error.killed, false, "next start must exit without a timeout");
        assert.equal(error.code, 1);
        const output = error.stdout + error.stderr;
        if (key) {
          assert.match(output, new RegExp(key));
          assert.match(output, /生产认证配置/);
        } else {
          // Valid credentials proceed past configuration to the missing build.
          assert.match(output, /Could not find a production build/);
        }
        return true;
      },
    );
  }
});
