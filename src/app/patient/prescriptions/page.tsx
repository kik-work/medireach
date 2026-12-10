import { PatientPrescriptions } from "@/components/dashboard/patient-views";

export const metadata = { title: "My prescriptions" };

/** `?upload=1` opens the upload form straight away, `&medicines=m01,m12` with those medicines filled in. */
export default async function PatientPrescriptionsPage({ searchParams }: PageProps<"/patient/prescriptions">) {
  const { upload, medicines } = await searchParams;
  return <PatientPrescriptions initialUpload={upload === "1"} uploadMedicineIds={typeof medicines === "string" ? medicines.split(",") : undefined} />;
}
