import PosterTile from "@/components/home/PosterTile";
import { getPosters } from "@/lib/portal/queries";
import { posterLabel } from "@/lib/portal/uploads";
import { cn } from "@/lib/utils";

export default async function Posters() {
  const posters = await getPosters();
  if (posters.length === 0) return null;
  const featured = posters.length === 1;

  return (
    <section className="bg-bone py-10 sm:py-14">
      <div
        className={cn(
          "mx-auto px-6",
          featured ? "max-w-5xl" : "grid max-w-7xl grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3",
        )}
      >
        {posters.map((poster) => (
          <PosterTile
            key={poster.id}
            id={poster.id}
            label={posterLabel(poster)}
            contentType={poster.contentType}
            featured={featured}
          />
        ))}
      </div>
    </section>
  );
}
