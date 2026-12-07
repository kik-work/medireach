import { beforeEach, describe, expect, it } from "vitest";
import { db, resetDb } from "@/lib/data";
import { changePassword, login, updateOwnProfile } from "@/lib/services/auth.service";
import { getUser } from "@/lib/services/user.service";
import { PATIENT } from "./helpers";

const me = () => getUser(PATIENT)!;

beforeEach(() => resetDb());

describe("own profile", () => {
  it("updates name and city without a password", () => {
    const r = updateOwnProfile(me(), { name: "  New Name ", city: "Sylhet" });
    expect(r.ok).toBe(true);
    expect(me()).toMatchObject({ name: "New Name", city: "Sylhet" });
  });

  it("rejects an empty name and an unknown city", () => {
    expect(updateOwnProfile(me(), { name: "  " })).toMatchObject({ ok: false });
    expect(updateOwnProfile(me(), { city: "Paris" })).toMatchObject({ ok: false });
  });

  it("changes the login only with the current password, and never to a taken one", () => {
    const taken = db.users.find((u) => u.id !== PATIENT)!.email;
    expect(updateOwnProfile(me(), { identifier: "new@example.com" })).toMatchObject({ ok: false });
    expect(updateOwnProfile(me(), { identifier: "new@example.com", currentPassword: "wrong" })).toMatchObject({ ok: false });
    expect(updateOwnProfile(me(), { identifier: taken, currentPassword: "patient123" })).toMatchObject({ ok: false });
    expect(updateOwnProfile(me(), { identifier: "New@Example.com", currentPassword: "patient123" })).toMatchObject({ ok: true });
    expect(me().email).toBe("new@example.com");
    expect(login("new@example.com", "patient123", "public").ok).toBe(true);
  });

  it("keeps role, status and registration number out of reach", () => {
    const doctor = db.users.find((u) => u.role === "doctor" && u.status === "pending") ?? db.users.find((u) => u.role === "doctor")!;
    const before = { role: doctor.role, status: doctor.status, registrationNo: doctor.registrationNo };
    updateOwnProfile(doctor, { name: "X", role: "admin", status: "verified", registrationNo: "FAKE" } as never);
    expect({ role: doctor.role, status: doctor.status, registrationNo: doctor.registrationNo }).toEqual(before);
    expect(doctor.name).toBe("X");
  });
});

describe("password change", () => {
  it("needs the current password", () => {
    expect(changePassword(PATIENT, "wrong", "newpass1")).toMatchObject({ ok: false });
  });

  it("rejects a short or unchanged new password", () => {
    expect(changePassword(PATIENT, "patient123", "abc")).toMatchObject({ ok: false });
    expect(changePassword(PATIENT, "patient123", "patient123")).toMatchObject({ ok: false });
  });

  it("replaces the stored hash: the new password logs in, the old one does not", () => {
    const email = me().email;
    expect(changePassword(PATIENT, "patient123", "brand-new-pass")).toEqual({ ok: true });
    expect(login(email, "brand-new-pass", "public").ok).toBe(true);
    expect(login(email, "patient123", "public").ok).toBe(false);
    expect(db.accounts.find((a) => a.userId === PATIENT)!.passwordHash).not.toContain("brand-new-pass");
  });
});
