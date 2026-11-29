import { NextResponse } from "next/server";
import { requireAdmin, requireStaff } from "@/lib/staff-auth";
import {
  deleteStaffAccount,
  listStaffAccounts,
  updateStaffAccount
} from "@/lib/staff-data";
import { StaffRequestError, readJsonBody, staffErrorResponse } from "@/lib/staff-http";

export const runtime = "nodejs";

function asBoolean(value: unknown, field: string): boolean | undefined {
  if (value === undefined) return undefined;
  if (typeof value === "boolean") return value;
  if (value === "true") return true;
  if (value === "false") return false;

  throw new StaffRequestError(400, `${field} must be true or false`);
}

function readId(body: Record<string, unknown>, request: Request): string {
  const raw = body.id ?? new URL(request.url).searchParams.get("id") ?? undefined;

  if (typeof raw !== "string" || !raw.trim()) {
    throw new StaffRequestError(400, "id is required");
  }

  return raw.trim();
}

export async function GET() {
  try {
    await requireStaff();

    const result = await listStaffAccounts();

    return NextResponse.json({
      staff: result.data,
      count: result.data.length,
      source: result.source,
      ...(result.warning ? { warning: result.warning } : {})
    });
  } catch (error) {
    return staffErrorResponse(error, "Unable to load staff accounts");
  }
}

export async function PATCH(request: Request) {
  try {
    await requireAdmin();

    const body = await readJsonBody(request);
    const id = readId(body, request);

    const isActive = asBoolean(body.isActive, "isActive");
    const isApproved = asBoolean(body.isApproved, "isApproved");

    if (isActive === undefined && isApproved === undefined) {
      throw new StaffRequestError(400, "Provide isActive or isApproved");
    }

    const result = await updateStaffAccount(id, {
      ...(isActive !== undefined ? { isActive } : {}),
      ...(isApproved !== undefined ? { isApproved } : {})
    });

    return NextResponse.json({
      account: result.data,
      source: result.source,
      ...(result.warning ? { warning: result.warning } : {})
    });
  } catch (error) {
    return staffErrorResponse(error, "Unable to update that staff account");
  }
}

export async function DELETE(request: Request) {
  try {
    await requireAdmin();

    const body = await readJsonBody(request);
    const id = readId(body, request);

    const result = await deleteStaffAccount(id);

    return NextResponse.json({
      account: result.data,
      removed: true,
      source: result.source,
      ...(result.warning ? { warning: result.warning } : {})
    });
  } catch (error) {
    return staffErrorResponse(error, "Unable to remove that staff account");
  }
}
