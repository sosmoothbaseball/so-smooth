import { contentDisposition } from "@/lib/portal/uploads";

export function mediaResponse(data: Uint8Array, contentType: string, fileName: string) {
  const copy = new ArrayBuffer(data.byteLength);
  new Uint8Array(copy).set(data);
  return new Response(copy, {
    headers: {
      "Content-Type": contentType,
      "Content-Length": String(copy.byteLength),
      "Content-Disposition": contentDisposition(fileName),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=86400",
    },
  });
}

export function isRecordId(id: string) {
  return /^[a-z0-9_-]{8,64}$/i.test(id);
}
