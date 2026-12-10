import type { Medicine, Pharmacy } from "@/lib/types";

/** Free-to-use photos from Unsplash (Unsplash License — no attribution required). */
const u = (id: string, w = 1600) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&q=75&w=${w}`;

export const IMAGES = {
  hero: u("1631549916768-4119b2e5f926", 1400),
  pills: u("1587854692152-cbe660dbde88", 1400),
  blister: u("1584308666744-24d5c474f2ae", 1800),
  pharmacy: u("1576602976047-174e57a47881", 1800),
  doctor: u("1576091160399-112ba8d25d1d", 1200),
  checkup: u("1631815588090-d4bfec5b1ccb", 1200),
  supplies: u("1585435557343-3b092031a831", 1400),
} as const;

/**
 * Sample photos per dosage form (Unsplash License). They illustrate the form only —
 * none shows the actual branded product, so pages must label them as sample photos.
 */
const MEDICINE_PHOTOS: Record<Medicine["form"], string[]> = {
  Tablet: [
    "1628771065518-0d82f1938462", // pills spilling from a bottle
    "1584308666744-24d5c474f2ae", // blister packs
    "1631549916768-4119b2e5f926", // assorted blister packs
    "1471864190281-a93a3070b6de", // mixed tablets
    "1584017911766-d451b3d0e843", // tablets on orange
    "1607619056574-7b8d3ee536b2", // colourful tablets
    "1603398938378-e54eab446dde", // pill organiser and stethoscope
  ],
  Capsule: [
    "1587854692152-cbe660dbde88", // capsules spilling from a bottle
    "1584362917165-526a968579e8", // capsules in a glass cup
  ],
  Syrup: ["1635166304271-04931640a450"], // syrup bottles
  Injection: [
    "1576671081837-49000212a370", // vials and ampoules
    "1615631648086-325025c9e51e", // injection being given
  ],
};

/** Sample pharmacy photos (Unsplash License). None shows a real, named pharmacy. */
const PHARMACY_PHOTOS = [
  "1576602976047-174e57a47881", // modern pharmacy interior
  "1580281657527-47f249e8f4df", // pharmacist reaching for stock
  "1580281658626-ee379f3cce93", // pharmacist holding a medicine box
  "1696861308115-54a5e5a134b0", // shelf of medicine bottles
  "1586015555751-63bb77f4322a", // medicine cabinet
  "1584988299603-3ab9216625bf", // prescriptions counter
];

/**
 * Sample portraits for the seeded doctors (Unsplash License), keyed by doctor id.
 * Each is a different person. They are not the doctors' own photos, so pages label them as samples.
 * A doctor missing from this map shows initials instead.
 */
const DOCTOR_PHOTOS: Record<string, string> = {
  "u-doc1": "1758691462651-611d730c5272",
  "u-doc2": "1712215544003-af10130f8eb3",
  "u-doc3": "1691177418473-8df169e0cbc6",
  "u-doc4": "1758691463582-11aea602cd4a",
  "u-doc5": "1659353888906-adb3e0041693",
  "u-doc6": "1758691461513-88a0aef72160",
  "u-doc7": "1678695972687-033fa0bdbac9",
  "u-doc8": "1612531386530-97286d97c2d2",
  "u-doc9": "1757125736482-328a3cdd9743",
  "u-doc10": "1620928269189-dc4ee9d981c0",
  "u-doc11": "1683348758606-860c720fda9a",
  "u-doc12": "1637059824899-a441006a6875",
  "u-doc13": "1756699279298-c89cdef354ab",
  "u-doc14": "1770134223774-13b735e29201",
  "u-doc15": "1678940805950-73f2127f9d4e",
  "u-doc16": "1594824476967-48c8b964273f",
  "u-doc17": "1666887360369-1901f341fdad",
  "u-doc18": "1736289173074-df6009da27c9",
  "u-doc19": "1623854767648-e7bb8009f0db",
  "u-doc20": "1622253692010-333f2da6031d",
  "u-doc21": "1643297654416-05795d62e39c",
  "u-doc22": "1741707039536-113e200f9e0d",
  "u-doc23": "1659353888306-e06177765540",
  "u-doc24": "1642976482503-3f67b345dbac",
  "u-doc25": "1673865641073-4479f93a7776",
  "u-doc26": "1795535061813-8336a62fac15",
};

/** Head-and-shoulders crop of the doctor's sample photo, or undefined when there is none. */
export function doctorImage(doctorId: string, w = 480, h = w): string | undefined {
  const id = DOCTOR_PHOTOS[doctorId];
  return id ? `https://images.unsplash.com/photo-${id}?fit=facearea&facepad=3&w=${w}&h=${h}&q=75&auto=format` : undefined;
}

/** Picks from `pool` by hashing `id`, so the same record always gets the same photo. */
function pick(pool: string[], id: string): string {
  let hash = 0;
  for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return pool[hash % pool.length];
}

/**
 * The medicine's uploaded picture. Without one: a sample photo of its dosage form, always the same for the same medicine.
 * Show an uploaded picture with next/image's `unoptimized`: it is small already, and the optimizer
 * does not pass on the login cookie that the picture of a medicine under review needs.
 */
export function medicineImage(m: Pick<Medicine, "id" | "form" | "image">, w = 900): string {
  if (m.image) return `/api/medicines/${m.id}/image?v=${m.image.version}`;
  return u(pick(MEDICINE_PHOTOS[m.form] ?? MEDICINE_PHOTOS.Tablet, m.id), w);
}

/** A sample photo for a pharmacy. The same pharmacy always gets the same photo. */
export function pharmacyImage(p: Pick<Pharmacy, "id">, w = 900): string {
  return u(pick(PHARMACY_PHOTOS, p.id), w);
}
