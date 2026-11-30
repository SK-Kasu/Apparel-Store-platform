import { NextResponse } from "next/server";
import { setSessionCookie } from "@/lib/staff-data";
import { createStaffAccount } from "@/lib/staff-store";
import {
  StaffRequestError,
  asEmail,
  asName,
  asPassword,
  asPhone,
  asRole,
  readJsonBody,
  staffErrorResponse
} from "@/lib/staff-http";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await readJsonBody(request);

    const name = asName(body.name ?? body.fullName ?? body.workName);
    const email = asEmail(body.email ?? body.workEmail);
    const phone = asPhone(body.phone ?? body.phoneNumber);
    const role = asRole(body.role ?? body.department ?? body.departmentRole);
    const password = asPassword(body.password);

    const confirmation = body.confirmPassword ?? body.confirm;

    if (confirmation !== undefined && confirmation !== password) {
      throw new StaffRequestError(400, "Passwords do not match");
    }

    const result = await createStaffAccount({ name, email, phone, role, password });

    await setSessionCookie(result.data);

    return NextResponse.json(
      {
        account: result.data,
        source: result.source,
        ...(result.warning ? { warning: result.warning } : {})
      },
      { status: 201 }
    );
  } catch (error) {
    return staffErrorResponse(error, "Unable to register that account");
  }
}
