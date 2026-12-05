import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtemp, open, readFile, readdir, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { authConfiguration, credentialVersion } from "../src/lib/auth-config.mjs";
import { createSessionStore } from "../src/lib/auth-sessions.mjs";
import { hashPassword, isPasswordHash, migrateEggPasswords, verifyPassword } from "../src/lib/password-hash.mjs";
import { safeRedirectPath } from "../src/lib/safe-redirect.mjs";
import { isAcceptedFile, normalizeMime, validateMediaRegistration } from "../src/lib/media-types.mjs";
import { parseRange, readRequestBuffer, serveLocalMedia, writeRequestFile } from "../src/lib/media-io.mjs";

const config = { NODE_ENV: "production", AUTH_SECRET: "test-only-secret-".repeat(4), READER_PASSWORD: "reader-for-test", AUTHOR_PASSWORD: "author-for-test" };

async function removeFixture(directory) {
  assert.ok(path.resolve(directory).startsWith(path.resolve(os.tmpdir()) + path.sep));
  assert.ok(path.basename(directory).startsWith("planet-"));
  await rm(directory, { recursive: true, force: true });
}

test("production rejects missing, empty, and public example authentication settings", () => {
  assert.doesNotThrow(() => authConfiguration(config));
  for (const key of ["AUTH_SECRET", "READER_PASSWORD", "AUTHOR_PASSWORD"]) {
    for (const value of [undefined, "", "   "]) assert.throws(() => authConfiguration({ ...config, [key]: value }), new RegExp(key));
  }
  for (const [key, value] of [["AUTH_SECRET", "insecure-dev-secret-change-me"], ["AUTH_SECRET", "change-me-to-a-long-random-string"], ["READER_PASSWORD", "0520"], ["AUTHOR_PASSWORD", "write-for-her"]]) {
    assert.throws(() => authConfiguration({ ...config, [key]: value }), new RegExp(key));
  }
  assert.equal(authConfiguration({ NODE_ENV: "development" }).reader, "0520");
});

test("sessions reject legacy and forged tokens, enforce scope and expiry, and revoke linked cookies", t => {
  const db = new Database(":memory:"); t.after(() => db.close());
  const store = createSessionStore(db);
  const version = credentialVersion(authConfiguration(config));
  store.syncConfiguration(version);
  const reader = store.issue("reader", version, 1000, "device-a", 100);
  const author = store.issue("author", version, 500, "device-a", 100);
  const other = store.issue("reader", version, 1000, "device-b", 100);
  assert.notEqual(reader, other);
  assert.equal(store.valid(reader, "reader", version, 200), true);
  assert.equal(store.valid(author, "author", version, 200), true);
  assert.equal(store.valid(reader, "author", version, 200), false);
  assert.equal(store.valid("a".repeat(64), "reader", version, 200), false);
  assert.equal(store.valid(reader.slice(0, -1) + (reader.endsWith("A") ? "B" : "A"), "reader", version, 200), false);
  const rows = db.prepare("SELECT * FROM auth_sessions").all();
  assert.equal(JSON.stringify(rows).includes(reader), false);
  store.revoke([author]);
  assert.equal(store.valid(reader, "reader", version, 200), false);
  assert.equal(store.valid(author, "author", version, 200), false);
  assert.equal(store.valid(other, "reader", version, 200), true);
  assert.equal(store.valid(other, "reader", version, 1100), false);
});

test("password/secret changes revoke sessions permanently and normal restarts preserve them", async t => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "planet-session-"));
  const filename = path.join(directory, "sessions.db");
  let db = new Database(filename);
  t.after(async () => { if (db.open) db.close(); await removeFixture(directory); });
  let store = createSessionStore(db);
  const original = credentialVersion(authConfiguration(config));
  store.syncConfiguration(original);
  const token = store.issue("reader", original, 100000);
  db.close();
  db = new Database(filename);
  store = createSessionStore(db); store.syncConfiguration(original);
  assert.equal(store.valid(token, "reader", original), true);
  for (const key of ["READER_PASSWORD", "AUTHOR_PASSWORD", "AUTH_SECRET"]) {
    const changed = credentialVersion(authConfiguration({ ...config, [key]: config[key] + "-changed" }));
    assert.notEqual(changed, original);
    const current = store.issue("reader", original, 100000);
    store.syncConfiguration(changed);
    assert.equal(store.valid(current, "reader", changed), false);
    store.syncConfiguration(original);
    assert.equal(store.valid(current, "reader", original), false);
  }
});

test("remembered author expiry and independent egg scope/version are enforced on server", t => {
  const db = new Database(":memory:"); t.after(() => db.close());
  const store = createSessionStore(db);
  const version = credentialVersion(authConfiguration(config));
  store.syncConfiguration(version);
  const sixHours = 6 * 3600_000, thirtyDays = 30 * 24 * 3600_000;
  const normal = store.issue("author", version, sixHours, "normal", 100);
  const remembered = store.issue("author", version, thirtyDays, "remembered", 100);
  assert.equal(store.valid(normal, "author", version, 100 + sixHours), false);
  assert.equal(store.valid(remembered, "author", version, 100 + sixHours), true);
  assert.equal(store.valid(remembered, "author", version, 100 + thirtyDays), false);
  const egg = store.issue("egg:one", "old-egg-password", 1000, "egg", 100);
  assert.equal(store.valid(egg, "egg:two", "old-egg-password", 200), false);
  assert.equal(store.valid(egg, "reader", "old-egg-password", 200), false);
  assert.equal(store.valid(egg, "egg:one", "changed-egg-password", 200), false);
});

test("legacy egg passwords migrate once, stay verifiable, and survive backup copies", async t => {
  const db = new Database(":memory:"); t.after(() => db.close());
  db.exec("CREATE TABLE eggs (id TEXT PRIMARY KEY, password TEXT NOT NULL, letter TEXT)");
  db.prepare("INSERT INTO eggs VALUES (?, ?, ?)").run("egg", "旧彩蛋密码", "keep this letter");
  assert.equal(migrateEggPasswords(db), 1);
  const row = db.prepare("SELECT * FROM eggs").get();
  assert.equal(isPasswordHash(row.password), true);
  assert.notEqual(row.password, "旧彩蛋密码");
  assert.equal(verifyPassword("旧彩蛋密码", row.password), true);
  assert.equal(verifyPassword("wrong", row.password), false);
  assert.equal(verifyPassword("旧彩蛋密码", "旧彩蛋密码"), false);
  assert.equal(row.letter, "keep this letter");
  assert.equal(migrateEggPasswords(db), 0);
  assert.equal(db.prepare("SELECT password FROM eggs").get().password, row.password);
  assert.notEqual(hashPassword("same"), hashPassword("same"));
  const directory = await mkdtemp(path.join(os.tmpdir(), "planet-egg-"));
  let restored;
  t.after(async () => { restored?.close(); await removeFixture(directory); });
  const backup = path.join(directory, "journal.db");
  await db.backup(backup);
  restored = new Database(backup);
  assert.equal(verifyPassword("旧彩蛋密码", restored.prepare("SELECT password FROM eggs").get().password), true);
});

test("redirects reject external targets including normalized dot segments and controls", () => {
  for (const input of [undefined, "https://example.invalid", "//example.invalid", "/\\example.invalid", "/\n/example.invalid", "/\t/example.invalid", "/x/..//example.invalid", "/x/%2e%2e//example.invalid"]) {
    assert.equal(safeRedirectPath(input), "/", String(input));
  }
  for (const input of ["/journal", "/album?tag=a#photo", "/?next=https://example.invalid"]) assert.equal(safeRedirectPath(input), input);
});

test("upload registration rejects active content, path traversal and invalid sizes", () => {
  const good = { mediaId: "aabbccddeeff", key: "media/aabbccddeeff.jpg", mime: "image/jpeg", bytes: 50 };
  assert.equal(validateMediaRegistration(good).mime, "image/jpeg");
  for (const mime of ["text/html", "application/xhtml+xml", "image/svg+xml", "__proto__", "constructor"]) {
    assert.equal(isAcceptedFile(mime, "picture.jpg"), false);
    assert.throws(() => validateMediaRegistration({ ...good, mime }));
  }
  assert.equal(isAcceptedFile("", "picture.svg"), false);
  assert.equal(normalizeMime("application/octet-stream", "picture.JPG"), "image/jpeg");
  assert.equal(normalizeMime("audio/webm;codecs=opus", "voice.webm"), "audio/webm");
  for (const mediaId of ["../secret", "x", "aabbccddeeff/../file"]) assert.throws(() => validateMediaRegistration({ ...good, mediaId }));
  for (const bytes of [0, -1, 1.5, NaN, Infinity, 2 ** 31 + 1]) assert.throws(() => validateMediaRegistration({ ...good, bytes }));
  assert.throws(() => validateMediaRegistration({ ...good, key: "media/../aabbccddeeff.jpg" }));
});

test("media ranges read the requested bytes, handle suffixes, HEAD and cancellation", async t => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "planet-range-"));
  t.after(() => removeFixture(directory));
  const file = path.join(directory, "video.mp4");
  const handle = await open(file, "w");
  const size = 8 * 1024 * 1024;
  await handle.truncate(size);
  await handle.write(Buffer.from("last-bytes"), 0, 10, size - 10);
  await handle.close();
  for (const range of [`bytes=${size - 10}-`, "bytes=-10", `bytes=${size - 10}-${size + 500}`]) {
    const response = await serveLocalMedia(new Request("https://journal.invalid/media", { headers: { range } }), file, "video/mp4");
    assert.equal(response.status, 206);
    assert.equal(response.headers.get("content-length"), "10");
    assert.equal(response.headers.get("content-range"), `bytes ${size - 10}-${size - 1}/${size}`);
    assert.equal(await response.text(), "last-bytes");
  }
  const invalid = await serveLocalMedia(new Request("https://journal.invalid/media", { headers: { range: `bytes=${size}-` } }), file, "video/mp4");
  assert.equal(invalid.status, 416);
  assert.equal(invalid.headers.get("content-range"), `bytes */${size}`);
  const head = await serveLocalMedia(new Request("https://journal.invalid/media", { method: "HEAD" }), file, "video/mp4");
  assert.equal(head.headers.get("content-length"), String(size));
  assert.equal(await head.text(), "");
  const full = await serveLocalMedia(new Request("https://journal.invalid/media"), file, "video/mp4");
  assert.equal(full.status, 200);
  await full.body.cancel();
  assert.equal(parseRange("bytes=-0", size), false);
  assert.equal(parseRange("bytes=5-4", size), false);
  assert.equal(parseRange("bytes=0-0", 0), false);
  assert.equal(parseRange("bytes=0-1,4-5", size), null);
  assert.equal(parseRange("items=0-4", size), null);
  const unsafe = await serveLocalMedia(new Request("https://journal.invalid/media", { method: "HEAD" }), file, "text/html");
  assert.equal(unsafe.headers.get("content-type"), "application/octet-stream");
  assert.equal(unsafe.headers.get("content-disposition"), "attachment");
  assert.match(unsafe.headers.get("content-security-policy"), /sandbox/);
});

test("uploads stream to disk, reject excessive actual bytes, and clean up aborted partial files", async t => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "planet-upload-"));
  t.after(() => removeFixture(directory));
  const file = path.join(directory, "upload.mp4");
  const request = body => new Request("https://journal.invalid/upload", { method: "PUT", body, duplex: "half" });
  assert.equal(await writeRequestFile(request("hello"), file, 5), 5);
  assert.equal(await readFile(file, "utf8"), "hello");
  await assert.rejects(writeRequestFile(request("too long"), file, 5), error => error.status === 413);
  assert.equal(await readFile(file, "utf8"), "hello");
  await assert.rejects(writeRequestFile(request(""), file, 5), error => error.status === 400);
  assert.deepEqual(await readdir(directory), ["upload.mp4"]);
  await assert.rejects(readRequestBuffer(request("longer"), 5), error => error.status === 413);
  assert.equal((await readRequestBuffer(request("photo"), 5)).toString(), "photo");
  const controller = new AbortController();
  const stream = new ReadableStream({ start(c) { c.enqueue(new Uint8Array([1, 2])); } });
  const aborted = new Request("https://journal.invalid/upload", { method: "PUT", body: stream, duplex: "half", signal: controller.signal });
  const pending = writeRequestFile(aborted, file, 100);
  controller.abort();
  await assert.rejects(pending, error => error.name === "AbortError");
  assert.deepEqual(await readdir(directory), ["upload.mp4"]);
  assert.equal(await readFile(file, "utf8"), "hello");
});
