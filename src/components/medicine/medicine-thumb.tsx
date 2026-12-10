import Image from "next/image";
import { Pill } from "lucide-react";
import { medicineImage } from "@/lib/images";
import { cn } from "@/lib/utils";
import type { Medicine } from "@/lib/types";

type ThumbMedicine = Pick<Medicine, "id" | "form" | "image">;

/**
 * Small square photo of a medicine for dashboard lists and pickers. Unless a picture was uploaded, it is a
 * sample photo of the dosage form, not the branded product, so its tooltip says so. Without a medicine (nothing picked
 * yet, or a removed medicine) it shows a pill icon instead. The name always sits next to it, so the
 * image itself is decorative.
 */
export function MedicineThumb({ medicine, className, px = 48 }: { medicine?: ThumbMedicine | null; className?: string; px?: number }) {
  return (
    <span
      className={cn("relative inline-flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted text-muted-foreground ring-1 ring-foreground/10", className)}
      title={medicine && !medicine.image ? `Sample photo: ${medicine.form.toLowerCase()}` : undefined}
    >
      {medicine ? (
        <Image src={medicineImage(medicine, 160)} alt="" fill sizes={`${px}px`} unoptimized={Boolean(medicine.image)} className="object-cover" />
      ) : (
        <Pill className="size-1/2" aria-hidden />
      )}
    </span>
  );
}

/** Overlapping thumbnails for a multi-item order; extra items show as "+N". */
export function MedicineThumbStack({ medicines, max = 3, className }: { medicines: (ThumbMedicine | undefined)[]; max?: number; className?: string }) {
  const shown = medicines.slice(0, max);
  const extra = medicines.length - shown.length;
  return (
    <span className={cn("flex shrink-0 items-center -space-x-3", className)}>
      {shown.map((m, i) => <MedicineThumb key={`${m?.id ?? "none"}-${i}`} medicine={m} className="ring-2 ring-card" />)}
      {extra > 0 && (
        <span className="relative inline-flex size-9 items-center justify-center rounded-lg bg-muted text-xs font-medium tabular-nums text-muted-foreground ring-2 ring-card">+{extra}</span>
      )}
    </span>
  );
}
