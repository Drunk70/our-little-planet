import { cookies, headers } from "next/headers";
import { db } from "./db";
import { newId, nowISO } from "./ids";
import { AUTHOR_COOKIE, READER_COOKIE } from "./auth";

/** 访客记录：未登录（没有读者/作者 cookie）的人打开过哪些页。
 *  只能识别到 IP 层面——IP 再解析出大概的城市和运营商（查一次公开 GeoIP
 *  接口后落库缓存），拿不到手机号/账号这类精确身份。
 *  爬虫按 User-Agent 识别并打标，统计里默认排除。 */

const BOT_RE = /(bot|crawler|spider|slurp|curl|wget|headless|python-requests|facebookexternalhit|lighthouse|pagespeed|semrush|mj12|ahrefs|yandex|bingpreview|applebot)/i;
const PRIVATE_IP_RE = /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1|fc00:|fe80:|localhost)/i;

/** 扫描器常用的一种伪装 UA：到 AppleWebKit/x.x 就截然而止，后面没有
 *  Chrome/Safari 版本号——真浏览器不会这样。华为云等机房扫描器就爱用 */
const TRUNCATED_UA_RE = /AppleWebKit\/[\d.]+\s*$/i;

/** 同一 IP 刷新同一页的去重窗口：30 秒内的重复打开不重复计数 */
const DEDUPE_MS = 30_000;

/** 记一次访客打开（各页面顶部调用：仅未登录访客；整页加载和站内软导航都会进页面，
 *  所以放页面里才抓得住「点了导航标签翻页」的轨迹） */
export async function recordGuestVisitFor(path: string): Promise<void> {
  try {
    const h = await headers();
    // 链接预取不算「有人打开」（预取请求带专门的头，页面也会被执行）
    if (h.get("next-router-prefetch") === "1") return;
    const c = await cookies();
    if (c.get(READER_COOKIE)?.value || c.get(AUTHOR_COOKIE)?.value) return;
    const ip =
      h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
    recordGuestVisit(ip, path, h.get("user-agent"));
  } catch {
    /* 记录失败不影响页面渲染 */
  }
}

export function looksLikeBot(ua: string | null): boolean {
  return Boolean(ua && (BOT_RE.test(ua) || TRUNCATED_UA_RE.test(ua.trim())));
}

/** 记一次访客打开（根布局里调用：仅未登录访客、仅整页加载） */
export function recordGuestVisit(ip: string, path: string, ua: string | null): void {
  if (!ip || !path.startsWith("/")) return;
  if (path.startsWith("/api") || path.startsWith("/_next")) return;
  const bot = looksLikeBot(ua) ? 1 : 0;
  // 30 秒内同 IP 同页的重复请求（手抖刷新）不重复记
  const since = new Date(Date.now() - DEDUPE_MS).toISOString();
  const dup = db
    .prepare("SELECT 1 FROM guest_visits WHERE ip = ? AND path = ? AND created_at >= ? LIMIT 1")
    .get(ip, path, since);
  if (dup) return;
  db.prepare("INSERT INTO guest_visits (id, ip, path, ua, bot, created_at) VALUES (?, ?, ?, ?, ?, ?)").run(
    newId(),
    ip,
    path.slice(0, 120),
    ua ? ua.slice(0, 200) : null,
    bot,
    nowISO()
  );
}

/** UA → 设备标签（后台展示用） */
export function deviceOf(ua: string | null): string {
  if (!ua) return "未知设备";
  if (/OpenHarmony|HarmonyOS/i.test(ua)) return "手机·鸿蒙";
  if (/iPhone|iPod/i.test(ua)) return "手机·iPhone";
  if (/Android/i.test(ua) && /Mobile/i.test(ua)) return "手机·安卓";
  if (/Android/i.test(ua)) return "平板/安卓";
  if (/iPad|Tablet/i.test(ua)) return "平板";
  if (/Macintosh/i.test(ua)) return "电脑·Mac";
  if (/Windows/i.test(ua)) return "电脑·Windows";
  if (/Linux/i.test(ua)) return "电脑·Linux";
  return "其他设备";
}

export type VisitorRow = {
  ip: string;
  visits: number;
  firstAt: string;
  lastAt: string;
  device: string;
  /** 最近看过的页面（去重，新的在前） */
  paths: string[];
  /** 这个 IP 的记录里爬虫占的比重（>0 说明至少混有爬虫） */
  bots: number;
};

export type VisitLog = { ip: string; path: string; ua: string | null; bot: boolean; createdAt: string; device: string };

export function visitorStats(): {
  uv: number;
  pv: number;
  todayUv: number;
  todayPv: number;
  botPv: number;
  visitors: VisitorRow[];
  recent: VisitLog[];
} {
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const todayIso = todayStart.toISOString();

  const total = db
    .prepare("SELECT COUNT(*) pv, COUNT(DISTINCT ip) uv FROM guest_visits WHERE bot = 0")
    .get() as { pv: number; uv: number };
  const today = db
    .prepare("SELECT COUNT(*) pv, COUNT(DISTINCT ip) uv FROM guest_visits WHERE bot = 0 AND created_at >= ?")
    .get(todayIso) as { pv: number; uv: number };
  const bots = (db.prepare("SELECT COUNT(*) n FROM guest_visits WHERE bot = 1").get() as { n: number }).n;

  const byIp = db
    .prepare(
      `SELECT ip, COUNT(*) visits, MIN(created_at) firstAt, MAX(created_at) lastAt, SUM(bot) bots
       FROM guest_visits GROUP BY ip ORDER BY lastAt DESC LIMIT 200`
    )
    .all() as { ip: string; visits: number; firstAt: string; lastAt: string; bots: number }[];
  // 每个 IP 最近看过的页面（从最近的 400 条里归并，够用了）
  const recentRows = db
    .prepare("SELECT ip, path, ua, bot, created_at FROM guest_visits ORDER BY created_at DESC LIMIT 400")
    .all() as { ip: string; path: string; ua: string | null; bot: number; created_at: string }[];
  const pathsByIp = new Map<string, string[]>();
  const uaByIp = new Map<string, string>();
  for (const r of recentRows) {
    const list = pathsByIp.get(r.ip) ?? [];
    if (!list.includes(r.path) && list.length < 5) list.push(r.path);
    pathsByIp.set(r.ip, list);
    if (!uaByIp.has(r.ip)) uaByIp.set(r.ip, r.ua ?? "");
  }

  const visitors: VisitorRow[] = byIp.map((r) => ({
    ip: r.ip,
    visits: r.visits,
    firstAt: r.firstAt,
    lastAt: r.lastAt,
    device: deviceOf(uaByIp.get(r.ip) ?? null),
    paths: pathsByIp.get(r.ip) ?? [],
    bots: r.bots,
  }));

  const recent: VisitLog[] = recentRows.slice(0, 50).map((r) => ({
    ip: r.ip,
    path: r.path,
    ua: r.ua,
    bot: r.bot === 1,
    createdAt: r.created_at,
    device: deviceOf(r.ua),
  }));

  return { uv: total.uv, pv: total.pv, todayUv: today.uv, todayPv: today.pv, botPv: bots, visitors, recent };
}

/* ---- 城市信息只使用已有本地缓存，访客 IP 不再发送给第三方 ---- */

export type GeoInfo = { city: string; region: string | null; isp: string | null };

function isPrivateIp(ip: string): boolean {
  return PRIVATE_IP_RE.test(ip) || ip.startsWith("::ffff:127.");
}

export function geoFromCache(ips: string[]): Map<string, GeoInfo> {
  const out = new Map<string, GeoInfo>();
  const uniq = [...new Set(ips)].slice(0, 60);
  if (!uniq.length) return out;
  const rows = db.prepare(`SELECT ip, city, region, isp, ok FROM guest_geo WHERE ip IN (${uniq.map(() => "?").join(",")})`)
    .all(...uniq) as { ip: string; city: string | null; region: string | null; isp: string | null; ok: number }[];
  const cached = new Map(rows.map(r => [r.ip, r]));
  for (const ip of uniq) {
    const row = cached.get(ip);
    out.set(ip, isPrivateIp(ip)
      ? { city: "本地/内网", region: null, isp: null }
      : row?.ok === 1
        ? { city: row.city ?? "未知城市", region: row.region, isp: row.isp }
        : { city: "未知城市", region: null, isp: null });
  }
  return out;
}
