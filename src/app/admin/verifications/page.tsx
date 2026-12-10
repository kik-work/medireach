import { redirect } from "next/navigation";

/** The old combined page, now split by topic. Kept so saved links still work. */
export default function VerificationsPage() {
  redirect("/admin/doctors");
}
