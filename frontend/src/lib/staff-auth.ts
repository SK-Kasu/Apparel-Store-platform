import { getSession } from "./staff-data";
import {
  StaffRequestError,
  findStaffById,
  type StaffAccount
} from "./staff-store";

export async function getAuthenticatedStaff(): Promise<StaffAccount | null> {
  const session = await getSession();

  if (!session) return null;

  const account = await findStaffById(session.userId);

  if (!account || !account.isActive || !account.isApproved) return null;

  return account;
}

export async function requireStaff(): Promise<StaffAccount> {
  const account = await getAuthenticatedStaff();

  if (!account) {
    throw new StaffRequestError(401, "Sign in with an active staff account to continue");
  }

  return account;
}

export async function requireAdmin(): Promise<StaffAccount> {
  const account = await requireStaff();

  if (account.role !== "ADMIN") {
    throw new StaffRequestError(403, "Administrator access is required");
  }

  return account;
}
