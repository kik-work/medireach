import Link from "next/link";
import { CITIES, formatBDT } from "@/lib/constants";
import { getStockSummary } from "@/lib/services/pharmacy.service";
import { cn } from "@/lib/utils";
import type { Medicine } from "@/lib/types";
import styles from "./blister-pack.module.css";

const PILL_COLORS = ["oklch(0.72 0.15 15)", "oklch(0.83 0.15 85)", "oklch(0.72 0.17 50)", "oklch(0.64 0.14 245)"];

const GRID = "grid grid-cols-5 items-center px-3 @lg:grid-cols-[minmax(0,9.5rem)_repeat(5,minmax(0,1fr))] @lg:px-6";

/**
 * Where each medicine is in stock right now, drawn as a blister pack: a full pocket means a verified
 * pharmacy in that city has it, an empty one means none does. Each row links to its medicine.
 */
export function BlisterPack({ medicines }: { medicines: Medicine[] }) {
  return (
    <div className={cn(styles.pack, "@container overflow-hidden rounded-3xl pt-4 pb-1")}>
      <div className={cn(GRID, "gap-y-3 pb-3 text-center text-[0.625rem] font-semibold @sm:text-xs")}>
        <h2 className="col-span-5 text-left text-base font-bold @lg:col-span-1">In stock now</h2>
        {/* Each row says its own cities to screen readers. */}
        {CITIES.map((c) => <span key={c} aria-hidden>{c}</span>)}
      </div>
      <ul>
        {medicines.map((m, row) => {
          const { minPrice, cityNames } = getStockSummary(m.id);
          return (
            <li key={m.id}>
              <Link href={`/medicines/${m.slug}`} className={cn(styles.row, GRID, "gap-y-2.5 py-3.5 outline-none @lg:py-4")}>
                <span className="col-span-5 min-w-0 @max-lg:flex @max-lg:items-baseline @max-lg:gap-2 @lg:col-span-1">
                  <span className="block font-bold whitespace-nowrap">{m.brand} {m.strength}</span>
                  <span className="block truncate text-xs opacity-80 @lg:text-[0.8125rem]">{m.generic}</span>
                  <span className="block text-xs whitespace-nowrap opacity-80 @max-lg:ml-auto @lg:text-[0.8125rem]">
                    {minPrice === null ? "Out of stock" : `from ${formatBDT(minPrice)}`}
                  </span>
                </span>
                {CITIES.map((c, col) => {
                  const full = cityNames.includes(c);
                  return (
                    <span key={c} className="flex justify-center" aria-hidden>
                      <span className={cn(styles.pocket, full ? styles.full : styles.empty)} data-form={m.form}>
                        {full && (
                          <span
                            className={styles.pill}
                            style={{ "--pill": PILL_COLORS[row % PILL_COLORS.length], "--pop-delay": `${250 + (row * 2 + col) * 70}ms` } as React.CSSProperties}
                          />
                        )}
                      </span>
                    </span>
                  );
                })}
                <span className="sr-only">
                  {cityNames.length ? `In stock in ${cityNames.join(", ")}.` : "Not in stock at any verified pharmacy."}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
