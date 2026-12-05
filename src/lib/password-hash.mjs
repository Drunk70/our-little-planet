import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

const FORMAT = /^scrypt-v1\$([a-f0-9]{32})\$([a-f0-9]{64})$/;
const options = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
export function isPasswordHash(value) {
  return typeof value === "string" && FORMAT.test(value);
}
export function hashPassword(password) {
  if (typeof password !== "string" || !password.length || password.length > 128) throw new Error("彩蛋密码须为 1–128 个字符");
  const salt = randomBytes(16).toString("hex");
  return `scrypt-v1$${salt}$${scryptSync(password, salt, 32, options).toString("hex")}`;
}
export function verifyPassword(password, stored) {
  if (typeof password !== "string" || !password.length || password.length > 128) return false;
  const match = typeof stored === "string" && stored.match(FORMAT);
  if (!match) return false;
  return timingSafeEqual(scryptSync(password, match[1], 32, options), Buffer.from(match[2], "hex"));
}
/** Preserve existing passwords while replacing plaintext values atomically. */
export function migrateEggPasswords(database) {
  database.pragma("secure_delete = ON");
  return database.transaction(() => {
    const update = database.prepare("UPDATE eggs SET password = ? WHERE id = ?");
    let migrated = 0;
    for (const row of database.prepare("SELECT id, password FROM eggs").all()) {
      if (isPasswordHash(row.password)) continue;
      update.run(hashPassword(row.password), row.id);
      migrated++;
    }
    return migrated;
  })();
}
