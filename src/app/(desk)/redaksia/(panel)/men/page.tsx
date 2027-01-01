import type { Metadata } from "next";
import { ROLE_NAMES } from "@/components/desk/labels";
import { PasswordForm } from "@/components/desk/StaffForms";
import { requireUser } from "@/server/auth/session";

export const metadata: Metadata = { title: "Менің бетім" };

export default async function MePage() {
  const user = await requireUser();
  return (
    <>
      <h1 className="head text-[2.25rem]">{user.name}</h1>
      <p className="mt-1 mb-6 text-lg text-soft">{user.email}, {ROLE_NAMES[user.role]}</p>
      <PasswordForm />
    </>
  );
}
