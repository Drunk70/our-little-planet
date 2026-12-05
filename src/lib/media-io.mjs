import { randomBytes } from "node:crypto";
import { createWriteStream } from "node:fs";
import { open, rename, unlink } from "node:fs/promises";
import { Readable, Transform, Writable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { responseMediaType } from "./media-types.mjs";

export class UploadError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}

/** Invalid/unsatisfiable single ranges return 416; unsupported multi-ranges are ignored. */
export function parseRange(value, size) {
  if (!value || !value.startsWith("bytes=") || value.includes(",")) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(value);
  if (!match || (!match[1] && !match[2]) || size <= 0) return false;
  const first = match[1] ? Number(match[1]) : null;
  const last = match[2] ? Number(match[2]) : null;
  if ((first !== null && !Number.isSafeInteger(first)) || (last !== null && !Number.isSafeInteger(last))) return false;
  if (first === null) return last > 0 ? { start: Math.max(0, size - last), end: size - 1 } : false;
  const end = last === null ? size - 1 : Math.min(last, size - 1);
  return first < size && first <= end ? { start: first, end } : false;
}

export async function serveLocalMedia(request, filename, mime) {
  let file;
  try { file = await open(filename, "r"); }
  catch (error) {
    if (["ENOENT", "ENOTDIR", "EACCES"].includes(error.code)) return new Response("Not Found", { status: 404 });
    throw error;
  }
  try {
    const info = await file.stat();
    if (!info.isFile()) { await file.close(); return new Response("Not Found", { status: 404 }); }
    const total = info.size;
    const range = request.method === "HEAD" || request.headers.has("if-range") ? null : parseRange(request.headers.get("range"), total);
    const type = responseMediaType(mime);
    const headers = {
      "Content-Type": type,
      "Cache-Control": "private, max-age=31536000, immutable",
      "Accept-Ranges": "bytes",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox; frame-ancestors 'none'",
      "X-Frame-Options": "DENY",
    };
    if (type === "application/octet-stream") headers["Content-Disposition"] = "attachment";
    if (range === false) {
      await file.close();
      return new Response(null, { status: 416, headers: { ...headers, "Content-Range": `bytes */${total}` } });
    }
    const start = range ? range.start : 0;
    const end = range ? range.end : total - 1;
    headers["Content-Length"] = String(range ? end - start + 1 : total);
    if (range) headers["Content-Range"] = `bytes ${start}-${end}/${total}`;
    if (request.method === "HEAD" || total === 0) {
      await file.close();
      return new Response(null, { status: 200, headers });
    }
    const stream = file.createReadStream({ start, end, autoClose: true, signal: request.signal });
    return new Response(Readable.toWeb(stream), { status: range ? 206 : 200, headers });
  } catch (error) {
    await file.close().catch(() => undefined);
    throw error;
  }
}

function limitedBody(request, maxBytes) {
  const declared = request.headers.get("content-length");
  if (declared !== null && (!/^\d+$/.test(declared) || !Number.isSafeInteger(Number(declared)))) throw new UploadError("文件大小不合法");
  if (declared !== null && Number(declared) > maxBytes) throw new UploadError("文件太大", 413);
  if (!request.body) throw new UploadError("没收到文件");
  let bytes = 0;
  const limiter = new Transform({
    transform(chunk, _encoding, callback) {
      bytes += chunk.length;
      callback(bytes > maxBytes ? new UploadError("文件太大", 413) : null, chunk);
    },
    flush(callback) { callback(bytes ? null : new UploadError("文件不能为空")); },
  });
  return { source: Readable.fromWeb(request.body), limiter, bytes: () => bytes };
}

/** Write to a temporary sibling and publish only after a complete, bounded upload. */
export async function writeRequestFile(request, filename, maxBytes) {
  const { source, limiter, bytes } = limitedBody(request, maxBytes);
  const temporary = filename ? `${filename}.upload-${randomBytes(12).toString("hex")}` : null;
  try {
    const destination = temporary ? createWriteStream(temporary, { flags: "wx", mode: 0o600 }) : new Writable({ write(_chunk, _encoding, callback) { callback(); } });
    await pipeline(source, limiter, destination, { signal: request.signal });
    if (temporary) await rename(temporary, filename);
    return bytes();
  } catch (error) {
    if (temporary) await unlink(temporary).catch(() => undefined);
    throw error;
  }
}

/** Image conversion needs a buffer, so enforce its smaller limit while reading. */
export async function readRequestBuffer(request, maxBytes) {
  const { source, limiter } = limitedBody(request, maxBytes);
  const chunks = [];
  const destination = new Writable({ write(chunk, _encoding, callback) { chunks.push(chunk); callback(); } });
  await pipeline(source, limiter, destination, { signal: request.signal });
  return Buffer.concat(chunks);
}
