import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "@/components/Link";
import { Logo } from "@/components/brand/Logo";
import { SignInForm } from "@/components/desk/SignInForm";
import { getUser } from "@/server/auth/session";

export const metadata: Metadata = { title: "Кіру" };

export default async function SignInPage() {
  if (await getUser()) redirect("/redaksia");
  return (
    <main className="grid min-h-dvh place-items-center p-5">
      <div className="w-full max-w-md bg-white p-7 shadow-[0_10px_40px_rgb(26_47_120/0.14)] sm:p-9">
        <Link href="/kk" className="inline-block" aria-label="Аягөз жаңалықтары, басты бет">
          <Logo className="w-48" />
        </Link>
        <h1 className="head mt-7 text-[2rem]">Редакцияға кіру</h1>
        <SignInForm />
      </div>
    </main>
  );
}
