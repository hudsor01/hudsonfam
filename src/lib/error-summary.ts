// Log-safe error descriptors. SDK, network and Prisma errors routinely embed
// hostnames, endpoints or request arguments in their message, so logs carry a
// short code instead of the raw error object.

// Codes are identifiers (NoSuchKey, ENOTFOUND, P2025). No dots, slashes or
// colons, so a hostname or URL can never pass as a code.
const SAFE_CODE = /^[A-Za-z0-9_-]{1,64}$/;

/** Sanitized error code: AWS `Code`, Node/Prisma `code`, then `name`; else "Error". */
export function errorCode(err: unknown): string {
  if (err && typeof err === "object") {
    const e = err as { Code?: unknown; code?: unknown; name?: unknown };
    for (const candidate of [e.Code, e.code, e.name]) {
      if (typeof candidate === "string" && SAFE_CODE.test(candidate)) {
        return candidate;
      }
    }
  }
  return "Error";
}
