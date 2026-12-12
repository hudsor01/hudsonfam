// Pure helper (AUTHZ-07): maps only the expected Prisma failures to their code.
// Callers translate these into typed ActionResult codes and rethrow everything else.

export type ExpectedPrismaCode = "P2002" | "P2003" | "P2025";

const EXPECTED: readonly string[] = ["P2002", "P2003", "P2025"];

export function prismaErrorCode(err: unknown): ExpectedPrismaCode | null {
  if (typeof err !== "object" || err === null) return null;
  const code = (err as { code?: unknown }).code;
  return typeof code === "string" && EXPECTED.includes(code) ? (code as ExpectedPrismaCode) : null;
}
