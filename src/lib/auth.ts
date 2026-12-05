import { randomBytes } from "node:crypto";
import { mkdirSync } from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { cookies } from "next/headers";
import { authConfiguration, constantTimeEqual, credentialVersion } from "./auth-config.mjs";
import { createSessionStore } from "./auth-sessions.mjs";
import { IS_DEMO } from "./demo";

export const READER_COOKIE = "journal_key";
export const AUTHOR_COOKIE = "journal_pen";
export const SOMEDAY_COOKIE = "journal_someday";

declare global {
  var __planetAuthSessions: ReturnType<typeof createSessionStore> | undefined;
}

export function initializeAuthSessions() {
  const config = authConfiguration();
  if (!globalThis.__planetAuthSessions) {
    const directory = path.join(process.cwd(), "data");
    mkdirSync(directory, { recursive: true });
    const database = new Database(IS_DEMO ? ":memory:" : path.join(directory, "auth-sessions.db"));
    database.pragma("journal_mode = WAL");
    database.pragma("synchronous = FULL");
    database.pragma("busy_timeout = 8000");
    globalThis.__planetAuthSessions = createSessionStore(database);
  }
  globalThis.__planetAuthSessions.syncConfiguration(credentialVersion(config));
  return globalThis.__planetAuthSessions;
}

export function authSecret(): string {
  return authConfiguration().secret;
}

export function authorSessionHours(): number {
  const n = Number(process.env.AUTHOR_SESSION_HOURS);
  return Number.isFinite(n) && n > 0 ? Math.min(n, 24 * 30) : 6;
}

export function authorCookieOpts(remember: boolean) {
  return { ...COOKIE_OPTS, maxAge: Math.floor((remember ? 24 * 30 : authorSessionHours()) * 3600) };
}

export function checkPassword(role: "reader" | "author", input: unknown): boolean {
  if (typeof input !== "string" || !input.length || input.length > 128) return false;
  return constantTimeEqual(input, authConfiguration()[role]);
}

/** Reader and author cookies from one login are revoked together on logout. */
export async function startLoginSession(role: "reader" | "author", remember = false) {
  const store = initializeAuthSessions();
  const current = await cookies();
  store.revoke([current.get(READER_COOKIE)?.value, current.get(AUTHOR_COOKIE)?.value]);
  const group = randomBytes(16).toString("hex");
  const credential = credentialVersion();
  return {
    reader: store.issue("reader", credential, COOKIE_OPTS.maxAge * 1000, group),
    author: role === "author" ? store.issue("author", credential, authorCookieOpts(remember).maxAge * 1000, group) : null,
  };
}

export async function revokeCurrentSessions(): Promise<string[]> {
  const current = (await cookies()).getAll().filter(c =>
    [READER_COOKIE, AUTHOR_COOKIE, SOMEDAY_COOKIE].includes(c.name) || /^egg_[a-f0-9]{8,16}$/.test(c.name));
  initializeAuthSessions().revoke(current.map(c => c.value));
  return [...new Set([READER_COOKIE, AUTHOR_COOKIE, SOMEDAY_COOKIE, ...current.map(c => c.name)])];
}

export async function isReader(): Promise<boolean> {
  const c = await cookies();
  const store = initializeAuthSessions();
  const credential = credentialVersion();
  return store.valid(c.get(READER_COOKIE)?.value, "reader", credential) ||
    store.valid(c.get(AUTHOR_COOKIE)?.value, "author", credential);
}

export async function isAuthor(): Promise<boolean> {
  const c = await cookies();
  return initializeAuthSessions().valid(c.get(AUTHOR_COOKIE)?.value, "author", credentialVersion());
}

export async function isEggUnlocked(eggId: string): Promise<boolean> {
  if (await isAuthor()) return true;
  const { getEggPasswordHash, getEgg } = await import("./eggs");
  const egg = getEgg(eggId);
  const passwordHash = getEggPasswordHash(eggId);
  if (!egg || !passwordHash) return false;
  const { todayLocal } = await import("./ids");
  if (todayLocal() < egg.revealDate) return false;
  const token = (await cookies()).get(eggCookieName(eggId))?.value;
  return initializeAuthSessions().valid(token, `egg:${eggId}`, credentialVersion(undefined, passwordHash));
}

export async function startEggSession(eggId: string, passwordHash: string): Promise<string> {
  const store = initializeAuthSessions();
  store.revoke([(await cookies()).get(eggCookieName(eggId))?.value]);
  return store.issue(`egg:${eggId}`, credentialVersion(undefined, passwordHash), COOKIE_OPTS.maxAge * 1000);
}

export function eggCookieName(eggId: string): string {
  return `egg_${eggId}`;
}

export const COOKIE_OPTS = {
  httpOnly: true,
  sameSite: "lax" as const,
  path: "/",
  maxAge: 60 * 60 * 24 * 365,
  secure: process.env.NODE_ENV === "production",
};
