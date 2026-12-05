import { NextResponse } from "next/server";
import { isAuthor } from "@/lib/auth";
import { isAcceptedFile, saveLocalDirect } from "@/lib/media";
import { storageMode } from "@/lib/storage";
import { UploadError } from "@/lib/media-io.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 上传第二步（仅本地模式）：浏览器 PUT 文件体到服务器落盘。
 *  OSS 模式不走这里（直传 OSS），配置了 OSS 时此端点直接拒绝 */
export async function PUT(req: Request) {
  if (storageMode() === "oss") {
    return NextResponse.json({ error: "OSS 模式下请直传 OSS" }, { status: 400 });
  }
  if (!(await isAuthor())) {
    return NextResponse.json({ error: "先去 /write 输入作者口令" }, { status: 401 });
  }
  const url = new URL(req.url);
  const mediaId = url.searchParams.get("mediaId") ?? "";
  const mime = url.searchParams.get("mime") ?? "";
  const name = url.searchParams.get("name") ?? "";
  if (!/^[a-f0-9]{8,16}$/.test(mediaId)) {
    return NextResponse.json({ error: "mediaId 不合法" }, { status: 400 });
  }
  if (!isAcceptedFile(mime, name)) {
    return NextResponse.json({ error: "只支持照片、视频和音频文件，不支持 HTML 或 SVG" }, { status: 415 });
  }
  try {
    const { filename, bytes } = await saveLocalDirect(mediaId, mime, name, req);
    return NextResponse.json({ ok: true, key: `media/${filename}`, bytes });
  } catch (error) {
    return NextResponse.json({ error: error instanceof UploadError ? error.message : "上传没有完成，请重试" }, { status: error instanceof UploadError ? error.status : 400 });
  }
}
