"use client";

import { useState } from "react";
import { FileText } from "lucide-react";
import { isDisplayImage } from "@/lib/portal/uploads";

export default function PosterTile({
  id,
  label,
  contentType,
  featured = false,
}: {
  id: string;
  label: string;
  contentType: string;
  featured?: boolean;
}) {
  const href = `/posters/${id}`;
  const [failed, setFailed] = useState(false);
  const showImage = isDisplayImage(contentType) && !failed;
  const pdf = contentType === "application/pdf";

  return (
    <article>
      <div
        className={
          featured
            ? "relative overflow-hidden rounded-3xl border border-ink/10 bg-white shadow-[0_30px_60px_-28px_rgba(7,16,12,0.4)]"
            : "relative aspect-[3/4] overflow-hidden rounded-3xl border border-ink/10 bg-white shadow-[0_24px_50px_-28px_rgba(7,16,12,0.35)]"
        }
      >
        {showImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={href}
            alt={label}
            className={featured ? "h-auto w-full" : "h-full w-full object-contain"}
            onError={() => setFailed(true)}
          />
        ) : pdf ? (
          <iframe
            title={label}
            src={`${href}#toolbar=0&navpanes=0`}
            className={`pointer-events-none w-full bg-white ${featured ? "h-[75vh]" : "h-full"}`}
          />
        ) : (
          <div
            className={`flex flex-col items-center justify-center gap-3 bg-green-800 px-6 text-center ${featured ? "aspect-[4/3]" : "h-full"}`}
          >
            <FileText className="h-10 w-10 text-yellow-400" />
            <span className="font-display text-3xl uppercase tracking-wide text-bone">Open</span>
          </div>
        )}
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="absolute inset-0"
          aria-label={`Open ${label}`}
        />
      </div>
    </article>
  );
}
