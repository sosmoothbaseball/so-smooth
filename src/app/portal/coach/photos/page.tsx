import { requireCoach } from "@/lib/portal/auth";
import { uploadHomeSlideAction } from "@/lib/portal/actions";
import { getHomeSlides } from "@/lib/portal/queries";
import PortalShell from "@/components/portal/PortalShell";
import PortalPanel from "@/components/portal/PortalPanel";
import HomeSlideRow from "@/components/portal/HomeSlideRow";
import ActionForm from "@/components/portal/ActionForm";
import { FileField, TextField } from "@/components/ui/FormField";
import Button from "@/components/ui/Button";

export default async function CoachPhotosPage() {
  const user = await requireCoach();
  const slides = await getHomeSlides();

  return (
    <PortalShell user={user} pathname="/portal/coach/photos">
      <div className="flex flex-col gap-6">
        <PortalPanel
          title="Upload A Photo"
          description="Any coach can add one. Photos rotate across the whole Built for Real Player Growth section on the homepage. JPG, PNG, or WEBP, up to 4 MB."
        >
          <ActionForm action={uploadHomeSlideAction} resetOnSuccess className="flex max-w-xl flex-col gap-4">
            <TextField id="title" name="title" label="Title" placeholder="Optional" maxLength={80} />
            <FileField
              id="file"
              name="file"
              label="Photo"
              required
              accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
              hint="Wide photos work best. It shows up as soon as you upload it."
            />
            <Button type="submit">Upload Photo</Button>
          </ActionForm>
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
