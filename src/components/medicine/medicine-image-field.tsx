"use client";

import { useId, useState } from "react";
import Image from "next/image";
import { ImagePlus, Trash2, Upload } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { medicineImage } from "@/lib/images";
import { cn } from "@/lib/utils";
import type { Medicine } from "@/lib/types";

/** What to send as `imageData`: a data URL stores a new picture, null removes the stored one, undefined keeps it. */
export type ImageChange = string | null | undefined;

const ACCEPTED = ["image/jpeg", "image/png", "image/webp"];
const MAX_SIDE = 1000;

/** Shrinks the picture in the browser, so a phone photo of several MB uploads as a small JPEG. */
async function shrink(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d")!;
  // JPEG has no transparency: without a white base, the clear parts of a PNG turn black.
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.85);
}

/** Optional picture of a medicine, with a preview, for the add and edit forms. */
export function MedicineImageField({ medicine, value, onChange }: { medicine?: Medicine; value: ImageChange; onChange: (value: ImageChange) => void }) {
  const id = useId();
  const [error, setError] = useState<string | null>(null);
  const preview = value ?? (value === undefined && medicine?.image ? medicineImage(medicine) : undefined);

  async function pick(file: File | undefined) {
    if (!file) return;
    if (!ACCEPTED.includes(file.type)) return setError("Choose a JPEG, PNG or WebP picture.");
    try {
      onChange(await shrink(file));
      setError(null);
    } catch {
      setError("The picture could not be read. Try another one.");
    }
  }

  return (
    <div className="flex items-center gap-4">
      <span className="relative flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-dashed bg-muted/40 text-muted-foreground">
        {preview ? <Image src={preview} alt="Chosen picture" fill unoptimized className="object-cover" /> : <ImagePlus className="size-6" aria-hidden />}
      </span>
      <div className="min-w-0 space-y-1.5">
        <p className="text-sm font-medium">Picture (optional)</p>
        <div className="relative flex flex-wrap gap-2">
          <input
            id={id} type="file" accept={ACCEPTED.join(",")} className="peer sr-only"
            // Cleared after each choice, so the same file can be picked again after it was removed.
            onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }}
          />
          <label htmlFor={id} className={cn(buttonVariants({ variant: "outline" }), "cursor-pointer peer-focus-visible:border-ring peer-focus-visible:ring-3 peer-focus-visible:ring-ring/50")}>
            <Upload /> {preview ? "Change picture" : "Upload picture"}
          </label>
          {preview && (
            <Button type="button" variant="ghost" onClick={() => { onChange(medicine?.image ? null : undefined); setError(null); }}>
              <Trash2 /> Remove
            </Button>
          )}
        </div>
        {error
          ? <p role="alert" className="text-xs text-destructive">{error}</p>
          : <p className="text-xs text-muted-foreground">JPEG, PNG or WebP. Without one, a sample photo is shown.</p>}
      </div>
    </div>
  );
}
