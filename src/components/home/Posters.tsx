import SectionHeading from "@/components/ui/SectionHeading";
import PosterTile from "@/components/home/PosterTile";
import { getPosters } from "@/lib/portal/queries";
import { posterLabel } from "@/lib/portal/uploads";

export default async function Posters() {
  const posters = await getPosters();
  if (posters.length === 0) return null;

  return (
    <section className="bg-bone py-16 sm:py-24">
      <div className="mx-auto max-w-7xl px-6">
        <SectionHeading eyebrow="From The Coaches" title="Posters" align="left" />
        <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {posters.map((poster) => (
            <PosterTile
              key={poster.id}
              id={poster.id}
              label={posterLabel(poster)}
              contentType={poster.contentType}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
