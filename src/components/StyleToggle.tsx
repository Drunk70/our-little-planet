"use client";

import { useEffect, useState } from "react";
import { FlowerLotus, Notebook } from "@phosphor-icons/react";
import { cn } from "@/lib/cn";

export const STYLE_KEY = "journal-style";
export type JournalStyle = "storybook" | "scrapbook";

const STYLE_EVENT = "journal-style-change";

function readStyle(): JournalStyle {
  if (typeof document === "undefined") return "storybook";
  return document.documentElement.dataset.style === "scrapbook" ? "scrapbook" : "storybook";
}

/** 响应式读取当前风格：SSR 与首次水合阶段返回默认 `"storybook"`，挂载后同步真实偏好并监听切换事件 */
export function useJournalStyle(): JournalStyle {
  const [style, setStyle] = useState<JournalStyle>("storybook");

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setStyle(readStyle());
    const onSync = () => setStyle(readStyle());
    window.addEventListener(STYLE_EVENT, onSync);
    return () => window.removeEventListener(STYLE_EVENT, onSync);
  }, []);

  return style;
}

/** 风格切换器：默认「水彩绘本花园风（storybook）」，可一键切回原版「奶油纸质手账风（scrapbook）」。
 *  偏好存 localStorage，首帧由 layout 内联脚本写入 html[data-style]，避免首屏闪烁 */
export function StyleToggle({ className }: { className?: string }) {
  const [style, setStyle] = useState<JournalStyle | null>(null);

  useEffect(() => {
    // 水合可能把 html 属性恢复为服务端默认值，挂载后再恢复用户保存的偏好。
    try {
      const saved = localStorage.getItem(STYLE_KEY);
      if (saved === "storybook" || saved === "scrapbook") {
        document.documentElement.dataset.style = saved;
      }
    } catch {
      /* 存储不可用时沿用当前风格 */
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setStyle(readStyle());
    window.dispatchEvent(new Event(STYLE_EVENT));
    const onSync = () => setStyle(readStyle());
    window.addEventListener(STYLE_EVENT, onSync);
    return () => window.removeEventListener(STYLE_EVENT, onSync);
  }, []);

  function toggle() {
    const current = readStyle();
    const next: JournalStyle = current === "storybook" ? "scrapbook" : "storybook";
    document.documentElement.dataset.style = next;
    try {
      localStorage.setItem(STYLE_KEY, next);
    } catch {
      /* 私密模式存不了也不影响切换 */
    }
    setStyle(next);
    window.dispatchEvent(new Event(STYLE_EVENT));
  }

  const isStorybook = style !== "scrapbook";

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label="切换风格：水彩绘本花园 / 奶油纸质手账"
      title="切换风格：水彩绘本花园 / 奶油纸质手账"
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full border border-ink/12 bg-card/80 px-2.5 py-1 text-xs font-bold text-ink-soft transition hover:border-rose/40 hover:bg-rose-soft/40 hover:text-rose-deep active:scale-95",
        className
      )}
    >
      {style === null ? (
        <FlowerLotus weight="fill" className="size-3.5 opacity-0" />
      ) : isStorybook ? (
        <FlowerLotus weight="fill" className="size-3.5 text-rose-deep" />
      ) : (
        <Notebook weight="fill" className="size-3.5 text-rose-deep" />
      )}
      <span className={style === null ? "opacity-0" : undefined}>{isStorybook ? "绘本" : "手账"}</span>
    </button>
  );
}
