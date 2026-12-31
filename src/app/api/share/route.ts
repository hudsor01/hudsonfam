import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { prismaErrorCode } from "@/lib/prisma-errors";
import { errorCode } from "@/lib/error-summary";
import { tellOwner } from "@/lib/owner-notice";
import { shareSchema } from "@/lib/shared-item";
import { allowShare, SHARE_COPY, stillOpen } from "@/lib/shared-items";
import { UPLOAD_COPY } from "@/lib/upload-constants";

const MAX_BYTES = 64 * 1024;

const refuse = (error: string, status: number) => NextResponse.json({ error }, { status });

/** The body as text, or null as soon as it is over the limit: the stated size can be missing or wrong. */
async function readText(request: NextRequest): Promise<string | null> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of request.body ?? []) {
    size += chunk.byteLength;
    if (size > MAX_BYTES) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/**
 * POST /api/share: the words of a photo or memory, from anyone. Nothing here is
 * public until the owner approves it. The sender's browser makes the id, so
 * sending again after a failure corrects the same item. Photos follow one at a
 * time at /api/share/photo. JSON only, which other sites can't post.
 */
export async function POST(request: NextRequest) {
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return refuse(UPLOAD_COPY.server, 415);
  }
  const text = await readText(request).catch(() => "");
  if (text === null) return refuse(UPLOAD_COPY.server, 413);
  const parsed = shareSchema.safeParse(parseJson(text));
  if (!parsed.success) return refuse(parsed.error.issues[0].message, 400);

  const { id, memory, who, date, place, ...rest } = parsed.data;
  const data = {
    ...rest,
    memory: memory || null,
    who: who || null,
    date: date || null,
    place: place || null,
  };
  try {
    if (!(await allowShare("words", request))) return refuse(SHARE_COPY.limit, 429);
    const { count } = await prisma.sharedItem.updateMany({ where: stillOpen(id), data });
    if (count === 0) await prisma.sharedItem.create({ data: { id, ...data } });
  } catch (err) {
    if (prismaErrorCode(err) === "P2002") return refuse(SHARE_COPY.closed, 409);
    console.error("share: save failed", { code: errorCode(err) });
    return refuse(UPLOAD_COPY.server, 500);
  }
  // With only photos, there is nothing to look at until the first one is saved.
  if (data.memory) tellOwner({ via: "share", send: id });
  return NextResponse.json({ ok: true }, { status: 201 });
}
