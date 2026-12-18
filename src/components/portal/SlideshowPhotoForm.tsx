"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { uploadHomeSlideAction } from "@/lib/portal/actions";
import { FileField } from "@/components/ui/FormField";
import Button from "@/components/ui/Button";
import Spinner from "@/components/ui/Spinner";

const PASS_THROUGH = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);
const MAX_EDGE = 2400;
const TARGET_BYTES = 3.5 * 1024 * 1024;

export default function SlideshowPhotoForm() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const input = form.elements.namedItem("file");
    const picked = input instanceof HTMLInputElement ? input.files?.[0] : null;
    if (!picked) {
      setError("Choose a photo to upload.");
      return;
    }

    setPending(true);
    setError("");
    try {
      const file = await photoForUpload(picked);
      const data = new FormData();
      data.set("file", file);
      const result = await uploadHomeSlideAction(data);
      if (result && result.ok === false) {
        setError(result.error);
        return;
      }
      form.reset();
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "That photo could not be prepared.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex max-w-xl flex-col gap-4">
      <fieldset disabled={pending} className="contents">
        <FileField
          id="file"
          name="file"
          label=""
          aria-label="Slideshow Photo"
          required
          accept="image/*,.heic,.heif,.jpg,.jpeg,.png,.webp"
          hint="iPhone photos work, vertical or horizontal. It shows up as soon as you upload it."
        />
        <Button type="submit">Upload Slideshow Photo</Button>
      </fieldset>
      {pending ? (
        <p className="flex items-center gap-2 text-sm text-ink/50">
          <Spinner className="h-4 w-4 text-green-700" /> Saving
        </p>
      ) : null}
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
    </form>
  );
}

async function photoForUpload(file: File) {
  const type = file.type.toLowerCase();
  const name = file.name.toLowerCase();
  const heic = type.includes("heic") || type.includes("heif") || name.endsWith(".heic") || name.endsWith(".heif");
  if (!heic && PASS_THROUGH.has(type) && file.size <= TARGET_BYTES && file.size > 0) return file;

  const image = await loadPhoto(file);
  try {
    const scale = Math.min(1, MAX_EDGE / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("That photo could not be prepared. Try another one.");
    context.drawImage(image.source, 0, 0, canvas.width, canvas.height);

    let quality = 0.86;
    let blob = await canvasToJpeg(canvas, quality);
    while (blob.size > TARGET_BYTES && quality > 0.5) {
      quality -= 0.08;
      blob = await canvasToJpeg(canvas, quality);
    }
    if (blob.size > TARGET_BYTES) throw new Error("That photo is still too large. Try another one.");
    const base = file.name.replace(/\.[^.]+$/, "").replace(/[^\w.\- ()]+/g, "_") || "photo";
    return new File([blob], `${base}.jpg`, { type: "image/jpeg" });
  } finally {
    image.close();
  }
}

async function loadPhoto(file: File) {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
      return {
        width: bitmap.width,
        height: bitmap.height,
        source: bitmap,
        close: () => bitmap.close(),
      };
    } catch {
      // iPhone HEIC often needs the image element instead.
    }
  }

  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("unreadable"));
      element.src = url;
    });
    return {
      width: img.naturalWidth,
      height: img.naturalHeight,
      source: img,
      close: () => URL.revokeObjectURL(url),
    };
  } catch {
    URL.revokeObjectURL(url);
    throw new Error("That iPhone photo could not be read. Choose it again from your photo library.");
  }
}

function canvasToJpeg(canvas: HTMLCanvasElement, quality: number) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) reject(new Error("That photo could not be prepared. Try another one."));
        else resolve(blob);
      },
      "image/jpeg",
      quality,
    );
  });
}
