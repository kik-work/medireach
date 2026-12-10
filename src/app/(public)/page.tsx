import Form from "next/form";
import Link from "next/link";
import {
  AlertOctagon, Check, ChevronDown, ClipboardCheck, Copy, FileText, MapPin, Search, ShieldCheck, ShoppingCart, Sparkles,
  Stethoscope, Truck,
} from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { BlisterPack } from "@/components/home/blister-pack";
import { MedicineCard } from "@/components/medicine/medicine-card";
import { Photo } from "@/components/shared/photo";
import { SectionHeading } from "@/components/shared/section-heading";
import { AI_DISCLAIMER, CITIES, formatBDT } from "@/lib/constants";
import { IMAGES } from "@/lib/images";
import { buildCautionReport } from "@/lib/services/caution.service";
import { getMedicineById, listCategories, listMedicines } from "@/lib/services/medicine.service";
import { listPharmacies } from "@/lib/services/pharmacy.service";
import { syncDb } from "@/lib/data";
import { cn } from "@/lib/utils";

/** Full-width colour band behind a section. The content keeps the page container's edges. */
const BAND =
  "relative isolate before:absolute before:inset-y-0 before:left-1/2 before:-z-10 before:w-screen before:-translate-x-1/2";

const CTA = "h-11 px-5 text-base";

const steps = [
  { icon: Search, title: "Search", text: "Type a brand, generic name or condition. Results update with price and stock." },
  { icon: MapPin, title: "Locate", text: "See which pharmacies hold it: your city first, then the rest of the country." },
  { icon: ClipboardCheck, title: "Verify", text: "Rx-only medicines are checked against your doctor's prescription." },
  { icon: Truck, title: "Receive", text: "Order from the pharmacy and follow the status until it reaches you." },
];

const layers = [
  { icon: MapPin, title: "Marketplace", text: "Pharmacies list stock and price. Rare medicines become discoverable across the country.", points: ["Live stock by pharmacy", "Nearby first, then national"] },
  { icon: FileText, title: "Prescription bridge", text: "Doctors issue digital prescriptions that unlock the medicines they prescribed.", points: ["Rx-only gating at checkout", "Validity dates on every prescription"] },
  { icon: Sparkles, title: "AI caution layer", text: "Cautions, interactions and duplicate-ingredient alerts from a curated database.", points: ["Retrieval, not free generation", "The AI informs; the doctor decides"] },
  { icon: ShieldCheck, title: "Roles & trust", text: "Patient, doctor, pharmacist and admin, each with their own dashboard.", points: ["Admin-verified doctors and pharmacies", "Suspend bad actors instantly"] },
];

const safety = [
  { icon: ClipboardCheck, title: "Prescription gate", text: "Rx-only medicines cannot be ordered without a valid prescription on file." },
  { icon: ShieldCheck, title: "Verified supply", text: "Only admin-verified pharmacies appear in search. Bad actors can be suspended instantly." },
  { icon: FileText, title: "Curated knowledge", text: "Cautions come from a maintained medicine database, never from free-form AI generation." },
  { icon: Stethoscope, title: "Doctor decides", text: "The AI never recommends a drug or a dose. It annotates what your doctor already chose." },
];

/** Each problem today, next to what MediReach does about it. */
const comparison = [
  ["Patients walk from shop to shop looking for a medicine.", "Search once, see stock across the whole country."],
  ["Rare drugs are invisible: no system shows which pharmacy has what.", "Rare medicines become discoverable, with price and location."],
  ["Brand names hide the active ingredient, so duplicates slip through.", "Ingredient-level alerts catch duplicates such as Napa + ACE."],
  ["Paper prescriptions get lost, forged or reused.", "Digital prescriptions are tied to the patient and the purchase."],
];

const audiences = [
  { label: "Patients", text: "Find medicine, understand it, and get it delivered.", points: ["Search nationwide stock", "See cautions before you pay", "Keep every prescription in one place"], href: "/login?role=patient", cta: "Continue as patient" },
  { label: "Pharmacies", text: "List stock and reach patients beyond your street.", points: ["Publish stock and price", "Fulfil verified prescriptions", "Track every order"], href: "/pharmacies", cta: "Browse pharmacies" },
];

const roadmap = [
  {
    title: "Partly in the prototype",
    items: [
      ["Fake or expired stock", "Batch numbers, expiry dates and admin audits. Admin verification of pharmacies exists today."],
      ["Prescription fraud", "QR codes, mark-as-used after purchase, pharmacist review. Validity dates and Rx gating exist today."],
      ["Simulated payment and delivery", "Sandbox integrations with bKash and SSLCommerz. A simulated cash, bKash and card checkout with refunds exists today."],
      ["Stale inventory", "Last-updated timestamps, low-stock flags, pharmacy software sync. Pharmacists edit stock today."],
    ],
  },
  {
    title: "Planned next",
    items: [
      ["Regulatory uncertainty", "Study the DGDA online pharmacy SOP and design around it."],
      ["Small medicine database", "Source from official DGDA drug lists, reviewed by pharmacists."],
      ["Cold-chain and delivery", "Flag cold-chain medicines and limit delivery by type or region."],
      ["Health data privacy", "Encryption, access logs and a clear data-protection policy."],
      ["Limited reach", "Mobile app, Bangla language and a simple UI for elderly users."],
      ["AI mistakes", "Doctor and pharmacist review of data, plus a “report an error” option."],
    ],
  },
];

const faqs = [
  ["Can I buy any medicine without a prescription?", "Only over-the-counter medicines. Rx-only medicines are blocked at checkout until a valid prescription from a verified doctor is on your account."],
  ["Does the AI tell me what to take?", "No. It never starts a treatment decision. It only annotates medicines a licensed doctor already chose, using facts from a curated database."],
  ["Is MediReach a real pharmacy?", "No. It is a prototype that shows how buying medicine online in Bangladesh could work. Verification, payment and delivery are simulated. See the roadmap above for what comes next."],
  ["What if the AI is wrong?", "It can be. Its answers are only as good as the curated database behind it, which is why pharmacist and doctor review of entries and a “report an error” option are on the roadmap. Always follow your doctor."],
  ["How do I find a rare medicine?", "Search for it. Every pharmacy in the country that holds stock is listed, with your city shown first."],
  ["Who verifies doctors and pharmacies?", "The admin team reviews every registration before it can issue prescriptions or list stock."],
];

const SEVERITY_STYLE: Record<string, string> = {
  major: "border-red-300 bg-red-50 text-red-900 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200",
  moderate: "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200",
  minor: "border-sky-300 bg-sky-50 text-sky-900 dark:border-sky-900 dark:bg-sky-950/40 dark:text-sky-200",
};

function CheckList({ items, className }: { items: string[]; className?: string }) {
  return (
    <ul className={cn("space-y-2 text-sm font-medium", className)}>
      {items.map((t) => <li key={t} className="flex gap-2.5"><Check className="mt-0.5 size-4 shrink-0 text-primary" />{t}</li>)}
    </ul>
  );
}

export const dynamic = "force-dynamic";

export default async function HomePage() {
  await syncDb();
  const rare = listMedicines({ rareOnly: true });
  const all = listMedicines();
  const categories = listCategories();
  const verified = listPharmacies().filter((p) => p.status === "verified");

  const exampleIds = ["m01", "m02", "m12", "m10"];
  const example = buildCautionReport(exampleIds);
  const exampleMeds = exampleIds.flatMap((id) => getMedicineById(id) ?? []);

  return (
    <div className="space-y-24 lg:space-y-36">
      {/* Hero */}
      <section className={cn(BAND, "-mt-10 grid items-center gap-12 py-14 text-white before:bg-brand-deep lg:-mt-14 lg:grid-cols-[1fr_1.12fr] lg:gap-14 lg:py-24 xl:gap-20")}>
        <div className="min-w-0">
          <h1 className="text-[2.4rem] leading-[1.06] font-extrabold tracking-[-0.035em] text-balance sm:text-5xl lg:text-[2.75rem] xl:text-[3.5rem]">
            Find rare medicine across Bangladesh.
          </h1>
          <p className="mt-5 text-lg text-white/80">Search pharmacy stock in {CITIES.length} cities.</p>

          <Form action="/medicines" className="mt-8 flex max-w-xl items-center rounded-2xl bg-white p-1.5 ring-teal-300 focus-within:ring-4">
            <label htmlFor="hero-search" className="sr-only">Search medicines by brand, generic name or condition</label>
            <Search className="ml-3 size-5 shrink-0 text-neutral-500" aria-hidden />
            <input
              id="hero-search" type="search" name="q" placeholder="Medicine or condition" autoComplete="off"
              className="h-11 min-w-0 flex-1 bg-transparent px-3 text-base text-neutral-900 outline-none placeholder:text-neutral-500"
            />
            <button type="submit" className={cn(buttonVariants({ size: "lg" }), CTA, "rounded-xl")}>Search</button>
          </Form>
        </div>

        {rare.length > 0 && (
          <div className="min-w-0">
            <BlisterPack medicines={rare.slice(0, 4)} />
          </div>
        )}
      </section>

      {/* Vision */}
      <section className="grid gap-10 lg:grid-cols-[1fr_1.6fr] lg:gap-16">
        <SectionHeading
          className="lg:block"
          title="Medicine access that doesn't depend on which street you live on"
          description="Today you must visit a physical pharmacy, and no system shows who has what. MediReach imagines one connected network instead."
        />
        <table className="w-full border-separate border-spacing-0 text-left text-sm sm:text-base">
          <thead>
            <tr>
              <th scope="col" className="w-[46%] py-5 pr-4 font-semibold text-muted-foreground sm:pr-8">Today</th>
              <th scope="col" className="rounded-t-3xl bg-brand-tint px-4 py-5 font-bold text-primary sm:px-8">With MediReach</th>
            </tr>
          </thead>
          <tbody className="align-top [&>tr:last-child>td:last-child]:rounded-b-3xl [&>tr:last-child>td]:pb-7">
            {comparison.map(([before, after]) => (
              <tr key={before}>
                <td className="border-t py-5 pr-4 text-muted-foreground sm:pr-8">{before}</td>
                <td className="border-t border-primary/15 bg-brand-tint px-4 py-5 font-semibold sm:px-8">{after}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* How it works */}
      <section>
        <SectionHeading title="From search to doorstep in four steps" description="Safety checks are built into every step." />
        <ol className="mt-14 grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-4 lg:gap-x-0">
          {steps.map(({ icon: Icon, title, text }, i) => (
            <li key={title} className="relative border-t-2 border-primary/25 pt-8 lg:pr-8">
              {/* A capsule strung on the line marks each step. */}
              <span className="absolute -top-3.5 left-0 flex h-7 w-14 overflow-hidden rounded-full border-2 border-primary bg-background" aria-hidden>
                <span className="flex flex-1 items-center justify-center bg-primary text-sm font-bold text-primary-foreground">{i + 1}</span>
                <span className="flex flex-1 items-center justify-center text-primary"><Icon className="size-4" /></span>
              </span>
              <h3 className="text-xl font-bold">{title}</h3>
              <p className="mt-2 max-w-[34ch] text-pretty text-muted-foreground">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Rare medicines and categories */}
      <section>
        <SectionHeading
          title="Hard to find, now discoverable"
          description="Stocked by only a handful of pharmacies. Each card shows where it is available and the lowest price."
          action={<Link href="/medicines?rare=1" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-10 px-4")}>See all rare medicines</Link>}
        />
        <div className="mt-10 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {rare.map((m) => <MedicineCard key={m.id} medicine={m} />)}
        </div>

        <h3 className="mt-14 text-xl font-bold">Browse all {all.length} medicines by category</h3>
        <ul className="mt-5 flex flex-wrap gap-2.5">
          {categories.map((c) => (
            <li key={c}>
              <Link href={`/medicines?category=${encodeURIComponent(c)}`}
                className="flex h-11 items-center gap-2 rounded-full border px-5 font-medium transition-colors hover:border-primary hover:bg-brand-tint">
                {c}
                <span className="text-sm text-muted-foreground">{all.filter((m) => m.category === c).length}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* AI caution spotlight */}
      <section className={cn(BAND, "grid items-center gap-12 py-16 before:bg-brand-tint lg:grid-cols-[1fr_1.1fr] lg:gap-20 lg:py-24")}>
        <div className="space-y-6">
          <SectionHeading
            title="Brand names confuse. Ingredients don't."
            description="Many brands share one active ingredient. MediReach spots duplicates and interactions before you pay, using facts retrieved from a curated medicine database and never invented by a model."
          />
          <CheckList items={["Duplicate-ingredient alerts across brands", "Interaction warnings ranked by severity", "Rx-only items flagged before checkout"]} />
          <p className="text-sm text-muted-foreground">{AI_DISCLAIMER}</p>
        </div>

        <div className="overflow-hidden rounded-3xl border bg-card">
          <p className="flex items-center gap-2 px-5 pt-5 pb-2 font-bold sm:px-6"><ShoppingCart className="size-4 text-primary" /> Example cart</p>
          <ul className="divide-y px-5 text-sm sm:px-6 sm:text-base">
            {exampleMeds.map((m) => (
              <li key={m.id} className="flex items-baseline justify-between gap-4 py-3">
                <span className="min-w-0 font-semibold">{m.brand} <span className="text-sm font-normal text-muted-foreground">{m.strength}, {m.generic}</span></span>
                <span className="font-semibold">{formatBDT(m.price)}</span>
              </li>
            ))}
          </ul>
          <div className="space-y-2.5 border-t p-5 text-sm sm:p-6">
            <p className="flex items-center gap-2 font-bold text-primary"><Sparkles className="size-4" /> AI caution</p>
            {example.duplicates.map((d) => (
              <div key={d.ingredient} className={cn("flex gap-3 rounded-xl border p-3.5", SEVERITY_STYLE.major)}>
                <Copy className="mt-0.5 size-4 shrink-0" />
                <p><b>Duplicate:</b> {d.brands.join(" + ")} both contain <b className="capitalize">{d.ingredient}</b>.</p>
              </div>
            ))}
            {example.interactions.slice(0, 2).map((i) => (
              <div key={i.pair.join()} className={cn("flex gap-3 rounded-xl border p-3.5", SEVERITY_STYLE[i.severity])}>
                <AlertOctagon className="mt-0.5 size-4 shrink-0" />
                <p><b className="capitalize">{i.severity}:</b> {i.brands.join(" + ")}. {i.message}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Coverage */}
      <section className="grid gap-10 lg:grid-cols-[1fr_1.25fr] lg:gap-16">
        <div className="relative aspect-[4/3] overflow-hidden rounded-3xl bg-muted lg:aspect-auto">
          <Photo src={IMAGES.pharmacy} alt="Inside a modern pharmacy" sizes="(min-width: 1024px) 45vw, 100vw" />
        </div>
        <div>
          <SectionHeading title="Pharmacies across the country" description="Verified pharmacies in every division we serve." />
          <ul className="mt-7 divide-y border-y">
            {CITIES.map((c) => {
              const inCity = verified.filter((p) => p.city === c);
              return (
                <li key={c} className="grid gap-x-6 gap-y-1 py-4 sm:grid-cols-[9rem_1fr]">
                  <p className="text-lg font-bold">{c}</p>
                  <p className="text-pretty text-muted-foreground sm:pt-0.5">
                    {inCity.length ? inCity.map((p) => p.name).join(", ") : "No verified pharmacy yet"}
                  </p>
                </li>
              );
            })}
          </ul>
          <Link href="/pharmacies" className={cn(buttonVariants({ size: "lg", variant: "outline" }), CTA, "mt-7")}>Browse pharmacies</Link>
        </div>
      </section>

      {/* Four layers */}
      <section>
        <SectionHeading title="Four layers, one platform" description="Each layer does one job well, and together they keep a licensed human in charge." />
        <div className="mt-10 grid gap-px overflow-hidden rounded-3xl border bg-border md:grid-cols-2">
          {layers.map(({ icon: Icon, title, text, points }) => (
            <article key={title} className="grid gap-x-8 gap-y-4 bg-background p-7 lg:p-10 xl:grid-cols-[1.15fr_1fr]">
              <div>
                <h3 className="flex items-center gap-2.5 text-xl font-bold"><Icon className="size-5 text-primary" />{title}</h3>
                <p className="mt-2.5 text-pretty text-muted-foreground">{text}</p>
              </div>
              <CheckList items={points} className="xl:pt-1" />
            </article>
          ))}
        </div>
      </section>

      {/* Safety */}
      <section id="safety" className={cn(BAND, "grid scroll-mt-16 gap-12 py-16 text-white before:bg-brand-deep lg:grid-cols-[1fr_1.4fr] lg:gap-20 lg:py-24")}>
        <div className="space-y-4">
          <h2 className="text-3xl leading-[1.12] font-bold tracking-[-0.025em] text-balance md:text-[2.5rem]">Safety is a design rule, not a feature.</h2>
          <p className="max-w-[46ch] text-lg leading-relaxed text-pretty text-white/80">Every part of MediReach is built so that a licensed human stays in charge of treatment decisions.</p>
        </div>
        <ul className="grid gap-x-12 gap-y-10 sm:grid-cols-2">
          {safety.map(({ icon: Icon, title, text }) => (
            <li key={title}>
              <Icon className="size-7 text-teal-300" strokeWidth={1.75} aria-hidden />
              <h3 className="mt-4 text-lg font-bold">{title}</h3>
              <p className="mt-1.5 max-w-[38ch] text-pretty text-white/80">{text}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* Audiences */}
      <section>
        <SectionHeading title="Built for everyone in the chain" description="Three roles, one platform. Every step stays under a licensed human's control." />
        <div className="mt-10 grid gap-5 lg:grid-cols-[1fr_1.5fr]">
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-1">
            {audiences.map(({ label, text, points, href, cta }) => (
              <article key={label} className="flex flex-col items-start rounded-3xl border p-7">
                <h3 className="text-2xl font-bold">{label}</h3>
                <p className="mt-1.5 text-muted-foreground">{text}</p>
                <CheckList items={points} className="my-5 flex-1" />
                <Link href={href} className={cn(buttonVariants({ size: "lg", variant: "outline" }), "h-10 px-4")}>{cta}</Link>
              </article>
            ))}
          </div>
          <article className="flex flex-col overflow-hidden rounded-3xl border">
            <div className="relative aspect-[16/9] bg-muted lg:aspect-auto lg:min-h-64 lg:flex-1">
              <Photo src={IMAGES.doctor} alt="Doctor using a phone" sizes="(min-width: 1024px) 60vw, 100vw" />
            </div>
            <div className="p-7 lg:p-9">
              <h3 className="text-2xl font-bold">Doctors</h3>
              <p className="mt-1.5 max-w-[62ch] text-pretty text-muted-foreground">
                Prescribe digitally and never lose a prescription again. Each one is linked to the patient&apos;s account, so prescribed medicines become purchasable and Rx-only drugs stay protected.
              </p>
              <CheckList items={["Searchable medicine database", "Validity dates on every prescription", "Full history of what you issued"]} className="my-5" />
              <Link href="/login?role=doctor" className={cn(buttonVariants({ size: "lg" }), CTA)}>Doctor access</Link>
            </div>
          </article>
        </div>
      </section>

      {/* Roadmap */}
      <section id="roadmap" className="scroll-mt-24">
        <SectionHeading
          title="Honest about the gaps"
          description="MediReach is a prototype. Verification, payment and delivery are simulated. Here is what a real launch must solve, and how we plan to solve it."
        />
        <div className="mt-10 grid gap-12 lg:grid-cols-2 lg:gap-16">
          {roadmap.map(({ title, items }) => (
            <div key={title}>
              <h3 className="text-xl font-bold text-primary">{title}</h3>
              <dl className="mt-4 divide-y border-t">
                {items.map(([risk, plan]) => (
                  <div key={risk} className="py-4">
                    <dt className="font-semibold">{risk}</dt>
                    <dd className="mt-1 max-w-[62ch] text-pretty text-muted-foreground">{plan}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="grid scroll-mt-24 gap-8 lg:grid-cols-[1fr_1.6fr] lg:gap-16">
        <SectionHeading title="Frequently asked questions" className="lg:block" />
        <div className="divide-y border-y">
          {faqs.map(([q, a]) => (
            <details key={q} className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-lg font-semibold hover:text-primary [&::-webkit-details-marker]:hidden">
                {q}
                <ChevronDown className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
              </summary>
              <p className="max-w-[65ch] pb-6 text-pretty text-muted-foreground">{a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="grid overflow-hidden rounded-3xl bg-brand-deep text-white md:grid-cols-[1.15fr_1fr]">
        <div className="px-7 py-12 md:px-12 lg:px-16 lg:py-20">
          <h2 className="text-3xl leading-[1.12] font-bold tracking-[-0.025em] text-balance md:text-[2.5rem]">Need a medicine you can&apos;t find nearby?</h2>
          <p className="mt-4 max-w-[44ch] text-lg text-white/80">Search the nationwide inventory now. It takes a few seconds.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/medicines" className={cn(buttonVariants({ size: "lg" }), CTA, "bg-white text-brand-deep hover:bg-white/90")}><Search /> Start searching</Link>
            <Link href="/pharmacies" className={cn(buttonVariants({ size: "lg" }), CTA, "border-white/45 bg-transparent text-white hover:bg-white/15")}>Browse pharmacies</Link>
          </div>
        </div>
        <div className="relative min-h-56">
          <Photo src={IMAGES.hero} alt="Assorted medicine blister packs" sizes="(min-width: 768px) 50vw, 100vw" />
        </div>
      </section>
    </div>
  );
}
