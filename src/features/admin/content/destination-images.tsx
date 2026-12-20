"use client";

import { useState } from "react";
import { ArrowLeft, ArrowRight, Images, Link2, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/shared/empty-state";
import type { DestinationImage } from "@/types/db";
import { ConfirmActionButton, ImagePreview, UploadButton, useActionRunner } from "./form-kit";
import { addDestinationImage, deleteDestinationImage, moveDestinationImage, updateDestinationImage } from "./sightseeing-actions";

type Img = DestinationImage & { storage_path?: string | null };

export function DestinationImages({ destinationId, images }: { destinationId: string; images: Img[] }) {
  const [list, setList] = useState(images);
  const [url, setUrl] = useState("");
  const { pending, run } = useActionRunner();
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
    run(() => moveDestinationImage(destinationId, next.map((x) => x.id)), { onError: () => setList(images) });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <UploadButton
          folder={`destinations/${destinationId}`}
          label="Upload photo"
          onUploaded={(img) => run(() => addDestinationImage(destinationId, { url: img.url, storage_path: img.path }))}
        />
        <span className="hidden text-xs text-muted-foreground sm:inline">or</span>
        <div className="flex flex-1 gap-2">
          <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Paste an image URL" />
          <Button
            variant="outline"
            size="default"
            disabled={pending || !url.trim()}
            onClick={() => run(() => addDestinationImage(destinationId, { url: url.trim(), storage_path: null }), { onSuccess: () => setUrl("") })}
          >
            <Link2 /> Add
          </Button>
        </div>
      </div>
      {list.length === 0 ? (
        <EmptyState icon={Images} title="No extra photos" description="Add a few more photos for the destination page gallery." className="py-8" />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((img, i) => (
            <ImageCard key={img.id} img={img} destinationId={destinationId} first={i === 0} last={i === list.length - 1} onMove={(d) => move(i, d)} />
          ))}
        </ul>
      )}
    </div>
  );
}

function ImageCard({ img, destinationId, first, last, onMove }: { img: Img; destinationId: string; first: boolean; last: boolean; onMove: (d: -1 | 1) => void }) {
  const [alt, setAlt] = useState(img.alt);
  const [credit, setCredit] = useState(img.credit);
  const { pending, run } = useActionRunner();
  const dirty = alt !== img.alt || credit !== img.credit;
  return (
    <li className="overflow-hidden rounded-xl border bg-card">
      <ImagePreview src={img.url} alt={img.alt} className="aspect-[4/3] w-full rounded-none border-0 border-b" />
      <div className="space-y-2 p-3">
        <Input value={alt} onChange={(e) => setAlt(e.target.value)} placeholder="Describe the photo (alt text)" />
        <Input value={credit} onChange={(e) => setCredit(e.target.value)} placeholder="Photo credit" />
        <div className="flex items-center justify-between">
          <div className="flex">
            <Button variant="ghost" size="icon-sm" disabled={first} onClick={() => onMove(-1)} aria-label="Move earlier">
              <ArrowLeft />
            </Button>
            <Button variant="ghost" size="icon-sm" disabled={last} onClick={() => onMove(1)} aria-label="Move later">
              <ArrowRight />
            </Button>
          </div>
          <div className="flex gap-1">
            <Button size="sm" variant="outline" disabled={!dirty || pending} onClick={() => run(() => updateDestinationImage(img.id, { alt, credit }, destinationId))}>
              <Save /> Save
            </Button>
            <ConfirmActionButton action={() => deleteDestinationImage(img.id, destinationId)} title="Remove this photo?" description="The photo is removed from the destination (uploaded files are deleted from storage)." size="icon-sm" aria-label="Remove photo">
              <Trash2 />
            </ConfirmActionButton>
          </div>
        </div>
      </div>
    </li>
  );
}
