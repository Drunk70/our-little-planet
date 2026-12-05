export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { initializeAuthSessions } = await import("./lib/auth");
    initializeAuthSessions();
    const { migrateLegacySomeday } = await import("./lib/eggs");
    migrateLegacySomeday();
  }
}
