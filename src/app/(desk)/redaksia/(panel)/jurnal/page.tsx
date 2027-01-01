import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "@/components/Link";
import { PAGER } from "@/components/desk/labels";
import { Pager, pageFrom } from "@/components/news/Pager";
import { formatMoment } from "@/lib/time";
import { canManageStaff } from "@/server/auth/permissions";
import { requireUser } from "@/server/auth/session";
import { JOURNAL_PAGE, listJournal } from "@/server/staff";

export const metadata: Metadata = { title: "Кім не істеді" };

const ENTITY: Record<string, string> = {
  article: "Мақала", issue: "Газет нөмірі", place: "Анықтамалық", ad: "Жарнама", post: "Оқырман жазбасы",
  order: "Төлем", settings: "Баптау", reader: "Оқырман", letter: "Хат", user: "Қызметкер",
};
const ACTION: Record<string, string> = {
  create: "қосты", update: "өзгертті", delete: "өшірді", password: "құпиясөзін ауыстырды",
  "status:published": "сайтқа шығарды", "status:draft": "жобаға қайтарды", "status:archived": "сайттан алды",
  "post:approve": "мақұлдады", "post:ask": "түзетуге қайтарды", "post:reject": "қабылдамады", "post:remove": "сайттан алды", "post:reply": "жауап жазды", "post:samples": "үлгілерді өшірді",
  confirm: "төлемді растады", decline: "төлемді таппады", refund: "ақшасын қайтарды",
  block: "бұғаттады", unblock: "бұғаттан шығарды", forget: "деректерін өшірді",
};

/** О чём запись: заголовок, имя или номер – что сохранилось в журнале. */
function subject(meta: Record<string, unknown> | null): string {
  if (!meta) return "";
  const value = meta.title ?? meta.name ?? meta.advertiser ?? meta.slug;
  if (typeof value === "string") return value;
  if (typeof meta.number === "number") return `№ ${meta.number}`;
  return typeof meta.amount === "number" ? `${meta.amount.toLocaleString("ru-RU")} теңге` : "";
}

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function JournalPage({ searchParams }: Props) {
  const user = await requireUser();
  if (!canManageStaff(user)) notFound();
  const page = pageFrom((await searchParams).bet);
  const rows = await listJournal(user, page);
  return (
    <>
      <Link href="/redaksia/qyzmetkerler" className="font-semibold text-kok underline underline-offset-4">Қызметкерлерге қайту</Link>
      <h1 className="head mt-3 text-[2.25rem]">Кім не істеді</h1>
      {rows.length === 0 ? (
        <p className="mt-6 text-lg">Журнал бос.</p>
      ) : (
        <ul className="mt-5 divide-y divide-line bg-white">
          {rows.slice(0, JOURNAL_PAGE).map((row) => (
            <li key={row.id} className="grid gap-x-6 px-4 py-2.5 sm:grid-cols-[11rem_1fr] sm:px-5">
              <span className="text-soft tabular-nums">{formatMoment(row.createdAt, "kk")}</span>
              <span>
                <b>{row.who ?? "Оқырман"}</b> {ACTION[row.action] ?? row.action}: {ENTITY[row.entity] ?? row.entity}
                {subject(row.meta) && `, ${subject(row.meta)}`}
              </span>
            </li>
          ))}
        </ul>
      )}
      <Pager page={page} hasNext={rows.length > JOURNAL_PAGE} path="/redaksia/jurnal" labels={PAGER} />
    </>
  );
}
