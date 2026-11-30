import { MAX_PHOTOS, MAX_PHOTO_BYTES, PHOTO_HINT, PHOTO_TYPES, type PhotoKind } from "@/modules/storage/customer-file-policy";

export function PhotoField({ label }: { label: string }) {
  return <label className="grid gap-2 text-sm font-medium">{label}
    <input type="file" name="photos" multiple accept={PHOTO_TYPES.join(",")} className="w-full min-w-0 text-sm" onChange={event => {
      const files = Array.from(event.currentTarget.files ?? []);
      event.currentTarget.setCustomValidity(files.length > MAX_PHOTOS || files.reduce((n, file) => n + file.size, 0) > MAX_PHOTO_BYTES ? "Choose up to 3 images, 4 MB combined." : "");
      event.currentTarget.reportValidity();
    }}/>
    <span className="text-xs font-normal leading-5 text-muted">{PHOTO_HINT}</span>
  </label>;
}

export function PhotoLinks({ kind, files }: { kind: PhotoKind; files: { id: string }[] }) {
  if (!files.length) return <p className="mt-2 text-xs text-muted">No photos attached.</p>;
  return <ul className="mt-2 flex flex-wrap gap-3 text-sm">{files.map((file, i) => <li key={file.id}>
    <a className="gallery-link" href={`/api/customer-files/${kind}/${file.id}`} target="_blank" rel="noreferrer">View {kind === "commission" ? "reference" : "return"} photo {i + 1}</a>
  </li>)}</ul>;
}
