"use client";

import { useState } from "react";
import { FileText } from "lucide-react";
import { isDisplayImage } from "@/lib/portal/uploads";

export default function PosterTile({
  id,
  label,
  contentType,
}: {
  id: string;
  label: string;
  contentType: string;
}) {
  const href = `/posters/${id}`;
  const [failed, setFailed] = useState(false);
  const showImage = isDisplayImage(contentType) && !failed;
  const pdf = contentType === "application/pdf";

  return (
    <article className="flex flex-col">
      <div className="relative aspect-[3/4] overflow-hidden rounded-3xl border border-ink/10 bg-white shadow-[0_24px_50px_-28px_rgba(7,16,12,0.35)]">
        {showImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={href}
            alt={label}
            className="h-full w-full object-contain bg-ink"
            onError={() => setFailed(true)}
          />
        ) : pdf ? (
          <iframe title={label} src={`${href}#toolbar=0&navpanes=0`} className="pointer-events-none h-full w-full bg-white" />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-3 bg-green-800 px-6 text-center">
            <FileText className="h-10 w-10 text-yellow-400" />
            <span className="font-display text-3xl uppercase tracking-wide text-bone">Poster</span>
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
      <p className="mt-3 truncate font-display text-2xl uppercase tracking-wide text-ink">{label}</p>
    </article>
  );
}
