import { isAuthor, isReader } from "@/lib/auth";
import { getSettings, sectionVisibility } from "@/lib/settings";
import { TopNav } from "@/components/TopNav";
import { SiteFooter } from "@/components/SiteFooter";
import { BackToTop } from "@/components/BackToTop";
import {
  FestivalBanner,
  FestivalParticles,
  FestivalRunningHeader,
  FestivalShellDecorations,
} from "@/components/FestivalAtmosphere";

function CornerVine({ className }: { className: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      aria-hidden
      className={`storybook-only pointer-events-none absolute size-10 text-matcha/70 sm:size-12 ${className}`}
      fill="none"
    >
      <path d="M6 40 C8 22, 18 12, 40 6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M16 26 C10 22, 9 16, 15 15 C18 19, 18 23, 16 26 Z" fill="currentColor" fillOpacity="0.45" />
      <path d="M26 16 C22 10, 26 7, 30 11 C29 14, 28 16, 26 16 Z" fill="var(--color-rose)" fillOpacity="0.65" />
      <circle cx="9" cy="9" r="2.2" fill="var(--color-rose)" fillOpacity="0.65" />
    </svg>
  );
}

/** 手账本组：不登录也能进（访客模式，只看得到标了公开的栏目和内容）；
 *  她专属的部分在数据层拦——各页查询按访客身份过滤，未公开的内容根本不会渲染 */
export default async function BookLayout({ children }: { children: React.ReactNode }) {
  const [reader, author, settings] = [await isReader(), await isAuthor(), getSettings()];

  return (
    <>
      <TopNav
        title={settings.title}
        author={author}
        reader={reader}
        sections={sectionVisibility(settings)}
        startDate={settings.startDate}
      />
      <main className="relative mx-auto w-full max-w-6xl flex-1 px-3.5 pb-24 sm:px-6 md:pb-10">
        <div className="storybook-shell">
          <FestivalShellDecorations startDate={settings.startDate} />
          <CornerVine className="left-2.5 top-2.5" />
          <CornerVine className="right-2.5 top-2.5 -scale-x-100" />
          <CornerVine className="bottom-2.5 left-2.5 -scale-y-100" />
          <CornerVine className="bottom-2.5 right-2.5 -scale-x-100 -scale-y-100" />

          <div className="storybook-only mb-4 flex items-center justify-center gap-3 text-center">
            <span className="h-px w-8 bg-ink/15 sm:w-14" />
            <FestivalRunningHeader startDate={settings.startDate} />
            <span className="h-px w-8 bg-ink/15 sm:w-14" />
          </div>

          <FestivalBanner startDate={settings.startDate} />
          {children}
        </div>
      </main>
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <SiteFooter reader={reader} />
      </div>
      <BackToTop />
      <FestivalParticles startDate={settings.startDate} />
    </>
  );
}
