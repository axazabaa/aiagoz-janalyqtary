import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "@/components/Link";
import { Saved } from "@/components/desk/Saved";
import { AddStaffForm, StaffRow } from "@/components/desk/StaffForms";
import { canManageStaff } from "@/server/auth/permissions";
import { requireUser } from "@/server/auth/session";
import { listStaff } from "@/server/staff";

export const metadata: Metadata = { title: "Қызметкерлер" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function StaffPage({ searchParams }: Props) {
  const user = await requireUser();
  if (!canManageStaff(user)) notFound();
  const staff = await listStaff(user);
  return (
    <>
      <Saved code={(await searchParams).saqtaldy} />
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="head text-[2.25rem]">Қызметкерлер</h1>
        <Link href="/redaksia/jurnal" className="button button-quiet bg-white!">Кім не істеді</Link>
      </div>
      <div className="mt-5 grid items-start gap-8 lg:grid-cols-[1fr_22rem]">
        <ul className="divide-y divide-line bg-white">
          {staff.map((person) => (
            <StaffRow key={person.id} person={{ id: person.id, name: person.name, email: person.email, role: person.role, isActive: person.isActive }} self={person.id === user.id} />
          ))}
        </ul>
        <AddStaffForm />
      </div>
    </>
  );
}
