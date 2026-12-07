"use client";

import type { ChangeEvent } from "react";
import Form from "next/form";
import Link from "next/link";
import { Search } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const selectClass = "h-8 rounded-lg border border-input bg-background px-2.5 text-sm";

/** Apply a dropdown or checkbox change at once, without waiting for the Search button. */
const applyNow = (e: ChangeEvent<HTMLSelectElement | HTMLInputElement>) => e.currentTarget.form?.requestSubmit();

/**
 * Catalogue filters. Render with a `key` built from the current search params:
 * the fields use defaultValue, so they only show new values (e.g. after Reset) when remounted.
 */
export function MedicineFilters(props: {
  q?: string;
  category?: string;
  rx?: "rx" | "otc";
  rare: boolean;
  categories: string[];
}) {
  return (
    <Form action="/medicines" replace scroll={false} className="mb-6 flex flex-wrap items-center gap-2">
      <div className="relative min-w-60 flex-1">
        <Search className="absolute top-2 left-2.5 size-4 text-muted-foreground" />
        <Input name="q" defaultValue={props.q} placeholder="e.g. Napa, paracetamol, epilepsy…" className="pl-8" />
      </div>
      <select name="category" defaultValue={props.category ?? ""} onChange={applyNow} className={selectClass}>
        <option value="">All categories</option>
        {props.categories.map((c) => <option key={c}>{c}</option>)}
      </select>
      <select name="rx" defaultValue={props.rx ?? ""} onChange={applyNow} className={selectClass}>
        <option value="">Rx and OTC</option>
        <option value="rx">Rx only</option>
        <option value="otc">OTC only</option>
      </select>
      <label className="flex items-center gap-1.5 text-sm">
        <input type="checkbox" name="rare" value="1" defaultChecked={props.rare} onChange={applyNow} /> Rare only
      </label>
      <Button type="submit">Search</Button>
      <Link href="/medicines" scroll={false} className={buttonVariants({ variant: "ghost" })}>Reset</Link>
    </Form>
  );
}
