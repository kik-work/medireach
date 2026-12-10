import { MedicineCard } from "@/components/medicine/medicine-card";
import { MedicineFilters } from "@/components/medicine/medicine-filters";
import { AutoRefresh } from "@/components/shared/auto-refresh";
import { PageBanner } from "@/components/shared/page-banner";
import { IMAGES } from "@/lib/images";
import { syncDb } from "@/lib/data";
import { listCategories, listMedicines } from "@/lib/services/medicine.service";

export const metadata = { title: "Medicines" };

export default async function MedicinesPage({ searchParams }: PageProps<"/medicines">) {
  await syncDb();
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const q = one("q");
  const category = one("category");
  const rx = one("rx") === "rx" || one("rx") === "otc" ? (one("rx") as "rx" | "otc") : undefined;
  const rare = one("rare") === "1";

  const results = listMedicines({ q, category, rx, rareOnly: rare });

  return (
    <>
      <AutoRefresh />
      <PageBanner title="Medicine catalogue" description="Search by brand, generic name or condition." image={IMAGES.pills} />

      <MedicineFilters
        key={[q, category, rx, rare].join("|")}
        q={q}
        category={category}
        rx={rx}
        rare={rare}
        categories={listCategories()}
      />

      <p className="mb-4 text-sm text-muted-foreground">{results.length} result{results.length === 1 ? "" : "s"}</p>
      {results.length === 0 ? (
        <p className="py-12 text-center text-muted-foreground">No medicines match your search.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {results.map((m) => <MedicineCard key={m.id} medicine={m} />)}
        </div>
      )}
    </>
  );
}
