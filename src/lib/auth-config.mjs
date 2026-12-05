import { createHash, createHmac, timingSafeEqual } from "node:crypto";

const DEFAULTS = {
  secret: "insecure-dev-secret-change-me",
  reader: "0520",
  author: "write-for-her",
};

/** Production must fail closed, including when an environment value is empty. */
export function authConfiguration(env = process.env) {
  const config = {
    secret: env.AUTH_SECRET ?? DEFAULTS.secret,
    reader: env.READER_PASSWORD ?? DEFAULTS.reader,
    author: env.AUTHOR_PASSWORD ?? DEFAULTS.author,
  };
  if (env.NODE_ENV === "production") {
    const invalid = [];
    if (!env.AUTH_SECRET || config.secret.trim().length < 32 ||
        [DEFAULTS.secret, "change-me-to-a-long-random-string"].includes(config.secret)) invalid.push("AUTH_SECRET");
    for (const [role, key] of [["reader", "READER_PASSWORD"], ["author", "AUTHOR_PASSWORD"]]) {
      if (!env[key] || !config[role].trim() || config[role].length > 128 || config[role] === DEFAULTS[role]) invalid.push(key);
    }
    if (invalid.length) throw new Error(`生产认证配置缺失或使用示例值：${invalid.join(", ")}。请先配置 .env.local。`);
  }
  return config;
}

export function constantTimeEqual(a, b) {
  const digest = value => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(a), digest(b));
}

/** Changing either password or the secret invalidates every previous session. */
export function credentialVersion(config = authConfiguration(), extra = "") {
  return createHmac("sha256", config.secret).update(JSON.stringify(["sessions-v2", config.reader, config.author, extra])).digest("hex");
}
