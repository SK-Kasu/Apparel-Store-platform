import { NextResponse } from "next/server";

export class ApiRequestError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiRequestError";
    this.status = status;
  }
}

function statusOf(error: unknown): number {
  if (error instanceof ApiRequestError) return error.status;

  if (error instanceof Error) {
    const candidate = error as unknown as { status?: unknown; code?: unknown };

    if (typeof candidate.status === "number") return candidate.status;
    if (candidate.code === "P2025") return 404;
    if (candidate.code === "P2002") return 409;
  }

  return 500;
}

export function apiErrorResponse(error: unknown, fallbackMessage: string): NextResponse {
  const status = statusOf(error);
  const message =
    error instanceof Error && error.message ? error.message : fallbackMessage;

  return NextResponse.json({ error: message }, { status });
}
