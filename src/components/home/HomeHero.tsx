"use client";

import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowClockwise, Camera, MagnifyingGlassPlus } from "@phosphor-icons/react";
import { pickOf, tiltOf, NOTE_TONES, TAPE_TONES } from "@/lib/tilt";
import type { AlbumPhoto } from "@/lib/entries";
import { FlipPolaroid } from "@/components/home/FlipPolaroid";
import { StickyNote } from "@/components/journal/StickyNote";
import { Sticker } from "@/components/journal/Sticker";
import { Lightbox } from "@/components/album/Lightbox";
import { useJournalStyle } from "@/components/StyleToggle";
import { cn } from "@/lib/cn";

export type HeroQuote = { id: string; body: string; speaker: string | null };

/** 随机换到「另一张/另一句」：池子只有 1 个时保持不动 */
function randOther(cur: number, len: number): number {
  if (len < 2) return cur;
  const next = Math.floor(Math.random() * (len - 1));
  return next >= cur ? next + 1 : next;
}

/** 首页核心展区：
 *  - 手账模式（scrapbook）：歪斜大拍立得 + 叠放便利贴语录
 *  - 绘本模式（storybook）：对称双栏绘本展板——左侧古典拱门画框（支持3D翻面看手记） + 右侧《Florence》风格漫画对白板 */
export function HomeHero({ photos, quotes, author = false }: { photos: AlbumPhoto[]; quotes: HeroQuote[]; author?: boolean }) {
  const style = useJournalStyle();
  const reduce = useReducedMotion();

  // 灯箱里改过的描述回填这份本地状态，大拍立得/拱门画框跟着换字（不打扰服务端的随机翻牌顺序）
  const [pool, setPool] = useState(photos);
  const [idx, setIdx] = useState(0);
  const [qIdx, setQIdx] = useState(0);
  const [zoom, setZoom] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  // 翻着背面看字的时候也不许轮换走
  const [flipped, setFlipped] = useState(false);

  const onCaption = useCallback((id: string, caption: string | null) => {
    setPool((prev) => prev.map((p) => (p.id === id ? { ...p, caption } : p)));
  }, []);

  useEffect(() => {
    if (zoom !== null || paused || flipped || (pool.length < 2 && quotes.length < 2)) return;
    const timer = setInterval(() => {
      if (document.hidden) return;
      setIdx((i) => randOther(i, pool.length));
      setQIdx((i) => randOther(i, quotes.length));
    }, 5000);
    return () => clearInterval(timer);
  }, [zoom, paused, flipped, pool.length, quotes.length]);

  const nextQuote = useCallback(() => {
    setQIdx((i) => randOther(i, quotes.length));
  }, [quotes.length]);

  const photo = pool[idx];
  const quote = quotes[qIdx];
  const backNote = photo?.caption?.trim() || photo?.note?.trim() || "这一天，被好好收进了绘本里。";

  return (
    <div
      className={cn("relative mx-auto w-full", style === "storybook" ? "max-w-4xl" : "max-w-sm pb-10 lg:max-w-md")}
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
    >
      {style === "storybook" ? (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-12 md:items-stretch">
          {/* 左栏：古典拱门画窗（点击 3D 翻面看背面手记） */}
          <div className="md:col-span-7">
            <AnimatePresence mode="popLayout" initial={false}>
              {photo ? (
                <motion.div
                  key={photo.id}
                  initial={reduce ? false : { opacity: 0, y: 12, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={reduce ? { opacity: 0 } : { opacity: 0, y: -12, scale: 0.98 }}
                  transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                  className="h-full"
                >
                  <div
                    role="button"
                    tabIndex={0}
                    aria-label={flipped ? "翻回画框正面" : "翻看画框背面手记"}
                    onClick={() => setFlipped((f) => !f)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setFlipped((f) => !f);
                      }
                    }}
                    className="h-full cursor-pointer outline-none [perspective:1400px] focus-visible:ring-2 focus-visible:ring-rose/60 focus-visible:ring-offset-4"
                  >
                    <motion.div
                      className="relative h-full [transform-style:preserve-3d]"
                      initial={false}
                      animate={{ rotateY: flipped ? 180 : 0 }}
                      transition={reduce ? { duration: 0.15 } : { duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                    >
                      {/* 正面：拱门植物画框 */}
                      <div className="relative flex h-full flex-col justify-between rounded-t-[160px] rounded-b-3xl border-2 border-ink/20 bg-card p-4 pb-5 shadow-card [backface-visibility:hidden] sm:p-5 sm:pb-6">
                        <Sticker name="flower" className="pointer-events-none absolute left-4 top-6 z-10 size-7 -rotate-12 text-matcha" />
                        <Sticker name="sparkle" className="pointer-events-none absolute right-5 top-7 z-10 size-6 rotate-12 text-rose/80" />

                        <div className="relative aspect-[4/3] w-full overflow-hidden rounded-t-[140px] rounded-b-2xl border border-ink/15 bg-paper-warm">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={photo.thumbUrl ?? photo.url}
                            alt={photo.caption ?? "绘本插画照片"}
                            draggable={false}
                            className="h-full w-full object-cover"
                          />
                          {photo.liveVideo && (
                            <span
                              aria-hidden
                              className="absolute bottom-3 left-3 flex items-center gap-1 rounded-full bg-ink/55 px-2.5 py-0.5 text-[10px] font-bold tracking-[0.18em] text-paper/95 backdrop-blur"
                            >
                              <span className="size-1.5 rounded-full bg-rose" />
                              LIVE
                            </span>
                          )}
                        </div>

                        <div className="mt-4 text-center">
                          <p className="line-clamp-1 text-lg font-bold tracking-wide text-ink">
                            {photo.caption || "绘本里的一页日常"}
                          </p>
                          <p className="mt-1 flex items-center justify-center gap-2 font-round text-xs tracking-[0.18em] text-ink-soft">
                            <span>PLATE I</span>
                            <span>·</span>
                            <span>{photo.entryDate.replaceAll("-", ".")}</span>
                            <span>·</span>
                            <span>点画框翻看手记</span>
                          </p>
                        </div>
                      </div>

                      {/* 背面：手记与花朵水印 */}
                      <div
                        aria-hidden={!flipped}
                        className="absolute inset-0 flex flex-col items-center justify-center gap-5 rounded-t-[160px] rounded-b-3xl border-2 border-ink/20 bg-paper-warm px-7 py-8 text-center shadow-card [backface-visibility:hidden] [transform:rotateY(180deg)]"
                      >
                        <Sticker name="flower" className="pointer-events-none absolute bottom-5 right-6 size-9 rotate-12 text-matcha/45" />
                        <span className="text-xs font-bold tracking-[0.25em] text-rose-deep/80">✿ 背面手记</span>
                        <p className="max-h-40 overflow-hidden font-script text-2xl leading-snug text-ink sm:text-[1.7rem]">
                          {backNote}
                        </p>
                        <span className="datestamp">{photo.entryDate.replaceAll("-", ".")}</span>
                        <span className="flex items-center gap-1 font-round text-xs font-bold tracking-widest text-ink-soft/65">
                          <ArrowClockwise weight="bold" className="size-3.5" />
                          点一下翻回画框
                        </span>
                        <button
                          type="button"
                          aria-label="放大看这张照片"
                          onClick={(e) => {
                            e.stopPropagation();
                            setZoom(idx);
                          }}
                          className="absolute right-6 top-8 grid size-9 place-items-center rounded-full border border-ink/15 bg-card text-ink-soft transition hover:text-ink"
                        >
                          <MagnifyingGlassPlus weight="bold" className="size-4" />
                        </button>
                      </div>
                    </motion.div>
                  </div>
                </motion.div>
              ) : (
                <div className="flex h-full min-h-[280px] flex-col items-center justify-center gap-3 rounded-t-[160px] rounded-b-3xl border-2 border-ink/20 bg-card p-6 text-center shadow-card">
                  <Camera weight="duotone" className="size-10 text-ink-soft/70" />
                  <p className="text-sm text-ink-soft">第一幅画还在等待装进拱门画框里</p>
                </div>
              )}
            </AnimatePresence>
          </div>

          {/* 右栏：《Florence》风漫画分镜对白面板 */}
          <div className="md:col-span-5">
            <div className="flex h-full flex-col justify-between rounded-3xl border-2 border-ink/20 bg-card p-5 text-left shadow-card sm:p-6">
              <div className="flex items-center justify-between border-b border-dashed border-ink/15 pb-3">
                <span className="text-xs font-bold tracking-[0.2em] text-rose-deep">✿ 绘本对白 · DIALOGUE</span>
                <span className="rounded-full bg-rose-soft/70 px-2.5 py-0.5 font-round text-xs font-bold text-rose-deep">
                  No.{qIdx + 1}
                </span>
              </div>

              <div className="relative my-5 rounded-2xl border-2 border-ink/18 bg-paper-warm p-5 shadow-[4px_4px_0_var(--rose-soft)]">
                <span
                  aria-hidden
                  className="pointer-events-none absolute -bottom-2.5 left-7 size-4 rotate-45 border-b-2 border-r-2 border-ink/18 bg-paper-warm"
                />
                <span aria-hidden className="block font-serif text-3xl leading-none text-rose/75">
                  ❝
                </span>
                <AnimatePresence mode="wait" initial={false}>
                  {quote ? (
                    <motion.div
                      key={quote.id}
                      initial={reduce ? false : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={reduce ? { opacity: 0 } : { opacity: 0, y: -6 }}
                      transition={{ duration: 0.25 }}
                    >
                      <p className="mt-1 text-base leading-relaxed text-ink sm:text-lg">{quote.body}</p>
                      {quote.speaker && (
                        <p className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-ink/12 bg-card px-2.5 py-0.5 font-round text-xs font-bold text-ink-soft">
                          <span>✿</span>
                          <span>{quote.speaker}</span>
                        </p>
                      )}
                    </motion.div>
                  ) : (
                    <p className="mt-1 text-base text-ink-soft">这一页的对话还在路上，等着被记下来。</p>
                  )}
                </AnimatePresence>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                {quotes.length > 1 ? (
                  <button
                    type="button"
                    onClick={nextQuote}
                    className="inline-flex items-center gap-1.5 rounded-full border border-ink/15 bg-paper-warm px-3.5 py-2 text-xs font-bold text-ink transition hover:border-rose/50 hover:text-rose-deep active:scale-95"
                  >
                    <ArrowClockwise weight="bold" className="size-3.5" />
                    翻看下一句对白
                  </button>
                ) : (
                  <span className="text-xs text-ink-soft/70">绘本对白</span>
                )}
                {photo && (
                  <button
                    type="button"
                    onClick={() => setZoom(idx)}
                    className="inline-flex items-center gap-1 rounded-full px-3 py-2 text-xs font-bold text-rose-deep transition hover:bg-rose-soft/45"
                  >
                    <MagnifyingGlassPlus weight="bold" className="size-3.5" />
                    放大看图
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <>
          <AnimatePresence mode="popLayout" initial={false}>
            {photo && (
              <motion.div
                key={photo.id}
                initial={{ opacity: 0, y: 16, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -16, scale: 0.97 }}
                transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              >
                {/* 点一下翻到背面：手写的一句话 + 日期章；背面有「放大看」进灯箱 */}
                <FlipPolaroid
                  src={photo.thumbUrl ?? photo.url}
                  caption={photo.caption}
                  note={photo.note}
                  date={photo.entryDate}
                  alt={photo.caption ?? "随机翻到的一张拍立得"}
                  tilt={tiltOf(photo.id, 3)}
                  tone={pickOf(photo.id, TAPE_TONES)}
                  liveVideo={photo.liveVideo}
                  onZoom={() => setZoom(idx)}
                  onFlipChange={setFlipped}
                />
              </motion.div>
            )}
          </AnimatePresence>
          <Sticker name="heart" className="absolute -right-3 top-6 size-9 rotate-12 text-rose/80" />
          <Sticker name="star" className="absolute -left-5 top-1/3 size-7 -rotate-12 text-butter" />
          <Sticker name="flower" className="absolute -bottom-2 right-8 size-10 rotate-6 text-matcha" />
          <AnimatePresence initial={false}>
            {quote && (
              <motion.div
                key={quote.id}
                role="button"
                tabIndex={0}
                aria-label="再听一句"
                title="再听一句"
                initial={{ opacity: 0, rotate: 8, y: 10 }}
                animate={{ opacity: 1, rotate: 0, y: 0 }}
                exit={{ opacity: 0, rotate: -6, y: 8 }}
                transition={{ duration: 0.4 }}
                className="absolute -bottom-6 left-2 w-44 cursor-pointer outline-none transition-transform active:scale-95 focus-visible:ring-2 focus-visible:ring-rose/60 sm:-bottom-8 sm:-left-12 sm:w-48"
                onClick={nextQuote}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    nextQuote();
                  }
                }}
              >
                <StickyNote
                  text={quote.body.length > 42 ? quote.body.slice(0, 42) + "…" : quote.body}
                  speaker={quote.speaker}
                  tilt={3}
                  tone={pickOf(quote.id, NOTE_TONES)}
                >
                  {quotes.length > 1 && (
                    <p className="mt-2 flex items-center gap-1 font-round text-[11px] font-bold tracking-wider text-ink/45">
                      <ArrowClockwise weight="bold" className="size-3" />
                      再听一句
                    </p>
                  )}
                </StickyNote>
              </motion.div>
            )}
          </AnimatePresence>
          <p className="mt-8 text-center font-hand text-xs text-ink-soft/70 sm:hidden">
            点拍立得翻背面 · 点便签听下一句
          </p>
        </>
      )}

      <Lightbox
        photos={pool}
        index={zoom}
        onClose={() => setZoom(null)}
        onNav={(next) => setZoom(next)}
        canEdit={author}
        onCaptionChange={onCaption}
      />
    </div>
  );
}
