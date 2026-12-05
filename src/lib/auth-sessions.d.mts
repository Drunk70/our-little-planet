import type Database from "better-sqlite3";
export function createSessionStore(database: Database.Database): {
  syncConfiguration(version: string): void;
  issue(scope: string, credential: string, lifetimeMs: number, group?: string, now?: number): string;
  valid(token: string | undefined, scope: string, credential: string, now?: number): boolean;
  revoke(tokens: (string | undefined)[]): void;
};
