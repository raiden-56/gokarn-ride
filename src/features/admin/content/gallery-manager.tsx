"use client";

import { useState } from "react";
import { ArrowLeft, ArrowRight, Images, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/shared/empty-state";
import type { GalleryImage } from "@/types/db";
import { ConfirmActionButton, Field, ImagePreview, SimpleSelect, SwitchRow, UploadButton, useActionRunner, type UploadedImage } from "./form-kit";
import { ActionSwitch } from "./publish-switch";
import { GALLERY_CATEGORIES } from "./schemas";
import { reorderContent } from "./sightseeing-actions";
import { addGalleryImage, deleteGalleryImage, setGalleryPublished, updateGalleryImage } from "./site-content-actions";

type Category = (typeof GALLERY_CATEGORIES)[number];
const CATEGORY_LABEL: Record<Category, string> = { gokarna: "Gokarna", fleet: "Our fleet", riders: "Riders" };
type Img = GalleryImage & { storage_path?: string | null };

export function GalleryManager({ images }: { images: Img[] }) {
  const [list, setList] = useState(images);
  const [dialog, setDialog] = useState<{ mode: "add"; upload?: UploadedImage } | { mode: "edit"; img: Img } | null>(null);
  const { run } = useActionRunner();
  const [prevImages, setPrevImages] = useState(images);
  if (images !== prevImages) {
    setPrevImages(images);
    setList(images);
  }

  function move(i: number, d: -1 | 1) {
    const j = i + d;
    if (j < 0 || j >= list.length) return;
    const next = [...list];
    [next[i], next[j]] = [next[j], next[i]];
    setList(next);
    run(() => reorderContent("gallery_images", next.map((x) => x.id)), { onError: () => setList(images) });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">Use your own photos or properly licensed images, and credit the photographer.</p>
        <div className="flex gap-2">
          <UploadButton folder="gallery" label="Upload photo" size="default" onUploaded={(upload) => setDialog({ mode: "add", upload })} />
          <Button variant="outline" onClick={() => setDialog({ mode: "add" })}>
            <Plus /> Add by URL
          </Button>
        </div>
      </div>
      {list.length === 0 ? (
        <EmptyState icon={Images} title="The gallery is empty" description="Upload photos of Gokarna, your fleet and happy riders." />
      ) : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {list.map((img, i) => (
            <li key={img.id} className="overflow-hidden rounded-xl border bg-card">
              <div className="relative">
                <ImagePreview src={img.url} alt={img.caption} className="aspect-[4/3] w-full rounded-none border-0" />
                <span className="absolute top-2 left-2 rounded-full bg-background/90 px-2 py-0.5 text-[11px] font-medium">{CATEGORY_LABEL[img.category as Category] ?? img.category}</span>
              </div>
              <div className="space-y-2 border-t p-3">
                <p className="line-clamp-1 text-sm font-medium">{img.caption || <span className="text-muted-foreground">No caption</span>}</p>
                {img.credit && <p className="line-clamp-1 text-xs text-muted-foreground">© {img.credit}</p>}
                <div className="flex items-center justify-between">
                  <ActionSwitch checked={img.is_published} action={(v) => setGalleryPublished(img.id, v)} />
                  <div className="flex">
                    <Button variant="ghost" size="icon-sm" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move earlier">
                      <ArrowLeft />
                    </Button>
                    <Button variant="ghost" size="icon-sm" onClick={() => move(i, 1)} disabled={i === list.length - 1} aria-label="Move later">
                      <ArrowRight />
                    </Button>
                    <Button variant="ghost" size="icon-sm" onClick={() => setDialog({ mode: "edit", img })} aria-label="Edit photo">
                      <Pencil />
                    </Button>
                    <ConfirmActionButton action={() => deleteGalleryImage(img.id)} title="Delete this photo?" description="It is removed from the gallery permanently (uploaded files are deleted from storage)." size="icon-sm" aria-label="Delete photo">
                      <Trash2 />
                    </ConfirmActionButton>
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      {dialog && <GalleryDialog state={dialog} onClose={() => setDialog(null)} />}
    </div>
  );
}

function GalleryDialog({ state, onClose }: { state: { mode: "add"; upload?: UploadedImage } | { mode: "edit"; img: Img }; onClose: () => void }) {
  const img = state.mode === "edit" ? state.img : null;
  const upload = state.mode === "add" ? state.upload : undefined;
  const [f, setF] = useState({
    url: img?.url ?? upload?.url ?? "",
    caption: img?.caption ?? "",
    category: (img?.category as Category) ?? "gokarna",
    credit: img?.credit ?? "",
    is_published: img?.is_published ?? true,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { pending, run } = useActionRunner();

  function save() {
    const meta = { caption: f.caption, category: f.category, credit: f.credit, is_published: f.is_published };
    const opts = { onSuccess: onClose, onError: (r: { fieldErrors?: Record<string, string> }) => setErrors(r.fieldErrors ?? {}) };
    if (img) run(() => updateGalleryImage(img.id, meta), opts);
    else
      run(
        () =>
          addGalleryImage({
            ...meta,
            url: f.url,
            storage_path: upload?.path ?? null,
            width: upload?.width ?? null,
            height: upload?.height ?? null,
          }),
        opts,
      );
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{img ? "Edit photo" : "Add photo"}</DialogTitle>
          <DialogDescription>Captions help customers and search engines; credits are required for licensed images.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {f.url && <ImagePreview src={f.url} className="aspect-[16/9] w-full" />}
          {!img && !upload && (
            <Field label="Image URL" required error={errors.url}>
              <Input value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} placeholder="https://… or /images/…" />
            </Field>
          )}
          <Field label="Caption">
            <Input value={f.caption} onChange={(e) => setF({ ...f, caption: e.target.value })} placeholder="Sunset at Kudle Beach" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Category">
              <SimpleSelect<Category> value={f.category} onChange={(v) => setF({ ...f, category: v })} options={GALLERY_CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABEL[c] }))} />
            </Field>
            <Field label="Credit">
              <Input value={f.credit} onChange={(e) => setF({ ...f, credit: e.target.value })} placeholder="Photographer, licence" />
            </Field>
          </div>
          <SwitchRow label="Published" checked={f.is_published} onChange={(v) => setF({ ...f, is_published: v })} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={save} disabled={pending || !f.url}>
            {pending && <Loader2 className="animate-spin" />} Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
