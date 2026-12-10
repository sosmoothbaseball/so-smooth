import { FileText, X } from "lucide-react";
import { deletePosterAction } from "@/lib/portal/actions";
import { formatWhen } from "@/lib/portal/dates";
import { formatBytes, isDisplayImage, posterLabel } from "@/lib/portal/uploads";
import ActionForm from "@/components/portal/ActionForm";

export type PosterListItem = {
  id: string;
  title: string;
  fileName: string;
  contentType: string;
  size: number;
  createdAt: Date;
  createdBy: { name: string } | null;
};

export default function PosterRow({ poster }: { poster: PosterListItem }) {
  const label = posterLabel(poster);
  const href = `/posters/${poster.id}`;
  const image = isDisplayImage(poster.contentType);

  return (
    <li className="rounded-2xl border border-ink/10 px-4 py-4">
      <div className="flex items-start gap-4">
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="relative h-24 w-16 shrink-0 overflow-hidden rounded-lg border border-ink/10 bg-bone"
        >
          {image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={href} alt="" className="h-full w-full object-cover" />
          ) : (
            <span className="flex h-full flex-col items-center justify-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-green-700">
              <FileText className="h-4 w-4" />
              {poster.contentType === "application/pdf" ? "PDF" : "File"}
            </span>
          )}
        </a>
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-2xl uppercase tracking-wide text-ink">{label}</p>
          <p className="mt-1 truncate text-sm text-ink/55">{poster.fileName}</p>
          <p className="mt-1 text-xs text-ink/45">
            {formatWhen(poster.createdAt)}
            {poster.createdBy?.name ? ` · ${poster.createdBy.name}` : ""}
            {` · ${formatBytes(poster.size)}`}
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
          action={deletePosterAction}
          confirm={{
            title: "Remove this poster?",
            message: "It comes off the homepage. This cannot be undone.",
            confirmLabel: "Delete",
          }}
        >
          <input type="hidden" name="posterId" value={poster.id} />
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
