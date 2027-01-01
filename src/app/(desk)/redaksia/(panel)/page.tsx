import Link from "@/components/Link";
import { DeskSearch } from "@/components/desk/DeskSearch";
import { PAGER } from "@/components/desk/labels";
import { Pager, pageFrom } from "@/components/news/Pager";
import { dayOf, formatDay, formatMoment } from "@/lib/time";
import { DESK_PAGE, listForDesk } from "@/server/articles";
import { requireUser } from "@/server/auth/session";

const TABS = [
  { value: undefined, label: "Бәрі" },
  { value: "draft", label: "Жоба" },
  { value: "published", label: "Сайтта" },
  { value: "archived", label: "Мұрағат" },
] as const;

const STATUS = {
  draft: { label: "Жоба", className: "bg-[#fff1cc]" },
  published: { label: "Сайтта", className: "bg-[#d5efe2]" },
  archived: { label: "Мұрағат", className: "bg-[#e4e8ec]" },
};

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function DeskPage({ searchParams }: Props) {
  const user = await requireUser();
  const { kui, q, bet } = await searchParams;
  const selected = TABS.find((tab) => tab.value === kui)?.value;
  const query = typeof q === "string" ? q.trim().slice(0, 80) : "";
  const page = pageFrom(bet);
  const rows = await listForDesk(user, { status: selected, query, page });
  const articles = rows.slice(0, DESK_PAGE);
  const now = new Date();
  const tabHref = (value?: string) => {
    const search = new URLSearchParams({ ...(value ? { kui: value } : {}), ...(query ? { q: query } : {}) });
    return search.size ? `/redaksia?${search}` : "/redaksia";
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="head text-[2.25rem]">Мақалалар</h1>
        <Link href="/redaksia/maqala/jana" className="button">Мақала жазу</Link>
      </div>
      <nav aria-label="Күйі бойынша" className="mt-5 flex flex-wrap gap-2">
        {TABS.map((tab) => (
          <Link
            key={tab.label}
            href={tabHref(tab.value)}
            aria-current={tab.value === selected ? "page" : undefined}
            className="flex min-h-11 items-center rounded-full bg-white px-4 font-semibold ring-1 ring-line ring-inset hover:bg-aspan aria-[current=page]:bg-kok aria-[current=page]:text-white"
          >
            {tab.label}
          </Link>
        ))}
      </nav>
      <DeskSearch query={query} hidden={{ kui: selected }} placeholder="Тақырып не автор бойынша іздеу" />
      {articles.length === 0 ? (
        <p className="mt-8 text-lg">{query ? "Бұл сөзбен мақала табылмады." : "Мұнда әзірге ештеңе жоқ. «Мақала жазу» батырмасын басыңыз."}</p>
      ) : (
        <ul className="mt-5 divide-y divide-line bg-white">
          {articles.map((article) => {
            const waiting = article.status === "published" && article.publishedAt && article.publishedAt > now;
            return (
              <li key={article.id}>
                <Link href={`/redaksia/maqala/${article.id}`} className="story grid gap-x-6 gap-y-1 px-4 py-3.5 hover:bg-aspan sm:grid-cols-[1fr_auto] sm:items-center sm:px-5">
                  <span>
                    <span className="story-title text-lg font-bold">{article.title}</span>
                    <span className="block text-[0.9375rem] text-soft">
                      {article.rubric}
                      {article.publishedAt && `, ${waiting ? formatMoment(article.publishedAt, "kk") : formatDay(dayOf(article.publishedAt), "kk")}`}
                      {article.views ? `, ${article.views.toLocaleString("ru-RU")} рет оқылды` : ""}
                      {!article.hasRussian && ", орысшасы жоқ"}
                    </span>
                  </span>
                  <span className="flex gap-2 text-[0.9375rem] font-semibold">
                    {article.isLead && <span className="rounded bg-al px-2.5 py-1 text-white">Басты тақырып</span>}
                    <span className={`rounded px-2.5 py-1 ${waiting ? "bg-[#dbe6fb]" : STATUS[article.status].className}`}>
                      {waiting ? "Кезекте" : STATUS[article.status].label}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <Pager page={page} hasNext={rows.length > DESK_PAGE} path="/redaksia" query={{ kui: selected, q: query }} labels={PAGER} />
    </>
  );
}
