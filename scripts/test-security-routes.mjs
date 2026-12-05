import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";
import sharp from "sharp";
import ts from "typescript";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const originalDirectory = process.cwd();
const directory = await mkdtemp(path.join(os.tmpdir(), "planet-security-routes-"));
process.chdir(directory);
Object.assign(process.env, {
  NODE_ENV: "production", AUTH_SECRET: "isolated-route-fixture-secret-".repeat(3),
  READER_PASSWORD: "reader-fixture", AUTHOR_PASSWORD: "author-fixture", LOGIN_TRUST_PROXY: "1",
  NEXT_PUBLIC_DEMO_MODE: "", OSS_BUCKET: "", OSS_ENDPOINT: "", OSS_ACCESS_KEY_ID: "", OSS_ACCESS_KEY_SECRET: "",
});
let incomingCookies = new Map();
const cache = new Map(), databases = [];
function loadSource(filename) {
  if (cache.has(filename)) return cache.get(filename).exports;
  const record = { exports: {} }; cache.set(filename, record);
  const code = ts.transpileModule(readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, esModuleInterop: true }, fileName: filename,
  }).outputText;
  const localRequire = createRequire(filename);
  const require_ = name => {
    if (name === "next/headers") return { cookies: async () => ({
      get: key => incomingCookies.has(key) ? { name: key, value: incomingCookies.get(key) } : undefined,
      getAll: () => [...incomingCookies].map(([name, value]) => ({ name, value })),
    }) };
    if (name === "better-sqlite3") return function (...args) { const db = new Database(...args); databases.push(db); return db; };
    if (!name.startsWith("@/") && !name.startsWith(".")) return localRequire(name);
    const base = name.startsWith("@/") ? path.join(root, "src", name.slice(2)) : path.resolve(path.dirname(filename), name);
    const source = [base, `${base}.ts`, `${base}.tsx`].find(existsSync);
    assert.ok(source, `Missing import ${name}`);
    return source.endsWith(".mjs") ? localRequire(source) : loadSource(source);
  };
  new Function("require", "module", "exports", code)(require_, record, record.exports);
  return record.exports;
}
after(async () => {
  for (const database of databases) if (database.open) database.close();
  process.chdir(originalDirectory);
  assert.ok(path.resolve(directory).startsWith(path.resolve(os.tmpdir()) + path.sep));
  assert.ok(path.basename(directory).startsWith("planet-security-routes-"));
  await rm(directory, { recursive: true, force: true });
});

const source = name => loadSource(path.join(root, "src", name));
const auth = source("lib/auth.ts");
const lock = source("app/api/lock/route.ts");
const pen = source("app/api/pen/route.ts");
const prepare = source("app/api/upload/prepare/route.ts");
const direct = source("app/api/upload/direct/route.ts");
const complete = source("app/api/upload/complete/route.ts");
const media = source("app/api/media/[id]/route.ts");
const eggs = source("app/api/eggs/route.ts");
const egg = source("app/api/eggs/[id]/route.ts");
const unlock = source("app/api/eggs/[id]/unlock/route.ts");
const { db, MEDIA_DIR } = source("lib/db.ts");
const context = id => ({ params: Promise.resolve({ id }) });
const request = (route, body, method = "POST") => new Request(`https://journal.invalid${route}`, {
  method, headers: { "Content-Type": "application/json", "X-Real-IP": "192.0.2.24" }, body: JSON.stringify(body),
});
function acceptCookies(response) {
  incomingCookies = new Map(response.cookies.getAll().filter(c => c.value).map(c => [c.name, c.value]));
}
async function login(role = "author", remember = false) {
  incomingCookies = new Map();
  const response = await (role === "author" ? pen : lock).POST(request("/api/lock", { password: process.env[role === "author" ? "AUTHOR_PASSWORD" : "READER_PASSWORD"], remember }));
  assert.equal(response.status, 200);
  acceptCookies(response);
  return response;
}

test("actual login routes enforce roles, cookie flags, expiry and logout replay rejection", async () => {
  const reader = await login("reader");
  assert.equal(await auth.isReader(), true);
  assert.equal(await auth.isAuthor(), false);
  for (const c of reader.cookies.getAll().filter(c => c.value)) {
    assert.equal(c.httpOnly, true); assert.equal(c.secure, true); assert.equal(c.sameSite, "lax");
  }
  assert.equal((await prepare.POST(request("/api/upload/prepare", { name: "a.jpg", mime: "image/jpeg", size: 1 }))).status, 401);
  const author = await login("author", true);
  assert.equal(await auth.isAuthor(), true);
  assert.equal(author.cookies.get(auth.AUTHOR_COOKIE).maxAge, 30 * 24 * 3600);
  const saved = new Map(incomingCookies);
  const logout = await lock.DELETE();
  assert.equal(logout.status, 200);
  incomingCookies = saved;
  assert.equal(await auth.isReader(), false);
  assert.equal(await auth.isAuthor(), false);
  assert.equal((await eggs.GET()).status, 401);
});

test("password changes and legacy cookies cannot retain access through the real auth wrapper", async () => {
  await login();
  const saved = new Map(incomingCookies);
  process.env.READER_PASSWORD += "-changed";
  auth.initializeAuthSessions();
  incomingCookies = saved;
  assert.equal(await auth.isReader(), false);
  assert.equal(await auth.isAuthor(), false);
  const oldReader = createHash("sha256").update(`${process.env.AUTH_SECRET}:reader`).digest("hex");
  const oldAuthor = createHash("sha256").update(`${process.env.AUTH_SECRET}:author`).digest("hex");
  incomingCookies = new Map([[auth.READER_COOKIE, oldReader], [auth.AUTHOR_COOKIE, oldAuthor]]);
  assert.equal(await auth.isReader(), false);
  assert.equal(await auth.isAuthor(), false);
});

test("actual upload endpoints reject bypasses and preserve a valid image through registration and streaming", async () => {
  await login();
  assert.equal((await prepare.POST(request("/api/upload/prepare", { name: "fake.jpg", mime: "text/html", size: 10 }))).status, 415);
  assert.equal((await direct.PUT(new Request("https://journal.invalid/api/upload/direct?mediaId=aabbccddeeff&mime=text/html&name=fake.jpg", { method: "PUT", body: "<html>" }))).status, 415);
  const jpeg = await sharp({ create: { width: 12, height: 12, channels: 3, background: "red" } }).jpeg().toBuffer();
  const prepared = await prepare.POST(request("/api/upload/prepare", { name: "test.jpg", mime: "image/jpeg", size: jpeg.length }));
  assert.equal(prepared.status, 200);
  const init = await prepared.json();
  const uploaded = await direct.PUT(new Request(new URL(init.uploadUrl, "https://journal.invalid"), { method: "PUT", body: jpeg }));
  assert.equal(uploaded.status, 200);
  const details = { mediaId: init.mediaId, key: init.key, mime: "image/jpeg", bytes: jpeg.length };
  assert.equal((await complete.POST(request("/api/upload/complete", { ...details, mime: "text/html" }))).status, 400);
  assert.equal((await complete.POST(request("/api/upload/complete", { ...details, mediaId: "../escape" }))).status, 400);
  assert.equal((await complete.POST(request("/api/upload/complete", { ...details, bytes: jpeg.length + 1 }))).status, 400);
  assert.equal((await complete.POST(request("/api/upload/complete", details))).status, 200);
  assert.equal((await complete.POST(request("/api/upload/complete", details))).status, 200);
  const repeated = await direct.PUT(new Request(new URL(init.uploadUrl, "https://journal.invalid"), { method: "PUT", body: "replacement" }));
  assert.equal(repeated.status, 400);
  assert.deepEqual(await readFile(path.join(MEDIA_DIR, `${init.mediaId}.jpg`)), jpeg);
  incomingCookies = new Map();
  assert.equal((await media.GET(new Request("https://journal.invalid/media"), context(init.mediaId))).status, 404);
  await login("reader");
  const full = await media.GET(new Request("https://journal.invalid/media"), context(init.mediaId));
  assert.equal(full.status, 200); assert.deepEqual(Buffer.from(await full.arrayBuffer()), jpeg);
  const part = await media.GET(new Request("https://journal.invalid/media", { headers: { Range: "bytes=-12" } }), context(init.mediaId));
  assert.equal(part.status, 206); assert.deepEqual(Buffer.from(await part.arrayBuffer()), jpeg.subarray(-12));
});

test("egg APIs never return stored passwords, preserve blank edits, and revoke changed passwords", async () => {
  await login();
  const input = { title: "fixture egg", password: "egg-fixture", revealDate: "2020-01-01", letter: "keep fixture", photoIds: [] };
  const response = await eggs.POST(request("/api/eggs", input));
  assert.equal(response.status, 200);
  const created = (await response.json()).egg;
  assert.equal(created.password, "");
  const oldHash = db.prepare("SELECT password FROM eggs WHERE id = ?").get(created.id).password;
  assert.ok(oldHash.startsWith("scrypt-v1$"));
  const listing = await (await eggs.GET()).text();
  assert.equal(listing.includes(oldHash), false);
  assert.equal(listing.includes(input.password), false);
  assert.equal((await egg.PATCH(request("/api/eggs", { ...input, password: "", letter: "changed letter" }, "PATCH"), context(created.id))).status, 200);
  assert.equal(db.prepare("SELECT password FROM eggs WHERE id = ?").get(created.id).password, oldHash);
  incomingCookies = new Map();
  const opened = await unlock.POST(request("/unlock", { password: input.password }), context(created.id));
  assert.equal(opened.status, 200);
  acceptCookies(opened);
  const saved = new Map(incomingCookies);
  assert.equal(await auth.isEggUnlocked(created.id), true);
  assert.equal(await auth.isReader(), false);
  await login();
  assert.equal((await egg.PATCH(request("/api/eggs", { ...input, password: "new-egg-fixture" }, "PATCH"), context(created.id))).status, 200);
  incomingCookies = saved;
  assert.equal(await auth.isEggUnlocked(created.id), false);
  assert.equal((await unlock.POST(request("/unlock", { password: input.password }), context(created.id))).status, 401);
  const fresh = await unlock.POST(request("/unlock", { password: "new-egg-fixture" }), context(created.id));
  assert.equal(fresh.status, 200); acceptCookies(fresh);
  const logout = await lock.DELETE(); assert.equal(logout.status, 200);
  assert.equal(await auth.isEggUnlocked(created.id), false);
  await login();
  assert.equal((await egg.PATCH(request("/api/eggs", { ...input, password: "", revealDate: "2099-01-01" }, "PATCH"), context(created.id))).status, 200);
  incomingCookies = new Map();
  assert.equal((await unlock.POST(request("/unlock", { password: "new-egg-fixture" }), context(created.id))).status, 403);
});
