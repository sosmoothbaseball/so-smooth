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
    select: { circleData: true, circleType: true },
  });
  if (!photo?.circleData || !photo.circleType) return new Response("Not found", { status: 404 });

  return mediaResponse(photo.circleData, photo.circleType, "circle.jpg");
}
