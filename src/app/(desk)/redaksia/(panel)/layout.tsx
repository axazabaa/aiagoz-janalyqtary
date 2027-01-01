import type { ReactNode } from "react";
import { signOutAction } from "@/app/(desk)/redaksia/actions";
import Link from "@/components/Link";
import { Logo } from "@/components/brand/Logo";
import { DeskNav } from "@/components/desk/DeskNav";
import { ROLE_NAMES } from "@/components/desk/labels";
import { DemoBar } from "@/demo/Bar";
import { NavDemo } from "@/demo/Desk";
import { WAIT } from "@/demo/wait";
import { DEMO } from "@/lib/demo";
import { canManageStaff, isEditor } from "@/server/auth/permissions";
import { requireUser } from "@/server/auth/session";
import { countOpenLetters } from "@/server/letters";
import { deskCounts } from "@/server/posts/posts";

export default async function PanelLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  const [counts, letters] = isEditor(user) ? await Promise.all([deskCounts(), countOpenLetters()]) : [null, 0];
  const items: { href: string; label: string; count?: number }[] = [
    { href: "/redaksia", label: "Мақалалар" },
    ...(isEditor(user)
      ? [
          { href: "/redaksia/jazbalar", label: "Жазбалар", count: counts?.posts },
          { href: "/redaksia/tolemder", label: "Төлемдер", count: counts?.payments },
          { href: "/redaksia/hattar", label: "Хаттар", count: letters },
          { href: "/redaksia/nomirler", label: "Нөмірлер" },
          { href: "/redaksia/anyqtamalyq", label: "Анықтамалық" },
          { href: "/redaksia/jarnama", label: "Жарнама" },
          { href: "/redaksia/statistika", label: "Статистика" },
          { href: "/redaksia/baptau", label: "Баптау" },
        ]
      : []),
    ...(canManageStaff(user) ? [{ href: "/redaksia/qyzmetkerler", label: "Қызметкерлер" }] : []),
    { href: "/redaksia/komek", label: "Көмек" },
  ];
  return (
    <>
      {DEMO && <script dangerouslySetInnerHTML={{ __html: WAIT }} />}
      {DEMO && <DemoBar place="desk" />}
      <header className="on-blue bg-kok text-white">
        <div className="wrap flex flex-wrap items-center justify-between gap-x-6 gap-y-1 pt-2.5">
          <Link href="/kk" aria-label="Сайтты ашу">
            <Logo shape="line" tone="white" className="h-7 w-auto" />
          </Link>
          <form action={signOutAction} className="flex items-center gap-4">
            <Link href="/redaksia/men" className="inline-flex min-h-11 items-center text-[0.9375rem] underline-offset-4 hover:underline">{user.name}, {ROLE_NAMES[user.role]}</Link>
            <button type="submit" className="min-h-11 font-bold underline-offset-4 hover:underline">Шығу</button>
          </form>
        </div>
        <div className="wrap pb-2.5">{DEMO ? <NavDemo items={items} /> : <DeskNav items={items} />}</div>
      </header>
      <main className="wrap py-8">{children}</main>
    </>
  );
}
