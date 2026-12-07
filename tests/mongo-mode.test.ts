import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { CollectionDiff, StoredRecord } from "@/lib/data/overlay";

/** An in-memory stand-in for MongoDB, so the mongo mode of src/lib/data runs without a server. */
const fake = vi.hoisted(() => ({
  records: new Map<string, Map<string, string | null>>(),
  order: new Map<string, string[]>(),
  down: false,
  failWrites: false,
}));

vi.mock("@/lib/data/mongo", () => ({
  mongoConfigured: () => true,
  async readOverlay(collections: readonly string[]) {
    if (fake.down) throw new Error("MongoDB down");
    const records: Record<string, StoredRecord[]> = {};
    for (const c of collections) records[c] = [...(fake.records.get(c) ?? new Map())].map(([key, json]) => ({ key, json }));
    return { records, order: Object.fromEntries(fake.order) };
  },
  async writeOverlay(collection: string, diff: CollectionDiff) {
    if (fake.down || fake.failWrites) throw new Error("write failed");
    const col = fake.records.get(collection) ?? new Map<string, string | null>();
    fake.records.set(collection, col);
    for (const { key, json } of diff.put) col.set(key, json);
    for (const key of diff.tombstone) col.set(key, null);
    for (const key of diff.drop) col.delete(key);
    if (diff.order === null) fake.order.delete(collection);
    else if (diff.order) fake.order.set(collection, diff.order);
  },
  putUpload: async () => {},
  getUpload: async () => null,
  deleteUpload: async () => {},
}));

let data: typeof import("@/lib/data");

beforeAll(async () => {
  // Start from a clean module state in mongo mode.
  const g = globalThis as Record<string, unknown>;
  delete g.__medireachDb;
  delete g.__medireachDbState;
  process.env.MONGODB_URI = "mongodb://fake";
  data = await import("@/lib/data");
  await data.syncDb();
});

afterEach(() => {
  fake.down = false;
  fake.failWrites = false;
  vi.restoreAllMocks();
});

afterAll(() => {
  // Leave no mongo-mode state behind for other test files.
  const g = globalThis as Record<string, unknown>;
  delete g.__medireachDb;
  delete g.__medireachDbState;
  delete process.env.MONGODB_URI;
});

const storedKeys = (collection: string) => [...(fake.records.get(collection)?.keys() ?? [])];

describe("mongo mode", () => {
  it("starts from the sample data with an empty MongoDB", () => {
    expect(data.dbMode()).toBe("mongo");
    expect(data.db.medicines.length).toBeGreaterThan(0);
    expect(fake.records.size).toBe(0);
  });

  it("stores only the edited record", async () => {
    const m = data.db.medicines[0];
    const run = await data.runInDb(() => {
      data.db.medicines[0].brand = "Edited brand";
      data.save();
    });
    expect(run.ok).toBe(true);
    expect(storedKeys("medicines")).toEqual([m.id]);
    expect(fake.order.has("medicines")).toBe(false);
  });

  it("stores a new record and its place in the list", async () => {
    const first = data.db.orders[0];
    await data.runInDb(() => {
      data.db.orders.unshift({ ...structuredClone(first), id: "o-new" });
      data.save();
    });
    expect(storedKeys("orders")).toEqual(["o-new"]);
    expect(fake.order.get("orders")?.[0]).toBe("o-new");
  });

  it("shows changes made by another server on the next request", async () => {
    const pharmacy = structuredClone(data.db.pharmacies[0]);
    fake.records.set("pharmacies", new Map([[pharmacy.id, JSON.stringify({ ...pharmacy, name: "Renamed elsewhere" })]]));
    await data.syncDb();
    expect(data.db.pharmacies[0].name).toBe("Renamed elsewhere");
    expect(data.db.orders[0].id).toBe("o-new");
  });

  it("drops the stored copy when a record is back to the sample version", async () => {
    const id = data.db.medicines[0].id;
    await data.runInDb(() => {
      data.resetDb();
    });
    expect(fake.records.get("medicines")?.has(id)).toBe(false);
    expect(fake.order.has("orders")).toBe(false);
  });

  it("answers 'failed' when MongoDB refuses a write", async () => {
    fake.failWrites = true;
    const run = await data.runInDb(() => {
      data.db.medicines[0].brand = "Not saved";
      data.save();
    });
    expect(run).toEqual({ ok: false, error: "failed" });
    // The next request reloads from MongoDB, so the unsaved edit disappears.
    await data.syncDb();
    expect(data.db.medicines[0].brand).not.toBe("Not saved");
  });

  it("goes read-only with the last loaded data when MongoDB is down, and recovers", async () => {
    await data.runInDb(() => {
      data.db.pharmacies[0].name = "Saved name";
      data.save();
    });
    fake.down = true;
    await data.syncDb();
    expect(data.dbMode()).toBe("readonly");
    expect(data.db.pharmacies[0].name).toBe("Saved name");

    const run = await data.runInDb(() => {
      data.db.pharmacies[0].name = "Refused";
      data.save();
      return "handler result";
    });
    expect(run).toEqual({ ok: false, error: "readonly" });
    expect(data.db.pharmacies[0].name).toBe("Saved name");

    fake.down = false;
    const now = Date.now();
    vi.spyOn(Date, "now").mockReturnValue(now + 60_000);
    await data.syncDb();
    expect(data.dbMode()).toBe("mongo");
    expect(data.db.pharmacies[0].name).toBe("Saved name");
  });
});
