import { prisma } from "@/lib/portal/prisma";
import { isRecordId, mediaResponse } from "@/lib/media";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!isRecordId(id)) return new Response("Not found", { status: 404 });

  const poster = await prisma.poster.findUnique({
    where: { id },
    select: { data: true, contentType: true, fileName: true },
  });
  if (!poster) return new Response("Not found", { status: 404 });

  return mediaResponse(poster.data, poster.contentType, poster.fileName);
}
