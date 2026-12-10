import { prisma } from "@/lib/portal/prisma";
import { isRecordId, mediaResponse } from "@/lib/media";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!isRecordId(id)) return new Response("Not found", { status: 404 });

  const photo = await prisma.coachPhoto.findUnique({
    where: { coachId: id },
    select: { headerData: true, headerType: true },
  });
  if (!photo?.headerData || !photo.headerType) return new Response("Not found", { status: 404 });

  return mediaResponse(photo.headerData, photo.headerType, "header.jpg");
}
