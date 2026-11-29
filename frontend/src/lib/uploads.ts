import { existsSync, mkdirSync, unlinkSync } from "node:fs";
import path from "node:path";

export const UPLOADS_URL_PREFIX = "/uploads/";

export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp"
};

export class UploadError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "UploadError";
    this.status = status;
  }
}

export function extensionForType(type: string): string {
  return EXTENSIONS[type.toLowerCase()] ?? "";
}

export function isAllowedImageType(type: string): boolean {
  return (ALLOWED_IMAGE_TYPES as readonly string[]).includes(type.toLowerCase());
}

function publicDirectory(): string {
  const cwd = process.cwd();
  const candidates = [path.join(cwd, "public"), path.join(cwd, "frontend", "public")];

  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }

  return candidates[0];
}

export function uploadsDirectory(): string {
  return path.join(publicDirectory(), "uploads");
}

export function ensureUploadsDirectory(): string {
  const directory = uploadsDirectory();
  mkdirSync(directory, { recursive: true });
  return directory;
}

export function isLocalUploadUrl(url: string): boolean {
  return url.startsWith(UPLOADS_URL_PREFIX);
}

export function filenameForUrl(url: string): string {
  const name = decodeURIComponent(url.slice(UPLOADS_URL_PREFIX.length));
  return path.basename(name);
}

export function deleteLocalUpload(url: string | null | undefined): void {
  if (!url || !isLocalUploadUrl(url)) return;

  try {
    const directory = uploadsDirectory();
    const target = path.join(directory, filenameForUrl(url));

    if (!target.startsWith(directory + path.sep)) return;
    if (!existsSync(target)) return;

    unlinkSync(target);
  } catch {
    // Best effort: a missing or locked file must never break a delete request.
  }
}
