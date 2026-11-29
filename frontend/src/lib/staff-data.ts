import { createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { ApiRequestError } from "./api-error";
import { type MutationResult, withDatabaseFallback } from "./db-fallback";

export const STAFF_ROLES = ["STAFF", "INVENTORY_MANAGER", "ADMIN"] as const;

export type StaffRole = (typeof STAFF_ROLES)[number];

export const SESSION_COOKIE = "rrc_session";

const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

export type StaffAccount = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: StaffRole;
  isActive: boolean;
  isApproved: boolean;
  createdAt: string;
};

export type StaffRecord = StaffAccount & { passwordHash: string; updatedAt: string };

export type CreateStaffInput = {
  name: string;
  email: string;
  phone: string;
  role: StaffRole;
  password: string;
};

export type SessionUser = { userId: string; role: StaffRole; expiresAt: number };

export class StaffRequestError extends ApiRequestError {
  constructor(status: number, message: string) {
    super(status, message);
    this.name = "StaffRequestError";
  }
}

type MockState = { accounts: StaffRecord[] };

const globalForStaff = globalThis as unknown as {
  radiantStaffMock?: MockState;
};

function mockState(): MockState {
  if (!globalForStaff.radiantStaffMock) {
    globalForStaff.radiantStaffMock = { accounts: [] };
  }

  return globalForStaff.radiantStaffMock;
}

async function database() {
  const { prisma } = await import("../../../database/client");
  return prisma;
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, expected] = stored.split(":");

  if (!salt || !expected) return false;

  const derived = scryptSync(password, salt, 64);
  const expectedBuffer = Buffer.from(expected, "hex");

  if (derived.length !== expectedBuffer.length) return false;

  return timingSafeEqual(derived, expectedBuffer);
}

function sessionSecret(): string {
  return (
    process.env.SESSION_SECRET ??
    process.env.AUTH_SECRET ??
    "radiant-regalia-session-secret"
  );
}

function sign(payload: string): string {
  return createHmac("sha256", sessionSecret()).update(payload).digest("base64url");
}

export function createSessionToken(account: {
  id: string;
  role: StaffRole;
}): string {
  const payload = Buffer.from(
    JSON.stringify({
      sub: account.id,
      role: account.role,
      exp: Date.now() + SESSION_TTL_SECONDS * 1000
    })
  ).toString("base64url");

  return `${payload}.${sign(payload)}`;
}

export function readSessionToken(token: string | null | undefined): SessionUser | null {
  if (!token) return null;

  const [payload, signature] = token.split(".");

  if (!payload || !signature) return null;

  const expected = sign(payload);
  const provided = Buffer.from(signature);
  const wanted = Buffer.from(expected);

  if (provided.length !== wanted.length || !timingSafeEqual(provided, wanted)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      sub?: unknown;
      role?: unknown;
      exp?: unknown;
    };

    if (
      typeof parsed.sub !== "string" ||
      typeof parsed.role !== "string" ||
      typeof parsed.exp !== "number" ||
      parsed.exp < Date.now()
    ) {
      return null;
    }

    return {
      userId: parsed.sub,
      role: parsed.role as StaffRole,
      expiresAt: parsed.exp
    };
  } catch {
    return null;
  }
}

export async function setSessionCookie(account: { id: string; role: StaffRole }): Promise<void> {
  const store = await cookies();

  store.set(SESSION_COOKIE, createSessionToken(account), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: SESSION_TTL_SECONDS
  });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}

export async function getSession(): Promise<SessionUser | null> {
  const store = await cookies();
  return readSessionToken(store.get(SESSION_COOKIE)?.value ?? null);
}

function serialize(record: {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: string;
  isActive: boolean;
  isApproved: boolean;
  createdAt: Date | string;
}): StaffAccount {
  return {
    id: record.id,
    name: record.name,
    email: record.email,
    phone: record.phone,
    role: record.role as StaffRole,
    isActive: record.isActive,
    isApproved: record.isApproved,
    createdAt:
      record.createdAt instanceof Date
        ? record.createdAt.toISOString()
        : record.createdAt
  };
}

async function createWithPrisma(input: CreateStaffInput): Promise<StaffAccount> {
  const prisma = await database();

  const duplicate = await prisma.user.findUnique({
    where: { email: input.email },
    select: { id: true }
  });

  if (duplicate) {
    throw new StaffRequestError(409, "An account with that work email already exists");
  }

  const created = await prisma.user.create({
    data: {
      name: input.name,
      email: input.email,
      phone: input.phone,
      role: input.role,
      passwordHash: hashPassword(input.password),
      isActive: true,
      isApproved: false
    }
  });

  return serialize(created);
}

function createMock(input: CreateStaffInput): StaffAccount {
  const store = mockState();

  if (store.accounts.some((account) => account.email === input.email)) {
    throw new StaffRequestError(409, "An account with that work email already exists");
  }

  const now = new Date().toISOString();

  const record: StaffRecord = {
    id: randomUUID(),
    name: input.name,
    email: input.email,
    phone: input.phone,
    role: input.role,
    isActive: true,
    isApproved: false,
    passwordHash: hashPassword(input.password),
    createdAt: now,
    updatedAt: now
  };

  store.accounts.unshift(record);
  return serialize(record);
}

export async function createStaffAccount(
  input: CreateStaffInput
): Promise<MutationResult<StaffAccount>> {
  return withDatabaseFallback(
    () => createWithPrisma(input),
    () => createMock(input)
  );
}

async function listWithPrisma(): Promise<StaffAccount[]> {
  const prisma = await database();
  const users = await prisma.user.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      isActive: true,
      isApproved: true,
      createdAt: true
    }
  });

  return users.map(serialize);
}

function listMock(): StaffAccount[] {
  return mockState().accounts.map(serialize);
}

export async function listStaffAccounts(): Promise<MutationResult<StaffAccount[]>> {
  return withDatabaseFallback(listWithPrisma, listMock);
}

async function findByEmailWithPrisma(email: string): Promise<StaffRecord | null> {
  const prisma = await database();
  const user = await prisma.user.findUnique({ where: { email } });

  if (!user) return null;

  return {
    ...serialize(user),
    passwordHash: user.passwordHash ?? "",
    updatedAt: user.updatedAt.toISOString()
  };
}

async function findByIdWithPrisma(id: string): Promise<StaffRecord | null> {
  const prisma = await database();
  const user = await prisma.user.findUnique({ where: { id } });

  if (!user) return null;

  return {
    ...serialize(user),
    passwordHash: user.passwordHash ?? "",
    updatedAt: user.updatedAt.toISOString()
  };
}

function findByEmailMock(email: string): StaffRecord | null {
  return mockState().accounts.find((account) => account.email === email) ?? null;
}

function findByIdMock(id: string): StaffRecord | null {
  return mockState().accounts.find((account) => account.id === id) ?? null;
}

export async function findStaffByEmail(email: string): Promise<StaffRecord | null> {
  const result = await withDatabaseFallback(
    () => findByEmailWithPrisma(email),
    () => findByEmailMock(email)
  );

  return result.data;
}

export async function findStaffById(id: string): Promise<StaffRecord | null> {
  const result = await withDatabaseFallback(
    () => findByIdWithPrisma(id),
    () => findByIdMock(id)
  );

  return result.data;
}

async function updateWithPrisma(
  id: string,
  patch: { isActive?: boolean; isApproved?: boolean }
): Promise<StaffAccount> {
  const prisma = await database();
  const updated = await prisma.user.update({ where: { id }, data: patch });
  return serialize(updated);
}

function updateMock(
  id: string,
  patch: { isActive?: boolean; isApproved?: boolean }
): StaffAccount {
  const store = mockState();
  const account = store.accounts.find((item) => item.id === id);

  if (!account) {
    throw new StaffRequestError(404, "Staff account not found");
  }

  if (patch.isActive !== undefined) account.isActive = patch.isActive;
  if (patch.isApproved !== undefined) account.isApproved = patch.isApproved;
  account.updatedAt = new Date().toISOString();

  return serialize(account);
}

export async function updateStaffAccount(
  id: string,
  patch: { isActive?: boolean; isApproved?: boolean }
): Promise<MutationResult<StaffAccount>> {
  return withDatabaseFallback(
    () => updateWithPrisma(id, patch),
    () => updateMock(id, patch)
  );
}

async function deleteWithPrisma(id: string): Promise<StaffAccount> {
  const prisma = await database();
  const removed = await prisma.user.delete({ where: { id } });
  return serialize(removed);
}

function deleteMock(id: string): StaffAccount {
  const store = mockState();
  const index = store.accounts.findIndex((item) => item.id === id);

  if (index < 0) {
    throw new StaffRequestError(404, "Staff account not found");
  }

  const [removed] = store.accounts.splice(index, 1);
  return serialize(removed);
}

export async function deleteStaffAccount(id: string): Promise<MutationResult<StaffAccount>> {
  return withDatabaseFallback(
    () => deleteWithPrisma(id),
    () => deleteMock(id)
  );
}
