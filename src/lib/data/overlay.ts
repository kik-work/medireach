/**
 * Pure helpers for the MongoDB overlay. The sample data in this folder is the base; MongoDB holds
 * only the records that differ from it (new, edited or removed). No I/O here, so it is easy to test.
 */

/** Collection name → JSON text of each record, keyed by the record's id, in array order. */
export type Snapshot = Record<string, Map<string, string>>;

/** A record as read from MongoDB: its JSON text, or null for a removed sample record (tombstone). */
export interface StoredRecord {
  key: string;
  json: string | null;
}

/** What one save has to write to MongoDB for one collection. */
export interface CollectionDiff {
  /** New or edited records that differ from the sample data. */
  put: { key: string; json: string }[];
  /** Records whose MongoDB copy is no longer needed: back to the sample version, or new and then removed. */
  drop: string[];
  /** Sample records that were removed. */
  tombstone: string[];
  /** New record order; null = same as the sample data. Absent when the order did not change. */
  order?: string[] | null;
}

type AnyRecord = Record<string, unknown>;

/** Collections whose records have no `id` field are keyed by their own natural key. */
const KEYS: Record<string, (r: AnyRecord) => string> = {
  stock: (r) => `${r.pharmacyId}:${r.medicineId}`,
  accounts: (r) => String(r.userId),
  doctorProfiles: (r) => String(r.doctorId),
  interactions: (r) => `${(r.pair as string[]).join("+")}${r.source ? `@${r.source}` : ""}`,
};

export const keyOf = (collection: string, record: AnyRecord) => (KEYS[collection] ?? ((r) => String(r.id)))(record);

/** JSON text of every record. A key that repeats inside a collection gets "#2", "#3"… so no record is lost. */
export function snapshotOf(data: Record<string, unknown[]>): Snapshot {
  const snap: Snapshot = {};
  for (const [collection, records] of Object.entries(data)) {
    const map = new Map<string, string>();
    for (const record of records) {
      const key = keyOf(collection, record as AnyRecord);
      let unique = key;
      for (let n = 2; map.has(unique); n++) unique = `${key}#${n}`;
      map.set(unique, JSON.stringify(record));
    }
    snap[collection] = map;
  }
  return snap;
}

/** Sample records with the stored records laid over them, sorted by the stored order when there is one. */
export function mergeCollection(seed: Map<string, string>, stored: StoredRecord[], order?: string[]): Map<string, string> {
  const merged = new Map(seed);
  for (const { key, json } of stored) {
    if (json === null) merged.delete(key);
    else merged.set(key, json);
  }
  if (!order) return merged;
  const sorted = new Map<string, string>();
  for (const key of order) {
    const json = merged.get(key);
    if (json !== undefined) sorted.set(key, json);
  }
  // Records the order list does not know yet (e.g. sample records added later) keep their place at the end.
  for (const [key, json] of merged) if (!sorted.has(key)) sorted.set(key, json);
  return sorted;
}

const sameOrder = (a: Iterable<string>, b: Iterable<string>) => {
  const x = [...a];
  const y = [...b];
  return x.length === y.length && x.every((k, i) => k === y[i]);
};

/** Compares a collection before and after a change and lists what MongoDB has to store. */
export function diffCollection(before: Map<string, string>, after: Map<string, string>, seed: Map<string, string>): CollectionDiff {
  const diff: CollectionDiff = { put: [], drop: [], tombstone: [] };
  for (const [key, json] of after) {
    if (before.get(key) === json) continue;
    if (seed.get(key) === json) diff.drop.push(key);
    else diff.put.push({ key, json });
  }
  for (const key of before.keys()) {
    if (after.has(key)) continue;
    if (seed.has(key)) diff.tombstone.push(key);
    else diff.drop.push(key);
  }
  if (!sameOrder(before.keys(), after.keys())) diff.order = sameOrder(after.keys(), seed.keys()) ? null : [...after.keys()];
  return diff;
}

export const hasChanges = (d: CollectionDiff) => d.put.length > 0 || d.drop.length > 0 || d.tombstone.length > 0 || d.order !== undefined;
