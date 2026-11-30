import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { ApiRequestError } from "./api-error";
import { errorMessage, fallbackEnabled, isDatabaseUnavailable } from "./db-fallback";

export const STAFF_ROLES = ["STAFF", "INVENTORY_MANAGER", "ADMIN"] as const;

export type StaffRole = (typeof STAFF_ROLES)[number];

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

export type StaffAccountPatch = {
  isActive?: boolean;
  isApproved?: boolean;
};

export type StaffStoreSource = "database" | "file";

export type StaffStoreResult<T> = {
  data: T;
  source: StaffStoreSource;
  warning?: string;
};

export const DEFAULT_ADMIN_EMAIL = "admin@radiantregalia.co.ke";

export class StaffRequestError extends ApiRequestError {
  constructor(status: number, message: string) {
    super(status, message);
    this.name = "StaffRequestError";
  }
}

type StaffFile = { accounts: StaffRecord[] };

type FileMutation<T> = { data: T; changed: boolean };

type FileOperation<T> = (store: StaffFile) => Promise<FileMutation<T>> | FileMutation<T>;

type DatabaseUser = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: string;
  isActive: boolean;
  isApproved: boolean;
  passwordHash: string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
};

async function database() {
  const { prisma } = await import("../../../database/client");
  return prisma;
}

type Database = Awaited<ReturnType<typeof database>>;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const derivedKey = scryptSync(password, salt, 64);
  return `${salt}:${derivedKey.toString("hex")}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, expected] = stored.split(":");

  if (!salt || !expected) return false;

  const expectedBuffer = Buffer.from(expected, "hex");

  if (expectedBuffer.length === 0) return false;

  const derivedKey = scryptSync(password, salt, expectedBuffer.length);

  if (derivedKey.length !== expectedBuffer.length) return false;

  return timingSafeEqual(derivedKey, expectedBuffer);
}

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : value;
}

function toAccount(record: DatabaseUser): StaffAccount {
  return {
    id: record.id,
    name: record.name,
    email: normalizeEmail(record.email),
    phone: record.phone,
    role: record.role as StaffRole,
    isActive: record.isActive,
    isApproved: record.isApproved,
    createdAt: toIso(record.createdAt)
  };
}

function toStaffRecord(record: DatabaseUser): StaffRecord {
  return {
    ...toAccount(record),
    passwordHash: record.passwordHash ?? "",
    updatedAt: toIso(record.updatedAt)
  };
}

function frontendRoot(): string {
  const cwd = process.cwd();

  if (existsSync(path.join(cwd, "src", "app"))) return cwd;

  const nested = path.join(cwd, "frontend");

  if (existsSync(path.join(nested, "src", "app"))) return nested;

  return cwd;
}

export function staffAccountsFile(): string {
  return path.join(frontendRoot(), "data", "staff-accounts.json");
}

function adminName(): string {
  return process.env.SEED_ADMIN_NAME?.trim() || "Primary Admin";
}

function adminPhone(): string | null {
  const value = process.env.SEED_ADMIN_PHONE?.trim();
  return value ? value : null;
}

function adminPassword(): string {
  return (
    process.env.SEED_ADMIN_PASSWORD ??
    process.env.ADMIN_PASSWORD ??
    "admin12345"
  );
}

function buildAdminRecord(): StaffRecord {
  const now = new Date().toISOString();

  return {
    id: randomUUID(),
    name: adminName(),
    email: DEFAULT_ADMIN_EMAIL,
    phone: adminPhone(),
    role: "ADMIN",
    isActive: true,
    isApproved: true,
    passwordHash: hashPassword(adminPassword()),
    createdAt: now,
    updatedAt: now
  };
}

function isStaffRecord(value: unknown): value is StaffRecord {
  if (!value || typeof value !== "object") return false;

  const record = value as Partial<StaffRecord>;

  return (
    typeof record.id === "string" &&
    typeof record.name === "string" &&
    typeof record.email === "string" &&
    typeof record.role === "string" &&
    STAFF_ROLES.includes(record.role as StaffRole) &&
    typeof record.isActive === "boolean" &&
    typeof record.isApproved === "boolean" &&
    typeof record.passwordHash === "string" &&
    typeof record.createdAt === "string" &&
    typeof record.updatedAt === "string"
  );
}

async function readFileStore(): Promise<StaffFile> {
  try {
    const text = await readFile(staffAccountsFile(), "utf8");

    if (!text.trim()) return { accounts: [] };

    const parsed: unknown = JSON.parse(text);
    const accounts = Array.isArray(parsed)
      ? parsed.filter(isStaffRecord)
      : parsed && typeof parsed === "object" && Array.isArray((parsed as StaffFile).accounts)
        ? (parsed as StaffFile).accounts.filter(isStaffRecord)
        : [];

    return { accounts };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return { accounts: [] };
    throw error;
  }
}

async function writeFileStore(store: StaffFile): Promise<void> {
  const file = staffAccountsFile();
  const directory = path.dirname(file);

  await mkdir(directory, { recursive: true });

  const temp = `${file}.${process.pid}.${Date.now()}.tmp`;

  await writeFile(temp, `${JSON.stringify(store, null, 2)}\n`, "utf8");
  await rename(temp, file);
}

let fileQueue: Promise<unknown> = Promise.resolve();

function withFileLock<T>(operation: () => Promise<T>): Promise<T> {
  const run = fileQueue.then(operation, operation);
  fileQueue = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

function normalizeFileEmails(store: StaffFile): boolean {
  let changed = false;

  for (const account of store.accounts) {
    const email = normalizeEmail(account.email);

    if (account.email !== email) {
      account.email = email;
      changed = true;
    }
  }

  return changed;
}

function ensureFileSeed(store: StaffFile): boolean {
  const existing = store.accounts.find(
    (account) => normalizeEmail(account.email) === DEFAULT_ADMIN_EMAIL
  );

  if (!existing) {
    store.accounts.push(buildAdminRecord());
    return true;
  }

  let changed = false;

  if (existing.email !== DEFAULT_ADMIN_EMAIL) {
    existing.email = DEFAULT_ADMIN_EMAIL;
    changed = true;
  }

  if (existing.role !== "ADMIN") {
    existing.role = "ADMIN";
    changed = true;
  }

  if (!existing.isApproved) {
    existing.isApproved = true;
    changed = true;
  }

  if (!existing.passwordHash) {
    existing.passwordHash = hashPassword(adminPassword());
    changed = true;
  }

  if (changed) {
    existing.updatedAt = new Date().toISOString();
  }

  return changed;
}

async function ensurePrismaSeed(prisma: Database): Promise<void> {
  await prisma.user.upsert({
    where: { email: DEFAULT_ADMIN_EMAIL },
    update: { role: "ADMIN", isApproved: true },
    create: {
      name: adminName(),
      email: DEFAULT_ADMIN_EMAIL,
      phone: adminPhone(),
      role: "ADMIN",
      passwordHash: hashPassword(adminPassword()),
      isActive: true,
      isApproved: true
    }
  });
}

async function withStaffStore<T>(
  databaseOperation: (prisma: Database) => Promise<T>,
  fileOperation: FileOperation<T>
): Promise<StaffStoreResult<T>> {
  try {
    const prisma = await database();
    await ensurePrismaSeed(prisma);

    return { data: await databaseOperation(prisma), source: "database" };
  } catch (error) {
    if (!isDatabaseUnavailable(error) || !fallbackEnabled()) throw error;

    const data = await withFileLock(async () => {
      const store = await readFileStore();
      const normalized = normalizeFileEmails(store);
      const seeded = ensureFileSeed(store);
      const result = await fileOperation(store);

      if (normalized || seeded || result.changed) {
        await writeFileStore(store);
      }

      return result.data;
    });

    return { data, source: "file", warning: errorMessage(error) };
  }
}

export async function ensureSeedAdmin(): Promise<StaffStoreSource> {
  try {
    const prisma = await database();
    await ensurePrismaSeed(prisma);
    return "database";
  } catch (error) {
    if (!isDatabaseUnavailable(error) || !fallbackEnabled()) throw error;

    await withFileLock(async () => {
      const store = await readFileStore();
      const normalized = normalizeFileEmails(store);
      const seeded = ensureFileSeed(store);

      if (normalized || seeded) {
        await writeFileStore(store);
      }
    });

    return "file";
  }
}

export async function createStaffAccount(
  input: CreateStaffInput
): Promise<StaffStoreResult<StaffAccount>> {
  const email = normalizeEmail(input.email);

  return withStaffStore(
    async (prisma) => {
      const duplicate = await prisma.user.findUnique({
        where: { email },
        select: { id: true }
      });

      if (duplicate) {
        throw new StaffRequestError(409, "An account with that work email already exists");
      }

      const created = await prisma.user.create({
        data: {
          name: input.name,
          email,
          phone: input.phone,
          role: input.role,
          passwordHash: hashPassword(input.password),
          isActive: true,
          isApproved: true
        }
      });

      return toAccount(created);
    },
    (store) => {
      if (store.accounts.some((account) => normalizeEmail(account.email) === email)) {
        throw new StaffRequestError(409, "An account with that work email already exists");
      }

      const now = new Date().toISOString();

      const record: StaffRecord = {
        id: randomUUID(),
        name: input.name,
        email,
        phone: input.phone,
        role: input.role,
        isActive: true,
        isApproved: true,
        passwordHash: hashPassword(input.password),
        createdAt: now,
        updatedAt: now
      };

      store.accounts.unshift(record);

      return { data: toAccount(record), changed: true };
    }
  );
}

export async function findStaffByEmail(email: string): Promise<StaffRecord | null> {
  const normalized = normalizeEmail(email);

  const result = await withStaffStore<StaffRecord | null>(
    async (prisma) => {
      const user = await prisma.user.findUnique({ where: { email: normalized } });
      return user ? toStaffRecord(user) : null;
    },
    (store) => ({
      data:
        store.accounts.find(
          (account) => normalizeEmail(account.email) === normalized
        ) ?? null,
      changed: false
    })
  );

  return result.data;
}

export async function findStaffById(id: string): Promise<StaffRecord | null> {
  const result = await withStaffStore<StaffRecord | null>(
    async (prisma) => {
      const user = await prisma.user.findUnique({ where: { id } });
      return user ? toStaffRecord(user) : null;
    },
    (store) => ({
      data: store.accounts.find((account) => account.id === id) ?? null,
      changed: false
    })
  );

  return result.data;
}

export async function listStaffAccounts(): Promise<StaffStoreResult<StaffAccount[]>> {
  return withStaffStore(
    async (prisma) => {
      const users = await prisma.user.findMany({ orderBy: { createdAt: "desc" } });
      return users.map(toAccount);
    },
    (store) => ({ data: store.accounts.map(toAccount), changed: false })
  );
}

export async function updateStaffAccount(
  id: string,
  patch: StaffAccountPatch
): Promise<StaffStoreResult<StaffAccount>> {
  return withStaffStore(
    async (prisma) => {
      const updated = await prisma.user.update({ where: { id }, data: patch });
      return toAccount(updated);
    },
    (store) => {
      const account = store.accounts.find((item) => item.id === id);

      if (!account) {
        throw new StaffRequestError(404, "Staff account not found");
      }

      if (patch.isActive !== undefined) account.isActive = patch.isActive;
      if (patch.isApproved !== undefined) account.isApproved = patch.isApproved;
      account.updatedAt = new Date().toISOString();

      return { data: toAccount(account), changed: true };
    }
  );
}

export async function deleteStaffAccount(
  id: string
): Promise<StaffStoreResult<StaffAccount>> {
  return withStaffStore(
    async (prisma) => {
      const removed = await prisma.user.delete({ where: { id } });
      return toAccount(removed);
    },
    (store) => {
      const index = store.accounts.findIndex((item) => item.id === id);

      if (index < 0) {
        throw new StaffRequestError(404, "Staff account not found");
      }

      const [removed] = store.accounts.splice(index, 1);

      return { data: toAccount(removed), changed: true };
    }
  );
}
