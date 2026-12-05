import { NextResponse } from "next/server";
import { COOKIE_OPTS, eggCookieName, startEggSession } from "@/lib/auth";
import { getEgg, getEggPasswordHash } from "@/lib/eggs";
import { todayLocal } from "@/lib/ids";
import { guardedUnlock } from "@/lib/loginGuard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 单个彩蛋解锁：必须已到揭晓日期 + 该彩蛋的密码正确 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const egg = getEgg(id);
  if (!egg) return NextResponse.json({ error: "这个彩蛋不存在" }, { status: 404 });
  if (todayLocal() < egg.revealDate) {
    return NextResponse.json({ error: "还没到打开的时候" }, { status: 403 });
  }
  const body = (await req.json().catch(() => null)) as { password?: unknown } | null;
  const passwordHash = getEggPasswordHash(id);
  if (!passwordHash) return NextResponse.json({ error: "这个彩蛋不存在" }, { status: 404 });
  const rejected = guardedUnlock(req, body?.password, passwordHash);
  if (rejected) return rejected;
  const res = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  res.cookies.set(eggCookieName(id), await startEggSession(id, passwordHash), COOKIE_OPTS);
  return res;
}
