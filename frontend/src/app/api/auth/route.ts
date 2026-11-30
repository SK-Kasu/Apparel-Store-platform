import { NextResponse } from "next/server";
import {
  clearSessionCookie,
  getSession,
  setSessionCookie
} from "@/lib/staff-data";
import {
  findStaffByEmail,
  findStaffById,
  verifyPassword,
  type StaffAccount,
  type StaffRecord
} from "@/lib/staff-store";
import {
  StaffRequestError,
  asEmail,
  readJsonBody,
  staffErrorResponse
} from "@/lib/staff-http";

export const runtime = "nodejs";

function publicAccount(record: StaffRecord | StaffAccount): StaffAccount {
  return {
    id: record.id,
    name: record.name,
    email: record.email,
    phone: record.phone,
    role: record.role,
    isActive: record.isActive,
    isApproved: record.isApproved,
    createdAt: record.createdAt
  };
}

export async function POST(request: Request) {
  try {
    const body = await readJsonBody(request);

    const email = asEmail(body.email ?? body.workEmail);
    const password = typeof body.password === "string" ? body.password : "";

    if (!password) {
      throw new StaffRequestError(400, "Password is required");
    }

    const account = await findStaffByEmail(email);

    if (!account || !account.passwordHash || !verifyPassword(password, account.passwordHash)) {
      throw new StaffRequestError(401, "Email or password is incorrect");
    }

    if (!account.isActive) {
      throw new StaffRequestError(403, "This account has been deactivated");
    }

    if (!account.isApproved) {
      throw new StaffRequestError(403, "Account pending admin approval");
    }

    await setSessionCookie(account);

    return NextResponse.json({ account: publicAccount(account) });
  } catch (error) {
    return staffErrorResponse(error, "Unable to sign in right now");
  }
}

export async function GET() {
  const session = await getSession();

  if (!session) {
    return NextResponse.json({ authenticated: false, account: null });
  }

  const account = await findStaffById(session.userId);

  if (!account || !account.isActive || !account.isApproved) {
    await clearSessionCookie();
    return NextResponse.json({ authenticated: false, account: null });
  }

  return NextResponse.json({
    authenticated: true,
    account: publicAccount(account),
    expiresAt: session.expiresAt
  });
}

export async function DELETE() {
  await clearSessionCookie();
  return NextResponse.json({ ok: true });
}
