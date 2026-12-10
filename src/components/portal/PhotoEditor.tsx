"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import type { ActionResult } from "@/lib/portal/actions";
import ActionForm from "@/components/portal/ActionForm";
import Button from "@/components/ui/Button";
import { cn } from "@/lib/utils";

type Kind = "header" | "circle";

type Frame = { w: number; h: number };
type View = { zoom: number; x: number; y: number };

function layoutFor(image: HTMLImageElement, frame: Frame, zoom: number) {
  const base = Math.max(frame.w / image.naturalWidth, frame.h / image.naturalHeight);
  return {
    w: image.naturalWidth * base * zoom,
    h: image.naturalHeight * base * zoom,
  };
}

function clampOffset(x: number, y: number, size: { w: number; h: number }, frame: Frame) {
  return {
    x: Math.min(0, Math.max(frame.w - size.w, x)),
    y: Math.min(0, Math.max(frame.h - size.h, y)),
  };
}

function centered(size: { w: number; h: number }, frame: Frame) {
  return clampOffset((frame.w - size.w) / 2, (frame.h - size.h) / 2, size, frame);
}

export default function PhotoEditor({
  kind,
  currentUrl,
  saveAction,
  removeAction,
}: {
  kind: Kind;
  currentUrl: string | null;
  saveAction: (formData: FormData) => Promise<ActionResult>;
  removeAction: (formData: FormData) => Promise<ActionResult>;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<Frame>({ w: 0, h: 0 });
  const imageRef = useRef<HTMLImageElement | null>(null);
  const placedRef = useRef(false);
  const dragRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [frame, setFrame] = useState<Frame>({ w: 0, h: 0 });
  const [view, setView] = useState<View>({ zoom: 1, x: 0, y: 0 });
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [dragging, setDragging] = useState(false);

  const circle = kind === "circle";
  const size = image && frame.w > 0 ? layoutFor(image, frame, view.zoom) : null;

  useEffect(() => {
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [objectUrl]);

  useEffect(() => {
    const el = boxRef.current;
    if (!el || !objectUrl) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      const next = { w: rect.width, h: rect.height };
      frameRef.current = next;
      setFrame(next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [objectUrl]);

  useEffect(() => {
    if (!image || frame.w < 2) return;
    setView((current) => {
      const nextSize = layoutFor(image, frame, placedRef.current ? current.zoom : 1);
      if (!placedRef.current) {
        placedRef.current = true;
        return { zoom: 1, ...centered(nextSize, frame) };
      }
      const next = clampOffset(current.x, current.y, nextSize, frame);
      if (next.x === current.x && next.y === current.y) return current;
      return { ...current, ...next };
    });
  }, [frame, image]);

  function frameNow() {
    const rect = boxRef.current?.getBoundingClientRect();
    if (!rect || rect.width < 2) return frameRef.current;
    const next = { w: rect.width, h: rect.height };
    frameRef.current = next;
    return next;
  }

  function clearSelection() {
    setObjectUrl((current) => {
      if (current) URL.revokeObjectURL(current);
      return null;
    });
    setImage(null);
    imageRef.current = null;
    placedRef.current = false;
    setView({ zoom: 1, x: 0, y: 0 });
    setError("");
    if (inputRef.current) inputRef.current.value = "";
  }

  function takeFile(file: File | null) {
    if (!file) return;
    if (!file.type.startsWith("image/") && !/\.(jpe?g|png|webp|gif|heic|heif|avif)$/i.test(file.name)) {
      setError("Choose a JPG, PNG, or WEBP.");
      return;
    }
    setError("");
    setImage(null);
    imageRef.current = null;
    placedRef.current = false;
    setView({ zoom: 1, x: 0, y: 0 });
    const url = URL.createObjectURL(file);
    setObjectUrl((current) => {
      if (current) URL.revokeObjectURL(current);
      return url;
    });
  }

  function onImageLoad(event: React.SyntheticEvent<HTMLImageElement>) {
    const img = event.currentTarget;
    const box = frameNow();
    const nextSize = layoutFor(img, box, 1);
    const place = centered(nextSize, box);
    imageRef.current = img;
    if (box.w > 2) placedRef.current = true;
    setImage(img);
    setFrame(box);
    setView({ zoom: 1, x: place.x, y: place.y });
  }

  function onZoom(nextZoom: number) {
    const img = imageRef.current;
    if (!img) return;
    const box = frameNow();
    setView((current) => {
      const prev = layoutFor(img, box, current.zoom);
      const next = layoutFor(img, box, nextZoom);
      const rx = prev.w ? (box.w / 2 - current.x) / prev.w : 0.5;
      const ry = prev.h ? (box.h / 2 - current.y) / prev.h : 0.5;
      const place = clampOffset(box.w / 2 - rx * next.w, box.h / 2 - ry * next.h, next, box);
      return { zoom: nextZoom, ...place };
    });
  }

  async function onSave() {
    const img = imageRef.current;
    const box = frameNow();
    if (!img || box.w < 2) return;
    setPending(true);
    setError("");
    const drawn = layoutFor(img, box, view.zoom);
    const sx = (-view.x / drawn.w) * img.naturalWidth;
    const sy = (-view.y / drawn.h) * img.naturalHeight;
    const sw = (box.w / drawn.w) * img.naturalWidth;
    const sh = (box.h / drawn.h) * img.naturalHeight;
    const canvas = document.createElement("canvas");
    canvas.width = circle ? 640 : 1600;
    canvas.height = circle ? 640 : 900;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      setPending(false);
      setError("Could not prepare that photo.");
      return;
    }
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, "image/jpeg", 0.9);
    });
    if (!blob) {
      setPending(false);
      setError("Could not prepare that photo.");
      return;
    }
    const body = new FormData();
    body.set("photo", new File([blob], circle ? "circle.jpg" : "header.jpg", { type: "image/jpeg" }));
    const result = await saveAction(body);
    setPending(false);
    if (result.ok === false) {
      setError(result.error);
      return;
    }
    clearSelection();
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-4">
      {currentUrl && !objectUrl ? (
        <div className={cn(circle ? "mx-auto w-36" : "max-w-xl")}>
          <div
            className={cn(
              "relative overflow-hidden bg-green-950",
              circle ? "aspect-square rounded-full ring-2 ring-yellow-500" : "aspect-video rounded-2xl",
            )}
          >
            <Image src={currentUrl} alt="" fill unoptimized className="object-cover" sizes="36rem" />
          </div>
        </div>
      ) : null}

      {objectUrl ? (
        <div className="flex flex-col gap-4">
          <div className={cn(circle && "mx-auto w-full max-w-[280px]")}>
            <div
              ref={boxRef}
              className={cn(
                "relative overflow-hidden bg-ink touch-none",
                circle ? "aspect-square rounded-full ring-2 ring-yellow-500" : "aspect-video rounded-2xl ring-2 ring-yellow-500",
                dragging ? "cursor-grabbing" : "cursor-grab",
              )}
              onPointerDown={(event) => {
                if (!imageRef.current) return;
                event.currentTarget.setPointerCapture(event.pointerId);
                dragRef.current = { x: event.clientX, y: event.clientY, ox: view.x, oy: view.y };
                setDragging(true);
              }}
              onPointerMove={(event) => {
                const drag = dragRef.current;
                const img = imageRef.current;
                if (!drag || !img) return;
                const box = frameNow();
                const drawn = layoutFor(img, box, view.zoom);
                const place = clampOffset(
                  drag.ox + (event.clientX - drag.x),
                  drag.oy + (event.clientY - drag.y),
                  drawn,
                  box,
                );
                setView((current) => ({ ...current, ...place }));
              }}
              onPointerUp={() => {
                dragRef.current = null;
                setDragging(false);
              }}
              onPointerCancel={() => {
                dragRef.current = null;
                setDragging(false);
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={objectUrl}
                alt=""
                draggable={false}
                onLoad={onImageLoad}
                onError={() => {
                  clearSelection();
                  setError("This photo could not be opened. Use a JPG, PNG, or WEBP.");
                }}
                className={cn(
                  "absolute left-0 top-0 max-w-none select-none",
                  image ? "opacity-100" : "opacity-0",
                )}
                style={
                  size
                    ? { width: size.w, height: size.h, transform: `translate(${view.x}px, ${view.y}px)` }
                    : undefined
                }
              />
              {!circle ? (
                <div className="pointer-events-none absolute inset-0">
                  <div className="absolute inset-y-0 left-1/3 w-px bg-white/25" />
                  <div className="absolute inset-y-0 left-2/3 w-px bg-white/25" />
                  <div className="absolute inset-x-0 top-1/3 h-px bg-white/25" />
                  <div className="absolute inset-x-0 top-2/3 h-px bg-white/25" />
                </div>
              ) : null}
            </div>
          </div>

          <label className="flex flex-col gap-2">
            <span className="text-xs font-semibold uppercase tracking-[0.18em] text-ink/55">Zoom</span>
            <input
              type="range"
              min={1}
              max={3}
              step={0.01}
              value={view.zoom}
              disabled={!image}
              onChange={(event) => onZoom(Number(event.target.value))}
              className="w-full accent-green-700"
            />
          </label>
          <p className="text-sm text-ink/55">
            {circle
              ? "Drag the photo and zoom until it sits in the circle."
              : "Drag the photo and zoom until it sits in the rectangle."}
          </p>
          <div className="flex flex-wrap gap-3">
            <Button type="button" onClick={() => void onSave()} disabled={pending || !image}>
              {pending ? "Saving" : circle ? "Save Circle Photo" : "Save Header Photo"}
            </Button>
            <Button type="button" variant="onLight" onClick={clearSelection} disabled={pending}>
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" onClick={() => inputRef.current?.click()}>
            {currentUrl ? "Change Photo" : "Choose Photo"}
          </Button>
          {currentUrl ? (
            <ActionForm
              action={removeAction}
              confirm={{
                title: circle ? "Remove the lessons photo?" : "Remove the staff photo?",
                message: circle
                  ? "Your lesson card goes back to initials."
                  : "Your staff card goes back to the original photo.",
                confirmLabel: "Remove",
              }}
            >
              <Button type="submit" variant="onLight">
                Remove
              </Button>
            </ActionForm>
          ) : null}
        </div>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif,.jpg,.jpeg,.png,.webp,.gif,.heic,.heif"
        className="sr-only"
        onChange={(event) => takeFile(event.target.files?.[0] ?? null)}
      />
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
    </div>
  );
}
