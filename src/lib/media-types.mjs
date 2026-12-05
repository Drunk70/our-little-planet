const EXT_BY_MIME = Object.freeze({
  "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "image/gif": ".gif",
  "image/heic": ".heic", "image/heif": ".heif", "image/avif": ".avif",
  "video/mp4": ".mp4", "video/quicktime": ".mov", "video/webm": ".webm",
  "audio/mp4": ".m4a", "audio/x-m4a": ".m4a", "audio/aac": ".aac", "audio/mpeg": ".mp3",
  "audio/wav": ".wav", "audio/x-wav": ".wav", "audio/webm": ".webm", "audio/ogg": ".ogg",
  "audio/flac": ".flac", "audio/x-flac": ".flac",
});
const MIME_BY_EXT = { ".jpeg": "image/jpeg", ...Object.fromEntries(Object.entries(EXT_BY_MIME).map(([mime, ext]) => [ext, mime])) };
// A .webm filename without a MIME type is treated as video, as before.
MIME_BY_EXT[".webm"] = "video/webm";
export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024 * 1024;
export const MAX_HEIC_UPLOAD_BYTES = 64 * 1024 * 1024;
export function normalizeMime(mime, name) {
  const type = typeof mime === "string" ? mime.split(";", 1)[0].trim().toLowerCase() : "";
  if (Object.hasOwn(EXT_BY_MIME, type)) return type;
  // An explicit active-content type must not be overridden by a harmless suffix.
  if (type && type !== "application/octet-stream") return "";
  const dot = typeof name === "string" ? name.lastIndexOf(".") : -1;
  const ext = dot >= 0 ? name.slice(dot).toLowerCase() : "";
  return Object.hasOwn(MIME_BY_EXT, ext) ? MIME_BY_EXT[ext] : "";
}
export function isAcceptedFile(mime, name) {
  return Boolean(normalizeMime(mime, name));
}
export function extFor(mime, name) {
  const normalized = normalizeMime(mime, name);
  if (!normalized) throw new Error("只支持照片、视频和音频文件，不支持 HTML 或 SVG");
  return EXT_BY_MIME[normalized];
}
export function validateMediaRegistration(input) {
  if (typeof input.mediaId !== "string" || !/^[a-f0-9]{8,16}$/.test(input.mediaId)) throw new Error("mediaId 不合法");
  if (typeof input.key !== "string" || typeof input.mime !== "string") throw new Error("文件参数不合法");
  const mime = normalizeMime(input.mime, input.key);
  const ext = extFor(input.mime, input.key);
  if (input.key !== `media/${input.mediaId}${ext}`) throw new Error("对象 key 与登记不一致");
  if (!Number.isSafeInteger(input.bytes) || input.bytes <= 0 || input.bytes > MAX_UPLOAD_BYTES) throw new Error("文件大小不合法");
  return { mime, filename: `${input.mediaId}${ext}` };
}
export function responseMediaType(mime) {
  // Legacy SVG pictures remain viewable under a sandboxed response; new uploads reject SVG.
  return Object.hasOwn(EXT_BY_MIME, mime) || mime === "image/svg+xml" ? mime : "application/octet-stream";
}
