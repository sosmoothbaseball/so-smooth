export const POSTER_MAX_BYTES = 4 * 1024 * 1024;
export const HOME_SLIDE_MAX_BYTES = 4 * 1024 * 1024;
export const PHOTO_MAX_BYTES = 3 * 1024 * 1024;

const DISPLAY_IMAGES = new Set([
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "image/avif",
  "image/bmp",
]);

const PHOTO_IMAGES = new Set(["image/jpeg", "image/png", "image/webp"]);

export function formatBytes(size: number) {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${Math.max(1, Math.round(size / 1024))} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

export function posterLabel(poster: { title: string; fileName: string }) {
  const title = poster.title.trim();
  if (title) return title;
  return poster.fileName.replace(/\.[^.]+$/, "") || "Poster";
}

export function homeSlideLabel(slide: { title: string; fileName: string }) {
  const title = slide.title.trim();
  if (title) return title;
  return slide.fileName.replace(/\.[^.]+$/, "") || "Photo";
}

export function isDisplayImage(contentType: string) {
  return DISPLAY_IMAGES.has(contentType);
}

export function safeFileName(name: string) {
  const base = name.split(/[/\\]/).pop() || "poster";
  const cleaned = base.replace(/[^\w.\- ()]+/g, "_").replace(/^\.+/, "").slice(0, 120);
  return cleaned || "poster";
}

function brand(bytes: Uint8Array, start: number, length: number) {
  let text = "";
  for (let index = 0; index < length; index += 1) {
    text += String.fromCharCode(bytes[start + index] || 0);
  }
  return text.toLowerCase();
}

export function sniffContentType(bytes: Uint8Array) {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return "image/png";
  }
  if (bytes.length >= 6 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) {
    return "image/gif";
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    brand(bytes, 8, 4) === "webp"
  ) {
    return "image/webp";
  }
  if (
    bytes.length >= 5 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46
  ) {
    return "application/pdf";
  }
  if (bytes.length >= 2 && bytes[0] === 0x42 && bytes[1] === 0x4d) return "image/bmp";
  if (
    bytes.length >= 4 &&
    ((bytes[0] === 0x49 && bytes[1] === 0x49 && bytes[2] === 0x2a && bytes[3] === 0x00) ||
      (bytes[0] === 0x4d && bytes[1] === 0x4d && bytes[2] === 0x00 && bytes[3] === 0x2a))
  ) {
    return "image/tiff";
  }
  if (bytes.length >= 12 && brand(bytes, 4, 4) === "ftyp") {
    const kind = brand(bytes, 8, 4);
    if (kind.startsWith("hei") || kind === "mif1" || kind === "msf1") return "image/heic";
    if (kind.startsWith("avi")) return "image/avif";
  }
  return null;
}

export function posterContentType(bytes: Uint8Array) {
  const type = sniffContentType(bytes);
  if (!type) return null;
  if (type === "application/pdf" || type.startsWith("image/")) return type;
  return null;
}

export function photoContentType(bytes: Uint8Array) {
  const type = sniffContentType(bytes);
  if (!type || !PHOTO_IMAGES.has(type)) return null;
  return type;
}

export function contentDisposition(fileName: string) {
  const ascii = safeFileName(fileName).replace(/"/g, "");
  return `inline; filename="${ascii}"`;
}
