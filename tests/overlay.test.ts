import { describe, expect, it } from "vitest";
import { diffCollection, hasChanges, keyOf, mergeCollection, snapshotOf } from "@/lib/data/overlay";

const map = (entries: Record<string, unknown>) => new Map(Object.entries(entries).map(([k, v]) => [k, JSON.stringify(v)]));

const seed = map({ m1: { id: "m1", name: "A" }, m2: { id: "m2", name: "B" } });

describe("overlay keys", () => {
  it("uses the natural key of collections without an id", () => {
    expect(keyOf("stock", { pharmacyId: "ph1", medicineId: "m1" })).toBe("ph1:m1");
    expect(keyOf("accounts", { userId: "u1" })).toBe("u1");
    expect(keyOf("doctorProfiles", { doctorId: "u2" })).toBe("u2");
    expect(keyOf("interactions", { pair: ["a", "b"], source: "m3" })).toBe("a+b@m3");
    expect(keyOf("medicines", { id: "m1" })).toBe("m1");
  });

  it("keeps records whose key repeats", () => {
    const snap = snapshotOf({ interactions: [{ pair: ["a", "b"] }, { pair: ["a", "b"] }] });
    expect([...snap.interactions.keys()]).toEqual(["a+b", "a+b#2"]);
  });
});

describe("overlay diff", () => {
  it("stores only new and edited records", () => {
    const after = map({ m1: { id: "m1", name: "A2" }, m2: { id: "m2", name: "B" }, m3: { id: "m3", name: "C" } });
    const d = diffCollection(seed, after, seed);
    expect(d.put.map((p) => p.key)).toEqual(["m1", "m3"]);
    expect(d.drop).toEqual([]);
    expect(d.order).toEqual(["m1", "m2", "m3"]);
  });

  it("drops the stored copy when a record is back to the sample version", () => {
    const before = map({ m1: { id: "m1", name: "A2" }, m2: { id: "m2", name: "B" } });
    const d = diffCollection(before, seed, seed);
    expect(d).toEqual({ put: [], drop: ["m1"], tombstone: [] });
  });

  it("tombstones removed sample records and drops removed new records", () => {
    const before = map({ m1: { id: "m1", name: "A" }, m2: { id: "m2", name: "B" }, m3: { id: "m3", name: "C" } });
    const after = map({ m2: { id: "m2", name: "B" } });
    const d = diffCollection(before, after, seed);
    expect(d.tombstone).toEqual(["m1"]);
    expect(d.drop).toEqual(["m3"]);
    expect(d.order).toEqual(["m2"]);
  });

  it("reports no change when nothing changed", () => {
    expect(hasChanges(diffCollection(seed, new Map(seed), seed))).toBe(false);
  });
});

describe("overlay merge", () => {
  it("lays stored records over the sample data in the stored order", () => {
    const merged = mergeCollection(
      seed,
      [
        { key: "m1", json: null },
        { key: "m2", json: JSON.stringify({ id: "m2", name: "B2" }) },
        { key: "m3", json: JSON.stringify({ id: "m3", name: "C" }) },
      ],
      ["m3", "m2"],
    );
    expect([...merged.keys()]).toEqual(["m3", "m2"]);
    expect(JSON.parse(merged.get("m2")!).name).toBe("B2");
  });

  it("round-trips: merging a diff's writes rebuilds the changed collection", () => {
    const after = map({ m3: { id: "m3", name: "C" }, m2: { id: "m2", name: "B2" } });
    const d = diffCollection(seed, after, seed);
    const stored = [...d.put.map(({ key, json }) => ({ key, json })), ...d.tombstone.map((key) => ({ key, json: null }))];
    const merged = mergeCollection(seed, stored, d.order ?? undefined);
    expect([...merged.entries()]).toEqual([...after.entries()]);
  });
});
