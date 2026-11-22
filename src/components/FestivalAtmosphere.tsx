"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { X } from "@phosphor-icons/react";
import { useReducedMotion } from "motion/react";
import { cn } from "@/lib/cn";
import {
  detectAutoFestival,
  type FestivalId,
  type FestivalInfo,
} from "@/lib/special-days";

function subscribeNoop(): () => void {
  return () => {};
}

function readClientTodayYmd(): string {
  const n = new Date();
  const y = n.getFullYear();
  const m = String(n.getMonth() + 1).padStart(2, "0");
  const d = String(n.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getServerTodayYmd(): string {
  return "";
}

/** 响应式按真实日期检测当前生效的节日信息，并同步 html[data-festival] */
export function useActiveFestival(startDate = ""): FestivalInfo | null {
  const today = useSyncExternalStore(subscribeNoop, readClientTodayYmd, getServerTodayYmd);

  const active = useMemo(
    () => (today ? detectAutoFestival(today, startDate) : null),
    [today, startDate]
  );

  useEffect(() => {
    if (!today) return;
    if (active) {
      document.documentElement.dataset.festival = active.id;
    } else {
      delete document.documentElement.dataset.festival;
    }
  }, [active, today]);

  return active;
}

/** 圣诞冬青叶、红果与金铃角标装饰 SVG */
function HollySprig({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 88 64" aria-hidden className={className} fill="none">
      {/* 松枝 */}
      <path d="M8 14 C24 18, 38 22, 54 14" stroke="#3E6B4C" strokeWidth="2.2" strokeLinecap="round" />
      {/* 冬青锯齿叶 */}
      <path
        d="M14 20 Q22 10 34 15 Q29 22 33 27 Q22 25 14 20 Z"
        fill="#4A7A58"
        stroke="#2E5439"
        strokeWidth="1.2"
      />
      <path
        d="M36 22 Q46 11 58 18 Q51 25 53 31 Q43 28 36 22 Z"
        fill="#5E8C6A"
        stroke="#2E5439"
        strokeWidth="1.2"
      />
      {/* 圣诞金铃 */}
      <path
        d="M58 22 C58 17, 66 17, 66 22 L69 34 C64 36, 60 36, 55 34 Z"
        fill="#E5B95C"
        stroke="#A47924"
        strokeWidth="1.2"
      />
      <circle cx="62" cy="36" r="2.2" fill="#A47924" />
      {/* 冬青红果 */}
      <circle cx="31" cy="24" r="4" fill="#C84B52" />
      <circle cx="38" cy="28" r="3.6" fill="#A33239" />
      <circle cx="34" cy="19" r="3.2" fill="#DC666C" />
      <circle cx="30" cy="22.8" r="1" fill="#FFF7F6" fillOpacity="0.8" />
    </svg>
  );
}

/** 恋爱节日玫瑰花束角标 SVG */
function RomanceFloral({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 72 56" aria-hidden className={className} fill="none">
      <path d="M12 42 C22 30, 34 22, 52 18" stroke="#6E9A74" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M22 34 C16 28, 17 20, 24 22 C26 26, 25 31, 22 34 Z" fill="#8DB992" />
      <circle cx="46" cy="20" r="8.5" fill="#F2BAC0" />
      <circle cx="48" cy="18" r="5.2" fill="#DE7D82" />
      <circle cx="47" cy="17.5" r="2.3" fill="#B94B57" />
      <circle cx="30" cy="19" r="3" fill="#F5C6CE" />
    </svg>
  );
}

/** 纪念日星冕角标 SVG */
function AnniversarySpark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 72 56" aria-hidden className={className} fill="none">
      <path
        d="M34 8 L37.5 18.5 L48 22 L37.5 25.5 L34 36 L30.5 25.5 L20 22 L30.5 18.5 Z"
        fill="#E5B95C"
        fillOpacity="0.9"
      />
      <path
        d="M55 12 L56.8 16.2 L61 18 L56.8 19.8 L55 24 L53.2 19.8 L49 18 L53.2 16.2 Z"
        fill="#DE7D82"
        fillOpacity="0.85"
      />
      <circle cx="18" cy="36" r="2.5" fill="#E5B95C" fillOpacity="0.7" />
    </svg>
  );
}

/** 新年灯笼与烟花角标 SVG */
function NewYearEmblem({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 72 56" aria-hidden className={className} fill="none">
      <line x1="36" y1="4" x2="36" y2="12" stroke="#B6842C" strokeWidth="1.6" />
      <rect x="26" y="12" width="20" height="22" rx="9" fill="#D4504A" stroke="#F0C264" strokeWidth="1.6" />
      <line x1="36" y1="12" x2="36" y2="34" stroke="#F0C264" strokeWidth="1" strokeOpacity="0.75" />
      <line x1="32" y1="34" x2="31" y2="45" stroke="#D4504A" strokeWidth="1.5" />
      <line x1="36" y1="34" x2="36" y2="47" stroke="#F0C264" strokeWidth="1.5" />
      <line x1="40" y1="34" x2="41" y2="45" stroke="#D4504A" strokeWidth="1.5" />
      <circle cx="56" cy="18" r="2" fill="#F0C264" />
      <circle cx="16" cy="24" r="1.8" fill="#F0C264" />
    </svg>
  );
}

function FestivalCornerGraphic({ id, flip = false }: { id: FestivalId; flip?: boolean }) {
  const cls = cn("pointer-events-none size-14 shrink-0 sm:size-16", flip && "-scale-x-100");
  if (id === "christmas") return <HollySprig className={cls} />;
  if (id === "romance") return <RomanceFloral className={cls} />;
  if (id === "anniversary") return <AnniversarySpark className={cls} />;
  return <NewYearEmblem className={cls} />;
}

/** 绘本外壳顶部页眉文字：节日激活时替换为节日限定书眉 */
export function FestivalRunningHeader({ startDate = "" }: { startDate?: string }) {
  const active = useActiveFestival(startDate);
  const text = active ? active.runningHeader : "✦ OUR LITTLE PLANET · 秘密花园绘本 ✦";
  return (
    <span className="text-[11px] font-semibold tracking-[0.28em] text-ink-soft/80">
      {text}
    </span>
  );
}

/** 圣诞节等节日启用时的角落冬青挂饰与顶部积雪镶边（绘本外框内部渲染） */
export function FestivalShellDecorations({ startDate = "" }: { startDate?: string }) {
  const active = useActiveFestival(startDate);
  if (!active || active.id !== "christmas") return null;

  return (
    <>
      <div className="festival-snow-cap storybook-only" aria-hidden />
      <HollySprig className="pointer-events-none absolute left-2 top-1.5 z-10 size-14 sm:left-4 sm:top-2 sm:size-18" />
      <HollySprig className="pointer-events-none absolute right-2 top-1.5 z-10 size-14 -scale-x-100 sm:right-4 sm:top-2 sm:size-18" />
    </>
  );
}

/** 页面顶部的节日限定题头横幅（仅在对应节日或纪念日当天显示，可本次会话暂收） */
export function FestivalBanner({ startDate = "" }: { startDate?: string }) {
  const active = useActiveFestival(startDate);
  const [dismissedFor, setDismissedFor] = useState<FestivalId | null>(null);

  if (!active || dismissedFor === active.id) return null;

  return (
    <div
      role="region"
      aria-label={active.label}
      className="relative mb-6 overflow-hidden rounded-2xl border border-rose/30 bg-card/90 px-4 py-3.5 shadow-sm sm:px-6 sm:py-4"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_12%_20%,color-mix(in_srgb,var(--rose-soft)_65%,transparent)_0%,transparent_48%),radial-gradient(circle_at_88%_80%,color-mix(in_srgb,var(--matcha)_35%,transparent)_0%,transparent_45%)]"
      />
      <div className="relative flex flex-col items-center justify-between gap-3 text-center sm:flex-row sm:text-left">
        <div className="flex items-center gap-3">
          <FestivalCornerGraphic id={active.id} />
          <div>
            <p className="inline-flex items-center gap-1.5 rounded-full bg-rose-soft/85 px-2.5 py-0.5 font-round text-[11px] font-bold tracking-wider text-rose-deep">
              {active.badge}
            </p>
            <h2 className="mt-1 font-hand text-lg font-bold text-ink sm:text-xl">{active.title}</h2>
            <p className="mt-0.5 text-xs leading-relaxed text-ink-soft sm:text-sm">{active.subtitle}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setDismissedFor(active.id)}
          aria-label="暂收节日横幅"
          title="暂收横幅（保留节日配色与飘落特效）"
          className="grid size-7 shrink-0 place-items-center rounded-full text-ink-soft/75 transition hover:bg-ink/5 hover:text-ink"
        >
          <X weight="bold" className="size-3.5" />
        </button>
      </div>
    </div>
  );
}

type ParticleSpec = {
  id: number;
  left: number;
  size: number;
  dur: number;
  delay: number;
  sway: number;
  opacity: number;
  kind: "shape" | "dot";
};

// 确定性伪随机生成 32 个飘落/浮升粒子，确保跨渲染稳定且刷新即见全屏分布（负 delay）
const PARTICLES: ParticleSpec[] = Array.from({ length: 32 }, (_, i) => {
  const seed = (n: number) => {
    const x = Math.sin((i + 1) * 78.233 + n * 19.19) * 43758.5453;
    return x - Math.floor(x);
  };
  return {
    id: i,
    left: 2 + seed(1) * 96,
    size: 8 + seed(2) * 14,
    dur: 9 + seed(3) * 10,
    delay: -(seed(4) * 16),
    sway: (seed(5) - 0.5) * 90,
    opacity: 0.45 + seed(6) * 0.45,
    kind: i % 3 === 2 ? "dot" : "shape",
  };
});

function ParticleGlyph({ festival, size, kind }: { festival: FestivalId; size: number; kind: "shape" | "dot" }) {
  if (festival === "christmas") {
    if (kind === "dot") {
      return (
        <span
          className="block rounded-full bg-white shadow-[0_0_6px_rgba(92,132,165,0.65),0_0_3px_rgba(255,255,255,0.95)]"
          style={{ width: Math.max(5, size * 0.42), height: Math.max(5, size * 0.42) }}
        />
      );
    }
    return (
      <svg viewBox="0 0 24 24" style={{ width: size, height: size }} className="text-white drop-shadow-[0_1px_2.5px_rgba(84,122,155,0.7)]" fill="none">
        <path
          d="M12 2v20M2 12h20M4.9 4.9l14.2 14.2M19.1 4.9L4.9 19.1M10 4l2 2 2-2M10 20l2-2 2 2M4 10l2 2-2 2M20 10l-2 2 2 2"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (festival === "romance") {
    const fill = kind === "dot" ? "#F5B8C0" : "#E59095";
    return (
      <svg viewBox="0 0 24 24" style={{ width: size, height: size }} fill="none">
        <path
          d="M12 3 C17 6, 19 13, 14 19 C11 21, 7 18, 7 13 C7 8, 9 5, 12 3 Z"
          fill={fill}
          fillOpacity="0.85"
        />
      </svg>
    );
  }

  if (festival === "anniversary") {
    return (
      <svg viewBox="0 0 24 24" style={{ width: size, height: size }} fill="none">
        <path
          d="M12 2 L14.2 9.8 L22 12 L14.2 14.2 L12 22 L9.8 14.2 L2 12 L9.8 9.8 Z"
          fill={kind === "dot" ? "#F6D983" : "#E5B552"}
        />
      </svg>
    );
  }

  // newyear: 暖金与朱砂火星星尘
  return (
    <span
      className="block rounded-full"
      style={{
        width: Math.max(5, size * 0.45),
        height: Math.max(5, size * 0.45),
        background: kind === "dot" ? "#F7D36A" : "#E8685A",
        boxShadow: kind === "dot" ? "0 0 10px rgba(247, 211, 106, 0.9)" : "0 0 8px rgba(232, 104, 90, 0.8)",
      }}
    />
  );
}

type FireworkSpec = {
  id: number;
  left: number;
  top: number;
  size: number;
  dur: number;
  delay: number;
  color: string;
  accent: string;
};

const FIREWORK_PALETTES = [
  { color: "#D94E41", accent: "#FAD36A" },
  { color: "#E29B1E", accent: "#FFF1B8" },
  { color: "#DF5E7E", accent: "#FAD980" },
  { color: "#E87A35", accent: "#FFE596" },
  { color: "#C94763", accent: "#F8CE6E" },
] as const;

const FIREWORKS: FireworkSpec[] = Array.from({ length: 7 }, (_, i) => {
  const seed = (n: number) => {
    const x = Math.sin((i + 1) * 91.73 + n * 37.13) * 43758.5453;
    return x - Math.floor(x);
  };
  const pal = FIREWORK_PALETTES[i % FIREWORK_PALETTES.length];
  // 尽量落在画面左右两侧或顶部留白处，避免压住正中标题文字
  const edgeX = i % 2 === 0 ? 6 + seed(1) * 20 : 74 + seed(1) * 20;
  return {
    id: i,
    left: i === 3 ? 48 + (seed(1) - 0.5) * 16 : edgeX,
    top: 8 + seed(2) * 46,
    size: 56 + seed(3) * 38,
    dur: 3.4 + seed(4) * 1.6,
    delay: -(seed(5) * 4.5),
    color: pal.color,
    accent: pal.accent,
  };
});

const FIREWORK_RAYS = Array.from({ length: 12 }, (_, i) => i * 30);

function NewYearFireworks() {
  return (
    <div className="absolute inset-0 opacity-65">
      {FIREWORKS.map((fw) => (
        <div
          key={fw.id}
          className="absolute -translate-x-1/2 -translate-y-1/2"
          style={
            {
              left: `${fw.left}%`,
              top: `${fw.top}%`,
              width: fw.size,
              height: fw.size,
              "--fw-dur": `${fw.dur}s`,
              "--fw-delay": `${fw.delay}s`,
            } as React.CSSProperties
          }
        >
          {/* 升空尾迹 */}
          <span
            className="festival-fw-trail absolute left-1/2 top-1/2 h-9 w-px -translate-x-1/2 rounded-full"
            style={{
              background: `linear-gradient(to bottom, ${fw.accent}, ${fw.color}, transparent)`,
            }}
          />

          {/* 爆开中心闪光 */}
          <span
            className="festival-fw-core absolute left-1/2 top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{
              background: `radial-gradient(circle, ${fw.accent} 0%, ${fw.color} 55%, transparent 75%)`,
            }}
          />

          {/* 放射状烟花束 */}
          <div className="festival-fw-bloom absolute inset-0">
            {FIREWORK_RAYS.map((deg) => (
              <span
                key={deg}
                className="absolute left-1/2 top-1/2 h-1/2 w-[1.5px] origin-top -translate-x-1/2"
                style={{ transform: `rotate(${deg}deg)` }}
              >
                <span
                  className="block h-[74%] w-full rounded-full"
                  style={{
                    background: `linear-gradient(to bottom, transparent 15%, ${fw.color} 65%, ${fw.accent} 100%)`,
                  }}
                />
                <span
                  className="mx-auto -mt-0.5 block size-1 rounded-full"
                  style={{
                    background: fw.accent,
                    boxShadow: `0 0 6px ${fw.color}, 0 0 3px ${fw.accent}`,
                  }}
                />
              </span>
            ))}

            {/* 内圈短簇花芯 */}
            {FIREWORK_RAYS.map((deg) => (
              <span
                key={`inner-${deg}`}
                className="absolute left-1/2 top-1/2 h-[26%] w-px origin-top -translate-x-1/2"
                style={{ transform: `rotate(${deg + 15}deg)` }}
              >
                <span
                  className="mx-auto mt-[76%] block size-0.5 rounded-full"
                  style={{
                    background: fw.color,
                    boxShadow: `0 0 4px ${fw.accent}`,
                  }}
                />
              </span>
            ))}
          </div>
        </div>
      ))}

      {/* 少量升空金粉火星衬底 */}
      {PARTICLES.slice(0, 12).map((p) => (
        <span
          key={`ny-ember-${p.id}`}
          className="festival-particle-rise absolute"
          style={
            {
              left: `${p.left}%`,
              top: "105%",
              opacity: p.opacity * 0.65,
              "--fp-dur": `${p.dur}s`,
              "--fp-delay": `${p.delay}s`,
              "--fp-sway": `${p.sway}px`,
            } as React.CSSProperties
          }
        >
          <ParticleGlyph festival="newyear" size={p.size} kind={p.kind} />
        </span>
      ))}
    </div>
  );
}

/** 全站节日期间飘落/浮升氛围粒子（遵守系统 prefers-reduced-motion 设置） */
export function FestivalParticles({ startDate = "" }: { startDate?: string }) {
  const active = useActiveFestival(startDate);
  const reduce = useReducedMotion();

  if (!active || reduce) return null;

  if (active.id === "newyear") {
    return (
      <div aria-hidden className="pointer-events-none fixed inset-0 z-30 overflow-hidden">
        <NewYearFireworks />
      </div>
    );
  }

  const rising = active.id === "anniversary";
  const animClass = rising
    ? "festival-particle-rise"
    : active.id === "romance"
      ? "festival-particle-petal"
      : "festival-particle-snow";

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
      {PARTICLES.map((p) => (
        <span
          key={`${active.id}-${p.id}`}
          className={cn("absolute", animClass)}
          style={
            {
              left: `${p.left}%`,
              top: rising ? "105%" : "-5%",
              opacity: p.opacity,
              "--fp-dur": `${p.dur}s`,
              "--fp-delay": `${p.delay}s`,
              "--fp-sway": `${p.sway}px`,
            } as React.CSSProperties
          }
        >
          <ParticleGlyph festival={active.id} size={p.size} kind={p.kind} />
        </span>
      ))}
    </div>
  );
}
