/**
 * Phase 43 (D-03) — Thumbnail backfill
 *
 * Rebuilds every existing photo thumbnail at 800px width from its stored
 * original (legacy /data/ originals fall back to the medium key), writing the
 * same derived/{id}-thumbnail.webp key. Never deletes anything.
 *
 * Requires R2_* and DATABASE_URL in .env.local (bun loads it automatically);
 * run from the main working tree only, never a worktree.
 *
 * Usage: bun run scripts/regen-thumbnails.ts [--apply]
 *
 * Dry run by default: downloads each source and builds the thumbnail in
 * memory, writes nothing.
 *
 * Note: published /api/images responses are cached for 5 minutes in the
 * browser and 55 minutes on the Vercel CDN, never immutable (see
 * src/lib/image-cache.ts), so a regenerated thumbnail is served everywhere
 * within about an hour without a cache purge.
 */

import { GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import sharp from "sharp";
import type { Readable } from "stream";
import prisma from "../src/lib/prisma";
import { buildThumbnail, getS3Client } from "../src/lib/images";
import {
  missingRegenEnv,
  runThumbnailRegen,
  type RegenIO,
} from "../src/lib/thumbnail-regen";
import { errorCode } from "../src/lib/error-summary";

const USAGE = "Usage: bun run scripts/regen-thumbnails.ts [--apply]";

async function main() {
  const args = process.argv.slice(2);
  const unknown = args.filter((a) => a !== "--apply");
  if (unknown.length > 0) {
    console.error(USAGE);
    process.exit(1);
  }
  const missing = missingRegenEnv(process.env);
  if (missing.length > 0) {
    // Names only, never values.
    console.error(
      `Missing required env: ${missing.join(", ")}. Run from the main working tree with .env.local present.`
    );
    process.exit(1);
  }
  const apply = process.argv.includes("--apply");
  console.log(apply ? "Mode: APPLY (writing thumbnails)" : "Mode: dry run (no writes)");

  const io: RegenIO = {
    async listPhotos(cursor, take) {
      return prisma.photo.findMany({
        orderBy: { id: "asc" },
        take,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        select: { id: true, originalPath: true },
      });
    },
    async getObject(key) {
      const resp = await getS3Client().send(
        new GetObjectCommand({ Bucket: process.env.R2_BUCKET, Key: key })
      );
      const chunks: Buffer[] = [];
      for await (const chunk of resp.Body as Readable) {
        chunks.push(Buffer.from(chunk));
      }
      return Buffer.concat(chunks);
    },
    async putObject(key, body) {
      await getS3Client().send(
        new PutObjectCommand({
          Bucket: process.env.R2_BUCKET,
          Key: key,
          Body: body,
          ContentType: "image/webp",
        })
      );
    },
    async build(source) {
      const data = await buildThumbnail(source);
      const meta = await sharp(data).metadata();
      return { data, width: meta.width ?? 0, height: meta.height ?? 0 };
    },
    log: (line) => console.log(line),
  };

  try {
    const s = await runThumbnailRegen(io, { apply });
    console.log(
      `total=${s.total} wrote=${s.written} wouldWrite=${s.wouldWrite} legacySource=${s.legacySource} failed=${s.failed.length}`
    );
    for (const f of s.failed) console.log(`failed id: ${f.id}`);
    if (s.failed.length > 0) process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  // Code only: Prisma and SDK messages can embed the Neon or R2 host.
  console.error(`regen-thumbnails failed: ${errorCode(err)}`);
  process.exit(1);
});
