import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, resetDb } from "@/lib/data";
import { medicineImage } from "@/lib/images";
import type { Medicine, User } from "@/lib/types";

// Stands in for the session cookie: the routes ask `guard` who is signed in.
let signedIn: User | null = null;
vi.mock("@/lib/auth", async (original) => ({
  ...(await original<typeof import("@/lib/auth")>()),
  guard: async () => (signedIn ? { user: signedIn } : { res: Response.json({ error: "Please log in." }, { status: 401 }) }),
}));

const { POST } = await import("@/app/api/medicines/route");
const { PATCH, DELETE } = await import("@/app/api/medicines/[slug]/route");
const { GET } = await import("@/app/api/medicines/[slug]/image/route");

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 9]);
const PDF = Buffer.from("%PDF-1.4");
const dataUrl = (type: string, bytes: Buffer) => `data:${type};base64,${bytes.toString("base64")}`;

const details = { brand: "Testol", generic: "Testamol", strength: "10 mg", form: "Tablet", manufacturer: "Acme", category: "Allergy", price: 5 };
const request = (body: unknown) => new Request("http://x/api", { method: "POST", body: JSON.stringify(body) });
const at = (slug: string) => ({ params: Promise.resolve({ slug }) });

const add = (extra: object = {}) => POST(request({ ...details, ...extra }));
const edit = (id: string, extra: object = {}) => PATCH(request({ ...details, ...extra }), at(id));
const picture = (id: string) => GET(new Request("http://x"), at(id));
const added = async (extra?: object) => ((await (await add(extra)).json()) as { data: Medicine }).data;
const stored = (id: string) => db.medicines.find((m) => m.id === id)!;

beforeEach(() => {
  resetDb();
  signedIn = db.users.find((u) => u.role === "admin")!;
});

describe("medicine picture", () => {
  it("is optional: without one the sample photo is shown", async () => {
    const m = await added();
    expect(m.image).toBeUndefined();
    expect(medicineImage(m)).toContain("images.unsplash.com");
    expect((await picture(m.id)).status).toBe(404);
  });

  it("is stored with the medicine and served back unchanged", async () => {
    const m = await added({ imageData: dataUrl("image/jpeg", JPEG) });
    expect(medicineImage(m)).toBe(`/api/medicines/${m.id}/image?v=${m.image!.version}`);
    const res = await picture(m.id);
    expect(res.headers.get("Content-Type")).toBe("image/jpeg");
    expect(Buffer.from(await res.arrayBuffer())).toEqual(JPEG);
  });

  it("refuses a PDF and a file that only claims to be a picture, and adds nothing", async () => {
    const before = db.medicines.length;
    expect((await add({ imageData: dataUrl("application/pdf", PDF) })).status).toBe(422);
    expect((await add({ imageData: dataUrl("image/png", Buffer.from("<script>")) })).status).toBe(422);
    expect(db.medicines).toHaveLength(before);
  });

  it("is kept by an edit that does not mention it, replaced by a new one and removed by null", async () => {
    const m = await added({ imageData: dataUrl("image/jpeg", JPEG) });
    await edit(m.id, { price: 9 });
    expect(stored(m.id)).toMatchObject({ price: 9, image: m.image });

    await edit(m.id, { imageData: dataUrl("image/png", PNG) });
    const res = await picture(m.id);
    expect(res.headers.get("Content-Type")).toBe("image/png");
    expect(Buffer.from(await res.arrayBuffer())).toEqual(PNG);

    await edit(m.id, { imageData: null });
    expect(stored(m.id).image).toBeUndefined();
    expect((await picture(m.id)).status).toBe(404);
  });

  it("does not send a live medicine back to review", async () => {
    const live = db.medicines.find((m) => !m.review)!;
    const body = { ...live, imageData: dataUrl("image/jpeg", JPEG) };
    expect((await PATCH(request(body), at(live.id))).status).toBe(200);
    expect(stored(live.id).image).toBeDefined();
    expect(stored(live.id).review).toBeUndefined();
  });

  it("is public only once the medicine is live", async () => {
    const m = await added({ imageData: dataUrl("image/jpeg", JPEG) });
    signedIn = null;
    expect((await picture(m.id)).status).toBe(401);
    stored(m.id).review = { status: "approved" };
    const res = await picture(m.id);
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("public");
  });

  it("goes away with the medicine", async () => {
    const m = await added({ imageData: dataUrl("image/jpeg", JPEG) });
    const copy = structuredClone(stored(m.id));
    await DELETE(new Request("http://x"), at(m.id));
    db.medicines.push(copy); // the record alone must not bring the file back
    expect((await picture(m.id)).status).toBe(404);
  });
});
