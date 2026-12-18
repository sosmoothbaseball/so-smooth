import { X } from "lucide-react";
import { deleteHomeSlideAction } from "@/lib/portal/actions";
import { formatWhen } from "@/lib/portal/dates";
import { formatBytes, homeSlideLabel } from "@/lib/portal/uploads";
import ActionForm from "@/components/portal/ActionForm";

export type HomeSlideListItem = {
  id: string;
  title: string;
  fileName: string;
  contentType: string;
  size: number;
  createdAt: Date;
  createdBy: { name: string } | null;
};

export default function HomeSlideRow({ slide }: { slide: HomeSlideListItem }) {
  const label = homeSlideLabel(slide);
  const href = `/slides/${slide.id}`;

  return (
    <li className="rounded-2xl border border-ink/10 px-4 py-4">
      <div className="flex items-start gap-4">
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="relative h-20 w-32 shrink-0 overflow-hidden rounded-lg border border-ink/10 bg-bone"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={href} alt="" className="h-full w-full object-cover" />
        </a>
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-2xl uppercase tracking-wide text-ink">{label}</p>
          <p className="mt-1 truncate text-sm text-ink/55">{slide.fileName}</p>
          <p className="mt-1 text-xs text-ink/45">
            {formatWhen(slide.createdAt)}
            {slide.createdBy?.name ? ` · ${slide.createdBy.name}` : ""}
            {` · ${formatBytes(slide.size)}`}
          </p>
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 inline-block text-xs font-semibold uppercase tracking-wide text-green-700 hover:text-green-800"
          >
            View
          </a>
        </div>
        <ActionForm
          action={deleteHomeSlideAction}
          confirm={{
            title: "Remove this photo?",
            message: "It comes off the homepage slideshow. This cannot be undone.",
            confirmLabel: "Delete",
          }}
        >
          <input type="hidden" name="slideId" value={slide.id} />
          <button
            type="submit"
            aria-label={`Remove ${label}`}
            className="rounded-full border border-ink/10 p-2 text-ink/40 transition-colors hover:border-red-300 hover:text-red-700"
          >
            <X className="h-4 w-4" />
          </button>
        </ActionForm>
      </div>
    </li>
  );
}
