import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, BadgeCheck, Clock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AvailabilityList } from "@/components/medicine/availability-list";
import { CautionPanel } from "@/components/caution/caution-panel";
import { RxBadge } from "@/components/shared/status-badge";
import { NearMeButton } from "@/components/medicine/near-me-button";
import { AutoRefresh } from "@/components/shared/auto-refresh";
import { Photo } from "@/components/shared/photo";
import { CITIES, DEFAULT_CITY, NEARBY_KM, formatBDT } from "@/lib/constants";
import { medicineImage } from "@/lib/images";
import { parsePoint } from "@/lib/geo";
import { getMedicineBySlug, sameIngredientBrands } from "@/lib/services/medicine.service";
import { getUser } from "@/lib/services/user.service";
import { getAvailability } from "@/lib/services/pharmacy.service";
import { listForPatient } from "@/lib/services/prescription.service";
import { buildCautionReport } from "@/lib/services/caution.service";
import { getSession } from "@/lib/auth";
import { syncDb } from "@/lib/data";
import { rxAccess, uploadRxHref } from "@/lib/rules";
import { cn } from "@/lib/utils";
import type { City } from "@/lib/types";

export async function generateMetadata({ params }: PageProps<"/medicines/[slug]">) {
  await syncDb();
  const m = getMedicineBySlug((await params).slug);
  return { title: m ? `${m.brand} ${m.strength}` : "Medicine" };
}

export default async function MedicineDetailPage({ params, searchParams }: PageProps<"/medicines/[slug]">) {
  await syncDb();
  const medicine = getMedicineBySlug((await params).slug);
  if (!medicine) notFound();

  const sp = await searchParams;
  const cityParam = typeof sp.city === "string" ? (sp.city as City) : DEFAULT_CITY;
  const city = CITIES.includes(cityParam) ? cityParam : DEFAULT_CITY;

  const origin = parsePoint(sp.lat, sp.lng);
  const { mode, nearby, national } = getAvailability(medicine.id, city, origin);
  const byLocation = mode === "location";
  // A signed-in patient also gets cautions against the medicines on their profile.
  const viewer = await getSession();
  const report = buildCautionReport([medicine.id], { patientId: viewer?.role === "patient" ? viewer.id : undefined });
  const access = medicine.rx && viewer?.role === "patient" ? rxAccess(listForPatient(viewer.id), viewer.id, medicine.id) : undefined;
  const siblings = sameIngredientBrands(medicine);
  const reviewer = medicine.review?.reviewedBy ? getUser(medicine.review.reviewedBy) : undefined;

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_400px]">
      <AutoRefresh />
      <div className="space-y-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
          <figure className="shrink-0 sm:w-56">
            <div className="relative aspect-[4/3] overflow-hidden rounded-xl border bg-muted">
              <Photo
                src={medicineImage(medicine)}
                alt={medicine.image ? `${medicine.brand} ${medicine.strength}` : `Sample photo: ${medicine.form.toLowerCase()}`}
                sizes="(min-width: 640px) 224px, 100vw" priority
                unoptimized={Boolean(medicine.image)} className={medicine.image && "object-contain"}
              />
            </div>
            {!medicine.image && <figcaption className="mt-1.5 text-xs text-muted-foreground">Sample photo. The actual product may look different.</figcaption>}
          </figure>
          <div className="min-w-0 flex-1">
            <div className="mb-2 flex flex-wrap gap-2">
              <RxBadge rx={medicine.rx} />
              {medicine.rare && <Badge className="bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-300" variant="secondary">Rare</Badge>}
              <Badge variant="outline">{medicine.category}</Badge>
            </div>
            <h1 className="text-3xl font-bold">{medicine.brand} <span className="font-normal text-muted-foreground">{medicine.strength}</span></h1>
            <p className="text-muted-foreground">{medicine.generic} · {medicine.form} · {medicine.manufacturer} · reference {formatBDT(medicine.price)}</p>
            <p className="mt-3">{medicine.description}</p>
            {reviewer && (
              <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
                <BadgeCheck className="size-3.5 text-primary" /> Information reviewed by {reviewer.name}{reviewer.registrationNo ? ` (${reviewer.registrationNo})` : ""} on {medicine.review?.reviewedAt}
              </p>
            )}
          </div>
        </div>

        {medicine.rx && access === "covered" && (
          <p className="flex gap-2 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
            <BadgeCheck className="mt-0.5 size-4 shrink-0" /> Prescription-only. It is on your prescription, so you can order it.
          </p>
        )}
        {medicine.rx && access === "pending" && (
          <p className="flex gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
            <Clock className="mt-0.5 size-4 shrink-0" /> Prescription-only. You uploaded a prescription for it. You can order once an admin has checked it.
          </p>
        )}
        {medicine.rx && access !== "covered" && access !== "pending" && (
          <p className="flex gap-2 rounded-lg border border-rose-300 bg-rose-50 p-3 text-sm text-rose-900 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <span>
              Prescription-only. To order it, this medicine must be on a valid prescription on your account.
              {access === "none" && <> <Link href={uploadRxHref([medicine.id])} className="font-semibold underline underline-offset-2">Upload a prescription</Link></>}
            </span>
          </p>
        )}

        <Card>
          <CardHeader>
            <CardTitle>Where to buy</CardTitle>
            <div className="space-y-2 pt-1">
              <NearMeButton active={byLocation} />
              <div className="flex flex-wrap gap-1.5">
                {CITIES.map((c) => (
                  <Link key={c} href={`/medicines/${medicine.slug}?city=${c}`}
                    className={cn("rounded-full border px-3 py-1 text-xs", !byLocation && c === city ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted")}>
                    {c}
                  </Link>
                ))}
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-5">
            <div>
              <h3 className="mb-2 text-sm font-semibold">{byLocation ? `Within ${NEARBY_KM} km of you` : `In ${city}`}</h3>
              <AvailabilityList medicine={medicine} rows={nearby}
                emptyText={`${byLocation ? `No pharmacy within ${NEARBY_KM} km stocks it.` : `Not stocked in ${city}.`}${national.length ? " See further pharmacies below." : ""}`} />
            </div>
            <div>
              <h3 className="mb-2 text-sm font-semibold">{byLocation ? "Further away, nearest first" : "Elsewhere in Bangladesh"}</h3>
              <AvailabilityList medicine={medicine} rows={national} emptyText="No other pharmacy stocks this medicine." />
            </div>
          </CardContent>
        </Card>

        {siblings.length > 0 && (
          <Card>
            <CardHeader><CardTitle>Same ingredient, other brands</CardTitle></CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              {siblings.map((s) => (
                <Link key={s.id} href={`/medicines/${s.slug}`} className="rounded-full border px-3 py-1 text-sm hover:bg-muted">
                  {s.brand} {s.strength}
                </Link>
              ))}
              <p className="w-full text-xs text-muted-foreground">Do not take two brands of the same ingredient together.</p>
            </CardContent>
          </Card>
        )}
      </div>

      <div className="space-y-6">
        <CautionPanel report={report} hideRx />
        <Card>
          <CardHeader><CardTitle>Possible side effects</CardTitle></CardHeader>
          <CardContent>
            <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
              {medicine.sideEffects.map((s) => <li key={s}>{s}</li>)}
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
