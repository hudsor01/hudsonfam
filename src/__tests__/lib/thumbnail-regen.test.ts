// @vitest-environment node
import { describe, it, expect, vi } from "vitest";
import {
  missingRegenEnv,
  planThumbnailRegen,
  runThumbnailRegen,
  type RegenIO,
  type RegenPhoto,
} from "@/lib/thumbnail-regen";

function makeIO(photos: RegenPhoto[], overrides: Partial<RegenIO> = {}) {
  const events: string[] = [];
  const logs: string[] = [];
  const io: RegenIO = {
    listPhotos: vi.fn(async (cursor: string | null, take: number) => {
      const start = cursor ? photos.findIndex((p) => p.id === cursor) + 1 : 0;
      return photos.slice(start, start + take);
    }),
    getObject: vi.fn(async (key: string) => {
      events.push(`get:${key}`);
      await Promise.resolve();
      return Buffer.from("src");
    }),
    putObject: vi.fn(async (key: string) => {
      events.push(`put:${key}`);
      await new Promise((r) => setTimeout(r, 1));
      events.push(`putdone:${key}`);
    }),
    build: vi.fn(async () => ({ data: Buffer.from("thumb"), width: 800, height: 600 })),
    log: (line: string) => {
      logs.push(line);
    },
    ...overrides,
  };
  return { io, events, logs };
}

const three: RegenPhoto[] = [
  { id: "a", originalPath: "originals/x/a.webp" },
  { id: "b", originalPath: "originals/x/b.webp" },
  { id: "c", originalPath: "/data/photos/c.jpg" },
];

describe("planThumbnailRegen", () => {
  it("uses the stored original for R2-era photos", () => {
    expect(
      planThumbnailRegen({ id: "p1", originalPath: "originals/unassigned/p1.webp" })
    ).toEqual({
      id: "p1",
      sourceKey: "originals/unassigned/p1.webp",
      targetKey: "derived/p1-thumbnail.webp",
      legacySource: false,
    });
  });

  it("falls back to the medium key for legacy /data/ originals", () => {
    const step = planThumbnailRegen({ id: "p2", originalPath: "/data/photos/x.jpg" });
    expect(step.sourceKey).toBe("derived/p2-medium.webp");
    expect(step.targetKey).toBe("derived/p2-thumbnail.webp");
    expect(step.legacySource).toBe(true);
  });
});

describe("missingRegenEnv", () => {
  const full = {
    DATABASE_URL: "postgres://u:p@host/db",
    R2_BUCKET: "bucket",
    R2_ENDPOINT: "https://acct.example",
    R2_ACCESS_KEY_ID: "id",
    R2_SECRET_ACCESS_KEY: "secret",
  };

  it("returns nothing when every var is set", () => {
    expect(missingRegenEnv(full)).toEqual([]);
  });

  it("returns only the names of unset or blank vars, never values", () => {
    const missing = missingRegenEnv({ ...full, R2_ENDPOINT: undefined, R2_BUCKET: "  " });
    expect(missing).toEqual(["R2_BUCKET", "R2_ENDPOINT"]);
    expect(missing.join(" ")).not.toMatch(/postgres|secret|https/);
  });
});

describe("runThumbnailRegen", () => {
  it("dry run reads and builds but never writes", async () => {
    const { io } = makeIO(three);
    const summary = await runThumbnailRegen(io, { apply: false, pageSize: 2 });
    expect(io.getObject).toHaveBeenCalledTimes(3);
    expect(io.build).toHaveBeenCalledTimes(3);
    expect(io.putObject).not.toHaveBeenCalled();
    expect(summary).toMatchObject({ total: 3, wouldWrite: 3, written: 0, legacySource: 1 });
    expect(summary.failed).toEqual([]);
  });

  it("apply writes sequentially to the target key", async () => {
    const { io, events } = makeIO(three);
    const summary = await runThumbnailRegen(io, { apply: true, pageSize: 2 });
    expect(io.putObject).toHaveBeenCalledTimes(3);
    expect(io.putObject).toHaveBeenNthCalledWith(1, "derived/a-thumbnail.webp", Buffer.from("thumb"));
    expect(summary.written).toBe(3);
    expect(summary.wouldWrite).toBe(0);
    expect(events).toEqual([
      "get:originals/x/a.webp",
      "put:derived/a-thumbnail.webp",
      "putdone:derived/a-thumbnail.webp",
      "get:originals/x/b.webp",
      "put:derived/b-thumbnail.webp",
      "putdone:derived/b-thumbnail.webp",
      "get:derived/c-medium.webp",
      "put:derived/c-thumbnail.webp",
      "putdone:derived/c-thumbnail.webp",
    ]);
  });

  it("records failures and continues", async () => {
    const { io } = makeIO(three, {
      getObject: vi.fn(async (key: string) => {
        if (key.includes("/b.")) {
          throw Object.assign(new Error("The specified key does not exist."), { name: "NoSuchKey" });
        }
        return Buffer.from("src");
      }),
    });
    const summary = await runThumbnailRegen(io, { apply: true });
    expect(summary.failed).toEqual([{ id: "b", error: "NoSuchKey" }]);
    expect(summary.written).toBe(2);
    expect(summary.total).toBe(3);
  });

  it("never logs endpoint or credential-looking text", async () => {
    const { io, logs } = makeIO(three);
    await runThumbnailRegen(io, { apply: true });
    expect(logs.length).toBeGreaterThan(0);
    for (const line of logs) {
      expect(line).not.toMatch(/R2_|http|secret/i);
    }
  });

  it("logs only the photo id and a sanitized code when the SDK error embeds the endpoint", async () => {
    const hostError = Object.assign(
      new Error("getaddrinfo ENOTFOUND b.acct.r2.cloudflarestorage.com"),
      { code: "ENOTFOUND" }
    );
    const urlError = new Error(
      "Signature mismatch for https://acct.r2.cloudflarestorage.com/bucket/x R2_SECRET_ACCESS_KEY"
    );
    const hostAsCode = Object.assign(new Error("boom"), {
      Code: "b.acct.r2.cloudflarestorage.com",
      name: "https://acct.r2.cloudflarestorage.com",
    });
    const { io, logs } = makeIO(three, {
      getObject: vi.fn(async (key: string) => {
        if (key.includes("/a.")) throw hostError;
        if (key.includes("/b.")) throw urlError;
        throw hostAsCode;
      }),
    });
    const summary = await runThumbnailRegen(io, { apply: true });
    expect(summary.failed).toEqual([
      { id: "a", error: "ENOTFOUND" },
      { id: "b", error: "Error" },
      { id: "c", error: "Error" },
    ]);
    expect(logs).toEqual(["failed a: ENOTFOUND", "failed b: Error", "failed c: Error"]);
    for (const line of logs) {
      for (const banned of ["http", "r2", "cloudflarestorage", "R2_"]) {
        expect(line).not.toContain(banned);
      }
    }
  });
});
