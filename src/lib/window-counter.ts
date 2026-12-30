import { randomUUID } from "node:crypto";

export type CounterClient = {
  $queryRaw<T>(query: TemplateStringsArray, ...values: unknown[]): Promise<T>;
};

/**
 * Adds one to a counter in the `rateLimit` table and returns the new count.
 * One atomic statement, so requests running at the same time each get their own
 * number. A counter whose window has ended starts again at 1 with `windowEnd`.
 *
 * `lastRequest` holds the window END for these rows: Better Auth's DB limiter
 * prunes rows with lastRequest < now - longest window (60 s), so storing the
 * window end keeps the row alive until then. Better Auth only reads `ip|path`
 * keys, so prefixed keys (`email|`, `upload|`) never collide.
 */
export async function bumpWindowCounter(
  db: CounterClient,
  key: string,
  windowEnd: number,
  now: number,
): Promise<number> {
  const id = randomUUID();
  const expiry = BigInt(windowEnd);
  const nowBig = BigInt(now);
  const rows = await db.$queryRaw<{ count: number }[]>`
      INSERT INTO "rateLimit" ("id", "key", "count", "lastRequest") VALUES (${id}, ${key}, 1, ${expiry})
      ON CONFLICT ("key") DO UPDATE SET
        "count" = CASE WHEN "rateLimit"."lastRequest" <= ${nowBig} THEN 1 ELSE "rateLimit"."count" + 1 END,
        "lastRequest" = CASE WHEN "rateLimit"."lastRequest" <= ${nowBig} THEN ${expiry} ELSE "rateLimit"."lastRequest" END
      RETURNING "count"`;
  return Number(rows[0]?.count ?? 1);
}
