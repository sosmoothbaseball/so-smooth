import { requireCoach } from "@/lib/portal/auth";
import { getHomeSlides } from "@/lib/portal/queries";
import PortalShell from "@/components/portal/PortalShell";
import PortalPanel from "@/components/portal/PortalPanel";
import HomeSlideRow from "@/components/portal/HomeSlideRow";
import SlideshowPhotoForm from "@/components/portal/SlideshowPhotoForm";

export default async function CoachPhotosPage() {
  const user = await requireCoach();
  const slides = await getHomeSlides();

  return (
    <PortalShell user={user} pathname="/portal/coach/photos">
      <div className="flex flex-col gap-6">
        <PortalPanel
          title="Slideshow Photo"
          description="Any coach can add one, including a photo from an iPhone. It shows behind the Built for Real Player Growth heading."
        >
          <SlideshowPhotoForm />
        </PortalPanel>

        <PortalPanel
          title="On The Homepage"
          description="Every coach can take a photo down. Deleting it removes it from the slideshow."
        >
          <p className="mb-4 text-xs uppercase tracking-wide text-ink/40">
            {slides.length} {slides.length === 1 ? "photo" : "photos"}
          </p>
          <ul className="flex flex-col gap-3">
            {slides.length === 0 ? (
              <li className="text-sm text-ink/50">No photos yet.</li>
            ) : (
              slides.map((slide) => <HomeSlideRow key={slide.id} slide={slide} />)
            )}
          </ul>
        </PortalPanel>
      </div>
    </PortalShell>
  );
}
