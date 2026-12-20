// Pure helper (AUTHZ-07): maps only the expected Prisma failures to their code.
// Callers translate these into typed ActionResult codes and rethrow everything else.

export type ExpectedPrismaCode = "P2002" | "P2003" | "P2025";

const EXPECTED: readonly string[] = ["P2002", "P2003", "P2025"];

export function prismaErrorCode(err: unknown): ExpectedPrismaCode | null {
  if (typeof err !== "object" || err === null) return null;
  const code = (err as { code?: unknown }).code;
  return typeof code === "string" && EXPECTED.includes(code) ? (code as ExpectedPrismaCode) : null;
}

// 50 WR-01: Postgres aborted the transaction to break a deadlock (40P01) or a
// serialization conflict (40001). Prisma reports it as P2034 for model queries;
// a $queryRaw statement reports P2010 carrying the driver adapter error. The
// transaction rolled back, so the caller may report a retryable failure.
const CONFLICT_SQLSTATES: readonly string[] = ["40P01", "40001"];

export function isTransactionConflict(err: unknown): boolean {
  if (typeof err !== "object" || err === null) return false;
  const { code, meta } = err as { code?: unknown; meta?: unknown };
  if (code === "P2034") return true;
  if (code !== "P2010" || typeof meta !== "object" || meta === null) return false;
  const cause = (meta as { driverAdapterError?: { cause?: { kind?: unknown; originalCode?: unknown } } })
    .driverAdapterError?.cause;
  if (!cause) return false;
  return (
    cause.kind === "TransactionWriteConflict" ||
    (typeof cause.originalCode === "string" && CONFLICT_SQLSTATES.includes(cause.originalCode))
  );
}
