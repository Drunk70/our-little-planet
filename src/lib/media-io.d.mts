export class UploadError extends Error { status: number; constructor(message: string, status?: number); }
export function parseRange(value: string | null, size: number): { start: number; end: number } | false | null;
export function serveLocalMedia(request: Request, filename: string, mime: string): Promise<Response>;
export function writeRequestFile(request: Request, filename: string | null, maxBytes: number): Promise<number>;
export function readRequestBuffer(request: Request, maxBytes: number): Promise<Buffer>;
