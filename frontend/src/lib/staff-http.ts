import { NextResponse } from "next/server";
import {
  STAFF_ROLES,
  StaffRequestError,
  type StaffRole
} from "./staff-store";

export { StaffRequestError };

export function staffErrorResponse(error: unknown, fallback: string): NextResponse {
  const status = error instanceof StaffRequestError ? error.status : 500;
  const message = error instanceof Error && error.message ? error.message : fallback;

  return NextResponse.json({ error: message }, { status });
}

export async function readJsonBody(request: Request): Promise<Record<string, unknown>> {
  const text = await request.text();

  if (!text.trim()) return {};

  try {
    const parsed: unknown = JSON.parse(text);

    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new StaffRequestError(400, "Request body must be a JSON object");
    }

    return parsed as Record<string, unknown>;
  } catch (error) {
    if (error instanceof StaffRequestError) throw error;
    throw new StaffRequestError(400, "Request body must be valid JSON");
  }
}

function asText(
  value: unknown,
  field: string,
  { min = 1, max = 200 }: { min?: number; max?: number } = {}
): string {
  if (typeof value !== "string") {
    throw new StaffRequestError(400, `${field} must be a string`);
  }

  const text = value.trim();

  if (text.length < min || text.length > max) {
    throw new StaffRequestError(
      400,
      `${field} must be between ${min} and ${max} characters`
    );
  }

  return text;
}

export function asName(value: unknown, field = "Full name"): string {
  const text = asText(value, field, { min: 2, max: 120 });

  if (!/[a-zA-Z]/.test(text)) {
    throw new StaffRequestError(400, `${field} must include a name`);
  }

  return text;
}

export function asEmail(value: unknown, field = "Work email"): string {
  const text = asText(value, field, { min: 5, max: 254 }).toLowerCase();

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(text)) {
    throw new StaffRequestError(400, `${field} must be a valid email address`);
  }

  return text;
}

export function asPhone(value: unknown, field = "Phone number"): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new StaffRequestError(400, `${field} is required`);
  }

  const phone = value.trim().replace(/[\s()-]/g, "");

  if (!/^\+254\d{9}$/.test(phone)) {
    throw new StaffRequestError(400, `${field} must look like +254712345678`);
  }

  return phone;
}

export function asRole(value: unknown, field = "Department/Role"): StaffRole {
  if (typeof value !== "string" || !STAFF_ROLES.includes(value as StaffRole)) {
    throw new StaffRequestError(400, `${field} must be one of ${STAFF_ROLES.join(", ")}`);
  }

  return value as StaffRole;
}

export function asPassword(value: unknown, field = "Password"): string {
  return asText(value, field, { min: 6, max: 200 });
}
