import { MongoClient, type AnyBulkWriteOperation, type Binary, type Db as MongoDb } from "mongodb";
import type { CollectionDiff, StoredRecord } from "./overlay";

/**
 * MongoDB access for the overlay (see overlay.ts). Each app collection has a MongoDB collection of the
 * same name, holding only changed records: `{ _id: <record key>, ...record }`, or `{ _id, _deleted: true }`
 * for a removed sample record. Two more collections:
 * - `_order`: `{ _id: <collection>, keys: [...] }`, the record order when it differs from the sample data;
 * - `uploads`: `{ _id: <record id>, data: <bytes> }`, prescription and report files.
 */

const ORDER = "_order";
const UPLOADS = "uploads";

type OverlayDoc = { _id: string; _deleted?: true } & Record<string, unknown>;
type OrderDoc = { _id: string; keys: string[] };
type UploadDoc = { _id: string; data: Buffer | Binary };

/** True when MONGODB_URI is set. Read at call time, so tests can leave it out. */
export const mongoConfigured = () => Boolean(process.env.MONGODB_URI);

const g = globalThis as unknown as { __medireachMongo?: Promise<MongoClient> };

/** One shared client per server process. A failed connection is retried on the next call. */
async function database(): Promise<MongoDb> {
  g.__medireachMongo ??= new MongoClient(process.env.MONGODB_URI!, {
    // Fail fast, so the app falls back to read-only instead of hanging.
    serverSelectionTimeoutMS: 4000,
    connectTimeoutMS: 4000,
    maxPoolSize: 5,
    appName: "medireach",
  })
    .connect()
    .catch((error: unknown) => {
      g.__medireachMongo = undefined;
      throw error;
    });
  return (await g.__medireachMongo).db(process.env.MONGODB_DB || "medireach");
}

/** Every stored record and record order, for the given collections. */
export async function readOverlay(collections: readonly string[]) {
  const m = await database();
  const [orders, ...lists] = await Promise.all([
    m.collection<OrderDoc>(ORDER).find().toArray(),
    ...collections.map((c) => m.collection<OverlayDoc>(c).find().toArray()),
  ]);
  const records: Record<string, StoredRecord[]> = {};
  collections.forEach((c, i) => {
    records[c] = lists[i].map(({ _id, _deleted, ...record }) => ({ key: _id, json: _deleted ? null : JSON.stringify(record) }));
  });
  const order: Record<string, string[]> = Object.fromEntries(orders.map((o) => [o._id, o.keys]));
  return { records, order };
}

/** Stores one collection's changes. */
export async function writeOverlay(collection: string, diff: CollectionDiff) {
  const m = await database();
  const ops: AnyBulkWriteOperation<OverlayDoc>[] = [
    ...diff.put.map(({ key, json }) => ({
      replaceOne: { filter: { _id: key }, replacement: { _id: key, ...(JSON.parse(json) as Record<string, unknown>) }, upsert: true },
    })),
    ...diff.tombstone.map((key) => ({
      replaceOne: { filter: { _id: key }, replacement: { _id: key, _deleted: true as const }, upsert: true },
    })),
    ...diff.drop.map((key) => ({ deleteOne: { filter: { _id: key } } })),
  ];
  if (ops.length) await m.collection<OverlayDoc>(collection).bulkWrite(ops, { ordered: true });
  if (diff.order === null) await m.collection<OrderDoc>(ORDER).deleteOne({ _id: collection });
  else if (diff.order) await m.collection<OrderDoc>(ORDER).replaceOne({ _id: collection }, { keys: diff.order }, { upsert: true });
}

/**
 * Deletes everything the app has stored, uploaded files included. `keep` lists record keys to leave in
 * place, per collection. Dropping a collection also frees its disk space. Only the app's own
 * collections are touched, and dropping one that does not exist is not an error.
 */
export async function clearOverlay(collections: readonly string[], keep: Record<string, string[]>) {
  const m = await database();
  for (const c of [...collections, ORDER, UPLOADS]) {
    if (keep[c]?.length) await m.collection<OverlayDoc>(c).deleteMany({ _id: { $nin: keep[c] } });
    else await m.collection(c).drop();
  }
}

/** Bytes the app's database uses (data + indexes), as MongoDB Atlas counts it for the free plan's limit. */
export async function storageBytes(): Promise<number> {
  const stats = await (await database()).stats();
  return Number(stats.dataSize ?? 0) + Number(stats.indexSize ?? 0);
}

export async function putUpload(id: string, bytes: Buffer) {
  await (await database()).collection<UploadDoc>(UPLOADS).replaceOne({ _id: id }, { data: bytes }, { upsert: true });
}

export async function getUpload(id: string): Promise<Buffer | null> {
  const doc = await (await database()).collection<UploadDoc>(UPLOADS).findOne({ _id: id });
  if (!doc) return null;
  return Buffer.isBuffer(doc.data) ? doc.data : Buffer.from(doc.data.buffer);
}

export async function deleteUpload(id: string) {
  await (await database()).collection<UploadDoc>(UPLOADS).deleteOne({ _id: id });
}
