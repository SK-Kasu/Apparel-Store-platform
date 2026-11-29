import path from "node:path";
import { randomBytes } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { NextResponse } from "next/server";
import { apiErrorResponse } from "@/lib/api-error";
import { requireStaff } from "@/lib/staff-auth";
import {
  MAX_IMAGE_BYTES,
  UploadError,
  ensureUploadsDirectory,
  extensionForType,
  isAllowedImageType
} from "@/lib/uploads";

export const runtime = "nodejs";

function pickImage(form: FormData): File | null {
  for (const key of ["image", "file", "photo", "upload"]) {
    const value = form.get(key);
    if (value instanceof File) return value;
  }

  for (const value of form.values()) {
    if (value instanceof File) return value;
  }

  return null;
}

export async function POST(request: Request) {
  try {
    await requireStaff();

    const contentType = (request.headers.get("content-type") ?? "").toLowerCase();

    if (!contentType.includes("multipart/form-data")) {
      throw new UploadError(400, "Send the image as multipart/form-data");
    }

    let form: FormData;

    try {
      form = await request.formData();
    } catch {
      throw new UploadError(400, "Unable to read the uploaded image");
    }

    const file = pickImage(form);

    if (!file) {
      throw new UploadError(400, "Attach an image to upload");
    }

    if (!isAllowedImageType(file.type)) {
      throw new UploadError(415, "Only JPEG, PNG, and WebP images are allowed");
    }

    if (file.size > MAX_IMAGE_BYTES) {
      throw new UploadError(413, "Images must be 5MB or smaller");
    }

    const buffer = Buffer.from(await file.arrayBuffer());

    if (buffer.byteLength === 0) {
      throw new UploadError(400, "The uploaded image is empty");
    }

    if (buffer.byteLength > MAX_IMAGE_BYTES) {
      throw new UploadError(413, "Images must be 5MB or smaller");
    }

    const filename = `${Date.now()}-${randomBytes(6).toString("hex")}${extensionForType(file.type)}`;
    const directory = ensureUploadsDirectory();

    await writeFile(path.join(directory, filename), buffer);

    return NextResponse.json({ url: `/uploads/${filename}` }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error, "Unable to upload that image");
  }
}
