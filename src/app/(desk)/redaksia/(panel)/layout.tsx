import Link from "next/link";
import type { ReactNode } from "react";
import { signOutAction } from "@/app/(desk)/redaksia/actions";
import { Logo } from "@/components/brand/Logo";
import { DeskNav } from "@/components/desk/DeskNav";
import { isEditor } from "@/server/auth/permissions";
import { requireUser } from "@/server/auth/session";
import { countOpenLetters } from "@/server/letters";
import { deskCounts } from "@/server/posts/posts";

const ROLES = { admin: "әкімші", editor: "редактор", author: "автор" };

export default async function PanelLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  const counts = isEditor(user) ? await deskCounts() : null;
  const letters = isEditor(user) ? await countOpenLetters() : 0;
  const items: { href: string; label: string; count?: number }[] = [
    { href: "/redaksia", label: "Мақалалар" },
    ...(isEditor(user)
      ? [
          { href: "/redaksia/jazbalar", label: "Жазбалар", count: counts?.posts },
          { href: "/redaksia/tolemder", label: "Төлемдер", count: counts?.payments },
          { href: "/redaksia/hattar", label: "Хаттар", count: letters },
          { href: "/redaksia/anyqtamalyq", label: "Анықтамалық" },
          { href: "/redaksia/jarnama", label: "Жарнама" },
          { href: "/redaksia/baptau", label: "Баптау" },
        ]
      : []),
  ];
  return (
    <>
      <header className="on-blue bg-kok text-white">
        <div className="wrap flex flex-wrap items-center gap-x-6 gap-y-1 py-2.5">
          <Link href="/kk" aria-label="Сайтты ашу">
            <Logo shape="line" tone="white" className="h-7 w-auto" />
          </Link>
          <DeskNav items={items} />
          <form action={signOutAction} className="ml-auto flex items-center gap-4">
            <span className="text-[0.9375rem] text-white/85">{user.name}, {ROLES[user.role]}</span>
            <button type="submit" className="min-h-11 font-bold underline-offset-4 hover:underline">Шығу</button>
          </form>
        </div>
      </header>
      <main className="wrap py-8">{children}</main>
    </>
  );
}
