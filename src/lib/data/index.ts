import fs from "node:fs";
import path from "node:path";
import { AsyncLocalStorage } from "node:async_hooks";
import { medicines } from "./medicines";
import { pharmacies } from "./pharmacies";
import { stock } from "./stock";
import { users } from "./users";
import { prescriptions } from "./prescriptions";
import { orders } from "./orders";
import { refills } from "./refills";
import { interactions } from "./interactions";
import { doctorProfiles } from "./doctors";
import { appointments } from "./appointments";
import { messages } from "./messages";
import { reports } from "./reports";
import { seedPasswords } from "./accounts";
import { hashPassword } from "@/lib/password";
import { diffCollection, hasChanges, mergeCollection, snapshotOf, type CollectionDiff, type Snapshot } from "./overlay";
import { clearOverlay, mongoConfigured, readOverlay, writeOverlay } from "./mongo";

/** Login credentials, kept apart from the public user record. */
export interface Account {
  userId: string;
  passwordHash: string;
}

/**
 * The server-side database. Every service reads and mutates `db`, then calls `save()`.
 * Where the data is kept depends on MONGODB_URI:
 * - not set ("file" mode): one JSON file (.data/db.json), created from the seed files in this folder
 *   on first run. Delete the file to reset to the sample data.
 * - set ("mongo" mode): the seed files stay the base and MongoDB holds only the records that differ
 *   from them (see overlay.ts and mongo.ts). Route handlers run inside `withDb` (src/lib/with-db.ts),
 *   which loads the latest changes first and waits until the request's changes are stored.
 * - set but MongoDB unreachable ("readonly" mode): the last data loaded from MongoDB, or the sample
 *   data, is shown. Saving is refused, so the request answers 503.
 */
const seed = () => ({
  medicines: structuredClone(medicines),
  pharmacies: structuredClone(pharmacies),
  stock: structuredClone(stock),
  users: structuredClone(users),
  accounts: [] as Account[],
  prescriptions: structuredClone(prescriptions),
  orders: structuredClone(orders),
  refills: structuredClone(refills),
  interactions: structuredClone(interactions),
  doctorProfiles: structuredClone(doctorProfiles),
  appointments: structuredClone(appointments),
  messages: structuredClone(messages),
  reports: structuredClone(reports),
});

export type Db = ReturnType<typeof seed>;

const COLLECTIONS = Object.keys(seed()) as (keyof Db)[];

// Hashing is slow (scrypt), so the seed accounts are hashed once per process and copied.
let seededAccounts: Account[] | undefined;
const seedAccounts = () =>
  structuredClone((seededAccounts ??= users.map<Account>((u) => ({ userId: u.id, passwordHash: hashPassword(seedPasswords[u.id] ?? "changeme") }))));

const freshData = (): Db => ({ ...seed(), accounts: seedAccounts() });

/** Data folder. MEDIREACH_DATA_DIR moves it, e.g. the tests use a temporary folder. */
export const DATA_DIR = process.env.MEDIREACH_DATA_DIR ?? path.join(process.cwd(), ".data");
const FILE = path.join(DATA_DIR, "db.json");

function load(): Db {
  try {
    const saved = JSON.parse(fs.readFileSync(FILE, "utf8")) as Partial<Db>;
    // Fill any collection added after the file was written.
    const merged = { ...seed(), ...saved, accounts: saved.accounts ?? seedAccounts() };
    // Add seeded doctors that an older file does not have yet.
    for (const u of users) {
      if (u.role !== "doctor" || merged.users.some((x) => x.id === u.id)) continue;
      merged.users.push(structuredClone(u));
      merged.accounts.push({ userId: u.id, passwordHash: hashPassword(seedPasswords[u.id] ?? "changeme") });
    }
    // Seeded pharmacies saved before map positions existed get theirs.
    for (const p of merged.pharmacies) {
      const s = pharmacies.find((x) => x.id === p.id);
      if (s && p.lat === undefined && p.lng === undefined) Object.assign(p, { lat: s.lat, lng: s.lng });
    }
    // Uploaded copies saved before admin review existed: the seeded one keeps its approval, others wait for review.
    for (const r of merged.prescriptions) {
      if (!r.uploaded || r.review) continue;
      r.review = structuredClone(prescriptions.find((x) => x.id === r.id && x.review)?.review) ?? { status: "pending" };
    }
    return merged;
  } catch {
    const fresh = freshData();
    write(fresh);
    return fresh;
  }
}

function write(data: Db) {
  try {
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    const tmp = `${FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
    fs.renameSync(tmp, FILE);
  } catch {
    // Read-only file system: data then lives in memory until the server restarts.
  }
}

export type DbMode = "file" | "mongo" | "readonly";

interface State {
  mode: DbMode;
  /** What `db` held after the last load or save: the next save is compared with it. */
  base?: Snapshot;
  /** What MongoDB is known to hold: shown read-only when MongoDB cannot be reached. */
  stored?: Snapshot;
  /** MongoDB writes run one at a time, in order. */
  queue: Promise<void>;
  /** Bumped by every save, so a load that overlapped a save is redone. */
  version: number;
  /** The load in progress, shared by requests that arrive meanwhile. */
  loading?: Promise<void>;
  /** After a failed load, MongoDB is not tried again before this time (ms). */
  retryAt: number;
}

/** How long the app stays read-only after MongoDB could not be reached, before it tries again. */
const RETRY_MS = 30_000;

const g = globalThis as unknown as { __medireachDb?: Db; __medireachDbState?: State };
const startMode: DbMode = mongoConfigured() ? "mongo" : "file";
export const db: Db = (g.__medireachDb ??= startMode === "file" ? load() : freshData());
const state: State = (g.__medireachDbState ??= { mode: startMode, queue: Promise.resolve(), version: 0, retryAt: 0 });

/** Where data is kept right now. */
export const dbMode = () => state.mode;

let seedSnap: Snapshot | undefined;
const seedSnapshot = () => (seedSnap ??= snapshotOf(freshData()));

/** Replaces every collection of `db` (in place: services hold on to the `db` object). */
function setDb(snap: Snapshot) {
  for (const key of COLLECTIONS) (db as Record<keyof Db, unknown>)[key] = [...snap[key].values()].map((json) => JSON.parse(json));
}

function goReadonly(error: unknown) {
  if (state.mode !== "readonly") console.error("[db] MongoDB cannot be reached: showing the last loaded data, read-only.", error);
  state.mode = "readonly";
  state.retryAt = Date.now() + RETRY_MS;
  state.base = state.stored ?? seedSnapshot();
  setDb(state.base);
}

async function loadFromMongo() {
  if (state.mode === "readonly" && Date.now() < state.retryAt) return;
  for (let attempt = 0; attempt < 3; attempt++) {
    await state.queue;
    const version = state.version;
    let stored: Awaited<ReturnType<typeof readOverlay>>;
    try {
      stored = await readOverlay(COLLECTIONS);
    } catch (error) {
      goReadonly(error);
      return;
    }
    // A save landed while reading: read again, so it is not hidden.
    if (version !== state.version) continue;
    const seed = seedSnapshot();
    const snap: Snapshot = {};
    for (const key of COLLECTIONS) snap[key] = mergeCollection(seed[key], stored.records[key], stored.order[key]);
    setDb(snap);
    state.base = state.stored = snap;
    if (state.mode === "readonly") console.info("[db] MongoDB is reachable again.");
    state.mode = "mongo";
    return;
  }
}

/** Loads the latest changes from MongoDB into `db`. Does nothing in file mode. */
export function syncDb(): Promise<void> {
  if (state.mode === "file") return Promise.resolve();
  return (state.loading ??= loadFromMongo().finally(() => (state.loading = undefined)));
}

/** Per-request bookkeeping: the writes to wait for, and whether a write was refused. */
interface Scope {
  writes: Promise<void>[];
  refused: boolean;
}
const scopes = new AsyncLocalStorage<Scope>();

const refuse = () => {
  const scope = scopes.getStore();
  if (scope) scope.refused = true;
};

/**
 * Queues a MongoDB write as part of the current request (see runInDb). Returns false, and marks the
 * request as refused, when the app is read-only.
 */
export function queueWrite(job: () => Promise<void>): boolean {
  if (state.mode === "readonly") {
    refuse();
    return false;
  }
  const done = state.queue.then(job);
  state.queue = done.catch(() => {});
  const scope = scopes.getStore();
  if (scope) scope.writes.push(done);
  else done.catch((error) => console.error("[db] a change could not be saved to MongoDB", error));
  return true;
}

/** Persist the current state of `db`. Call after every mutation. */
export function save() {
  if (state.mode === "file") return write(db);
  if (state.mode === "readonly") {
    // Nothing can be stored: undo the change, the request answers 503 (see runInDb).
    setDb(state.base ?? seedSnapshot());
    refuse();
    return;
  }
  const seed = seedSnapshot();
  const before = state.base ?? seed;
  const after = snapshotOf(db);
  const diffs: [string, CollectionDiff][] = [];
  for (const key of COLLECTIONS) {
    const d = diffCollection(before[key], after[key], seed[key]);
    if (hasChanges(d)) diffs.push([key, d]);
  }
  state.base = after;
  state.version++;
  if (!diffs.length) return;
  queueWrite(async () => {
    for (const [key, d] of diffs) {
      await writeOverlay(key, d);
      state.stored = { ...(state.stored ?? seed), [key]: after[key] };
    }
  });
}

export type DbRun<T> = { ok: true; value: T } | { ok: false; error: "readonly" | "failed" };

/** Runs `fn` on the latest data and waits until its changes are stored. Use `withDb` in route handlers. */
export async function runInDb<T>(fn: () => T | Promise<T>): Promise<DbRun<T>> {
  await syncDb();
  const scope: Scope = { writes: [], refused: false };
  const value = await scopes.run(scope, fn);
  if (scope.refused) return { ok: false, error: "readonly" };
  const failed = (await Promise.allSettled(scope.writes)).filter((r) => r.status === "rejected");
  if (failed.length) {
    console.error("[db] a change could not be saved to MongoDB", (failed[0] as PromiseRejectedResult).reason);
    return { ok: false, error: "failed" };
  }
  return { ok: true, value };
}

/** Replaces every collection with fresh sample data and saves it. Used by the tests. In mongo mode it also clears MongoDB's copies. */
export function resetDb() {
  const fresh = freshData();
  for (const key of COLLECTIONS) (db as Record<keyof Db, unknown>)[key] = fresh[key];
  save();
}

/**
 * Deletes everything stored, so the app is back on the sample data. `keep` lists record keys that stay
 * as they are, per collection. In mongo mode this drops MongoDB's collections, uploaded files included;
 * in file mode the files are removed separately (see clearUploadFiles in src/lib/uploads.ts).
 */
export function clearDb(keep: Partial<Record<keyof Db, string[]>> = {}) {
  if (state.mode === "readonly") return refuse();
  const now = snapshotOf(db);
  const snap: Snapshot = { ...seedSnapshot() };
  for (const [collection, keys] of Object.entries(keep)) {
    const kept = new Map(snap[collection]);
    for (const key of keys) {
      const json = now[collection].get(key);
      if (json !== undefined) kept.set(key, json);
    }
    snap[collection] = kept;
  }
  setDb(snap);
  if (state.mode === "file") return write(db);
  state.base = snap;
  state.version++;
  queueWrite(async () => {
    await clearOverlay(COLLECTIONS, keep);
    state.stored = snap;
  });
}

/** Next id like "m16": highest numeric suffix + 1, so deleted ids are never reused. */
export function nextId(prefix: string, ids: string[]) {
  const max = ids.reduce((m, id) => Math.max(m, Number(id.replace(prefix, "")) || 0), 0);
  return `${prefix}${max + 1}`;
}
