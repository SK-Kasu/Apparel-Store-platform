import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import type { StaffRole } from "./staff-store";

export * from "./staff-store";

export const SESSION_COOKIE = "rrc_session";

const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

export type SessionUser = { userId: string; role: StaffRole; expiresAt: number };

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
