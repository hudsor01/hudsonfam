import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { prismaErrorCode } from "@/lib/prisma-errors";
import { errorCode } from "@/lib/error-summary";
import { shareSchema } from "@/lib/shared-item";
import { allowShare, SHARE_COPY, stillOpen } from "@/lib/shared-items";
import { UPLOAD_COPY } from "@/lib/upload-constants";

const refuse = (error: string, status: number) => NextResponse.json({ error }, { status });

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
  if (!(Number(request.headers.get("content-length")) <= 64 * 1024)) {
    return refuse(UPLOAD_COPY.server, 413);
  }
  const parsed = shareSchema.safeParse(await request.json().catch(() => null));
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
  return NextResponse.json({ ok: true }, { status: 201 });
}
