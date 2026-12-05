import { createHash, randomBytes } from "node:crypto";

const tokenHash = token => createHash("sha256").update(token).digest("hex");
const validToken = token => typeof token === "string" && /^s2_[A-Za-z0-9_-]{43}$/.test(token);

/** Only hashes of random bearer tokens are stored, separately from journal backups. */
export function createSessionStore(database) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS auth_sessions (
      token_hash TEXT PRIMARY KEY, scope TEXT NOT NULL, credential TEXT NOT NULL,
      group_id TEXT NOT NULL, expires_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS auth_sessions_group ON auth_sessions(group_id);
    CREATE INDEX IF NOT EXISTS auth_sessions_expiry ON auth_sessions(expires_at);
    CREATE TABLE IF NOT EXISTS auth_state (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  `);
  const get = database.prepare("SELECT * FROM auth_sessions WHERE token_hash = ?");
  const remove = database.prepare("DELETE FROM auth_sessions WHERE token_hash = ?");
  const purge = database.prepare("DELETE FROM auth_sessions WHERE expires_at <= ?");
  const removeGroup = database.prepare("DELETE FROM auth_sessions WHERE group_id = ?");
  const insert = database.prepare("INSERT INTO auth_sessions VALUES (?, ?, ?, ?, ?)");
  const count = database.prepare("SELECT COUNT(*) AS n FROM auth_sessions");
  const getVersion = database.prepare("SELECT value FROM auth_state WHERE key = 'credentials'");
  const setVersion = database.prepare("INSERT OR REPLACE INTO auth_state VALUES ('credentials', ?)");

  const syncConfiguration = database.transaction(version => {
    if (getVersion.get()?.value !== version) {
      database.prepare("DELETE FROM auth_sessions").run();
      setVersion.run(version);
    }
  });
  const issue = database.transaction((scope, credential, lifetimeMs, group = randomBytes(16).toString("hex"), now = Date.now()) => {
    if (!Number.isSafeInteger(lifetimeMs) || lifetimeMs <= 0) throw new Error("会话时长不合法");
    purge.run(now);
    if (count.get().n >= 10000) throw new Error("活动会话过多，请稍后再试");
    const token = `s2_${randomBytes(32).toString("base64url")}`;
    insert.run(tokenHash(token), scope, credential, group, now + lifetimeMs);
    return token;
  });
  function valid(token, scope, credential, now = Date.now()) {
    if (!validToken(token)) return false;
    const hash = tokenHash(token);
    const session = get.get(hash);
    if (!session) return false;
    if (session.expires_at <= now || session.credential !== credential) {
      remove.run(hash);
      return false;
    }
    return session.scope === scope;
  }
  const revoke = database.transaction(tokens => {
    for (const token of tokens) {
      if (!validToken(token)) continue;
      const session = get.get(tokenHash(token));
      if (session) removeGroup.run(session.group_id);
    }
  });
  return { syncConfiguration, issue, valid, revoke };
}
