import { requireCoach } from "@/lib/portal/auth";
import { uploadPosterAction } from "@/lib/portal/actions";
import { getPosters } from "@/lib/portal/queries";
import PortalShell from "@/components/portal/PortalShell";
import PortalPanel from "@/components/portal/PortalPanel";
import PosterRow from "@/components/portal/PosterRow";
import ActionForm from "@/components/portal/ActionForm";
import { FileField, TextField } from "@/components/ui/FormField";
import Button from "@/components/ui/Button";

export default async function CoachPostersPage() {
  const user = await requireCoach();
  const posters = await getPosters();

  return (
    <PortalShell user={user} pathname="/portal/coach/posters">
      <div className="flex flex-col gap-6">
        <PortalPanel
          title="Upload A Poster"
          description="Any coach can add one. It shows on the homepage between the stats and the travel team program. PDF, JPG, PNG, WEBP, and other images, up to 4 MB."
        >
          <ActionForm action={uploadPosterAction} resetOnSuccess className="flex max-w-xl flex-col gap-4">
            <TextField id="title" name="title" label="Title" placeholder="Optional" maxLength={80} />
            <FileField
              id="file"
              name="file"
              label="File"
              required
              accept="image/*,.pdf,.jpg,.jpeg,.png,.gif,.webp,.heic,.heif,.avif,.bmp,.tif,.tiff,application/pdf"
              hint="PDF or image. It shows up as soon as you upload it."
            />
            <Button type="submit">Upload Poster</Button>
          </ActionForm>
        </PortalPanel>

        <PortalPanel
          title="On The Homepage"
          description="Every coach can take a poster down. Deleting it removes it from the site."
        >
          <p className="mb-4 text-xs uppercase tracking-wide text-ink/40">
            {posters.length} {posters.length === 1 ? "poster" : "posters"}
          </p>
          <ul className="flex flex-col gap-3">
            {posters.length === 0 ? (
              <li className="text-sm text-ink/50">No posters yet.</li>
            ) : (
              posters.map((poster) => <PosterRow key={poster.id} poster={poster} />)
            )}
          </ul>
        </PortalPanel>
      </div>
    </PortalShell>
  );
}
