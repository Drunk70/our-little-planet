import type { Metadata } from "next";
import "lxgw-wenkai-webfont/style.css";
import "@fontsource/caveat/400.css";
import "@fontsource/caveat/700.css";
import "@fontsource/baloo-2/500.css";
import "@fontsource/baloo-2/700.css";
import "@fontsource/zcool-xiaowei/400.css";
import "@fontsource/cormorant-garamond/500.css";
import "@fontsource/cormorant-garamond/600.css";
import "@fontsource/cormorant-garamond/700.css";
import "@fontsource/cormorant-garamond/600-italic.css";
import "./globals.css";
import { ToastProvider } from "@/components/Toast";
import { ChunkReloadGuard } from "@/components/ChunkReloadGuard";
import { DemoBadge } from "@/components/DemoBadge";
import { DEMO_RESET_MINUTES, IS_DEMO } from "@/lib/demo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { default: "我们的小星球", template: "%s · 我们的小星球" },
  description: "一本只属于我们俩的手账",
  robots: { index: false, follow: false },
};

/** 首帧定明暗与风格：存过偏好就用偏好，没存过明暗跟系统走、风格默认水彩绘本。放在 body 前面内联执行，避免首屏闪烁 */
const THEME_INIT = `try{var d=document.documentElement,t=localStorage.getItem("journal-theme");if(t==="dark"||(!t&&window.matchMedia("(prefers-color-scheme: dark)").matches))d.classList.add("dark");var s=localStorage.getItem("journal-style");d.dataset.style=s==="scrapbook"?"scrapbook":"storybook"}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN" data-style="storybook" suppressHydrationWarning className="h-full antialiased">
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT }} />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Noto+Serif+SC:wght@400;600;700&display=swap"
        />
        {/* 请求 OSS 图片/音频时不要带 Referer：桶开了防盗链，只认白名单域名和空 Referer，
            这样本地 localhost 调试、换域名部署都不会被 403 拦裂图 */}
        <meta name="referrer" content="no-referrer" />
      </head>
      <body className="flex min-h-full flex-col">
        {/* 水彩绘本滤镜：仅作用于纯装饰伪元素/笔刷标签，不直接套在内容容器上 */}
        <svg width="0" height="0" className="pointer-events-none fixed" aria-hidden>
          <defs>
            <filter id="storybook-sketch">
              <feTurbulence type="fractalNoise" baseFrequency="0.03" numOctaves="2" result="noise" />
              <feDisplacementMap in="SourceGraphic" in2="noise" scale="1.8" xChannelSelector="R" yChannelSelector="G" />
            </filter>
          </defs>
        </svg>
        {/* 水彩晕染底景：在最底层铺出柔和水彩花园色晕（手账模式下隐藏） */}
        <div className="watercolor-wash-bg" aria-hidden />
        {/* 纸张纹理：盖在最上层但不挡交互 */}
        <div className="grain" aria-hidden />
        <ChunkReloadGuard />
        {IS_DEMO && (
          <DemoBadge
            resetMinutes={DEMO_RESET_MINUTES}
            readerPassword={process.env.READER_PASSWORD ?? "0520"}
            authorPassword={process.env.AUTHOR_PASSWORD ?? "write-for-her"}
          />
        )}
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
