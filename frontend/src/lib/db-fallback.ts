export type Source = "database" | "mock";

export type MutationResult<T> = {
  data: T;
  source: Source;
  warning?: string;
};

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Unknown database error";
}

export function isDatabaseUnavailable(error: unknown): boolean {
  if (!(error instanceof Error)) return false;

  const code = (error as Error & { code?: string }).code ?? "";
  const name = error.name;
  const message = error.message.toLowerCase();

  if (name === "PrismaClientInitializationError") return true;

  return (
    /^(p1000|p1001|p1002|p1003|p1012|p1017|p1018|p1021|p1022|p2021|p2022)$/.test(code) ||
    message.includes("can't reach database") ||
    message.includes("cant reach database") ||
    message.includes("timed out") ||
    message.includes("econnrefused") ||
    message.includes("enotfound") ||
    message.includes("did not initialize") ||
    message.includes("environment variable not found")
  );
}

export function fallbackEnabled(): boolean {
  return process.env.INVENTORY_DB_FALLBACK !== "false";
}

export async function withDatabaseFallback<T>(
  operation: () => Promise<T>,
  fallback: () => T
): Promise<MutationResult<T>> {
  try {
    return { data: await operation(), source: "database" };
  } catch (error) {
    if (!isDatabaseUnavailable(error) || !fallbackEnabled()) {
      throw error;
    }

    return { data: fallback(), source: "mock", warning: errorMessage(error) };
  }
}
