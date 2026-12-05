import type Database from "better-sqlite3";
export function isPasswordHash(value: unknown): boolean;
export function hashPassword(password: string): string;
export function verifyPassword(password: unknown, stored: string): boolean;
export function migrateEggPasswords(database: Database.Database): number;
