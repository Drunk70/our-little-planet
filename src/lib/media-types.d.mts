export const MAX_UPLOAD_BYTES: number;
export const MAX_HEIC_UPLOAD_BYTES: number;
export function normalizeMime(mime: string, name: string): string;
export function isAcceptedFile(mime: string, name: string): boolean;
export function extFor(mime: string, name: string): string;
export function validateMediaRegistration(input: { mediaId: string; key: string; mime: string; bytes: number }): { mime: string; filename: string };
export function responseMediaType(mime: string): string;
