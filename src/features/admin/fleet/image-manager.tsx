"use client";

import { useRef, useState } from "react";
import { ArrowDown, ArrowUp, ImagePlus, Loader2, Star, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/admin/page-header";
import { SmartImage } from "@/components/shared/smart-image";
import { uploadMedia } from "@/features/admin/media-actions";
import { cn } from "@/lib/utils";
import type { VehicleImage } from "@/types/db";
import { addVehicleImage, deleteVehicleImage, reorderImages, setPrimaryImage } from "./actions";
import { ConfirmDialog, useRunner } from "./kit";

export function ImageManager({ vehicleId, vehicleName, images, canEdit }: { vehicleId: string; vehicleName: string; images: VehicleImage[]; canEdit: boolean }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState<{ done: number; total: number } | null>(null);
  const [toDelete, setToDelete] = useState<VehicleImage | null>(null);
  const { pending, run } = useRunner();

  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    const list = Array.from(files).slice(0, 12);
    setUploading({ done: 0, total: list.length });
    let ok = 0;
    for (const file of list) {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", `vehicles/${vehicleId}`);
      const up = await uploadMedia(fd);
      if (!up.ok) {
        toast.error(`${file.name}: ${up.error}`);
      } else {
        const saved = await addVehicleImage(vehicleId, up.data.url, up.data.path, vehicleName);
        if (saved.ok) ok++;
        else toast.error(saved.error);
      }
      setUploading((u) => (u ? { ...u, done: u.done + 1 } : u));
    }
    setUploading(null);
    if (inputRef.current) inputRef.current.value = "";
    if (ok) toast.success(ok === 1 ? "Photo added." : `${ok} photos added.`);
  }

  function move(index: number, dir: -1 | 1) {
    const ids = images.map((i) => i.id);
    const j = index + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[index], ids[j]] = [ids[j], ids[index]];
    run(() => reorderImages(vehicleId, ids), { success: "Order saved." });
  }

  return (
    <Panel
      title="Photos"
      description="The cover photo is shown on the website listing. JPG, PNG, WebP or AVIF up to 8 MB."
      actions={
        canEdit && (
          <>
            <input
              ref={inputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              multiple
              className="sr-only"
              onChange={(e) => onFiles(e.target.files)}
              aria-label="Upload photos"
            />
            <Button size="sm" variant="outline" disabled={!!uploading} onClick={() => inputRef.current?.click()}>
              {uploading ? <Loader2 className="animate-spin" /> : <ImagePlus />}
              {uploading ? `Uploading ${uploading.done}/${uploading.total}` : "Upload"}
            </Button>
          </>
        )
      }
    >
      {images.length === 0 ? (
        <button
          type="button"
          disabled={!canEdit}
          onClick={() => inputRef.current?.click()}
          className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed py-10 text-sm text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground disabled:pointer-events-none"
        >
          <ImagePlus className="size-6" />
          {canEdit ? "Add photos of this vehicle" : "No photos yet"}
        </button>
      ) : (
        <ul className="grid grid-cols-2 gap-3">
          {images.map((img, i) => (
            <li key={img.id} className={cn("overflow-hidden rounded-lg border bg-background", img.is_primary && "ring-2 ring-primary")}>
              <div className="relative aspect-[4/3]">
                <SmartImage src={img.url} alt={img.alt || vehicleName} fill sizes="200px" />
                {img.is_primary && (
                  <span className="absolute top-1.5 left-1.5 rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold text-primary-foreground">Cover</span>
                )}
              </div>
              {canEdit && (
                <div className="flex items-center justify-between gap-1 p-1">
                  <div className="flex">
                    <Button variant="ghost" size="icon-xs" aria-label="Move earlier" disabled={i === 0 || pending} onClick={() => move(i, -1)}>
                      <ArrowUp />
                    </Button>
                    <Button variant="ghost" size="icon-xs" aria-label="Move later" disabled={i === images.length - 1 || pending} onClick={() => move(i, 1)}>
                      <ArrowDown />
                    </Button>
                  </div>
                  <div className="flex">
                    {!img.is_primary && (
                      <Button variant="ghost" size="icon-xs" aria-label="Set as cover" disabled={pending} onClick={() => run(() => setPrimaryImage(vehicleId, img.id))}>
                        <Star />
                      </Button>
                    )}
                    <Button variant="ghost" size="icon-xs" aria-label="Delete photo" disabled={pending} onClick={() => setToDelete(img)}>
                      <Trash2 className="text-destructive" />
                    </Button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        title="Delete this photo?"
        description="The image file is removed from storage and cannot be recovered."
        confirmLabel="Delete photo"
        pending={pending}
        onConfirm={() => toDelete && run(() => deleteVehicleImage(toDelete.id), { onSuccess: () => setToDelete(null) })}
      />
    </Panel>
  );
}
