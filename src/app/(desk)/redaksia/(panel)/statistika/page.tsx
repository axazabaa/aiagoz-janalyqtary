import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "@/components/Link";
import { VisitChart } from "@/components/desk/VisitChart";
import { isEditor } from "@/server/auth/permissions";
import { requireUser } from "@/server/auth/session";
import { countReaders } from "@/server/reader/account";
import { siteStats } from "@/server/stats";

export const metadata: Metadata = { title: "Статистика" };

const number = (value: number) => value.toLocaleString("ru-RU");
/** Пока посетителей мало, важны и десятые: «0,3», а не «0». */
const average = (value: number) => value.toLocaleString("ru-RU", { maximumFractionDigits: value < 10 ? 1 : 0 });

export default async function StatsPage() {
  const user = await requireUser();
  if (!isEditor(user)) notFound();
  const [{ days, top, posts }, readers] = await Promise.all([siteStats(user), countReaders()]);
  const sum = (list: typeof days, key: "views" | "visitors") => list.reduce((total, day) => total + day[key], 0);
  const week = days.slice(-7);
  const today = days.at(-1);

  return (
    <>
      <h1 className="head text-[2.25rem]">Статистика</h1>
      <dl className="mt-5 flex flex-wrap gap-x-12 gap-y-4 bg-white p-5 sm:p-7">
        <div><dt className="text-soft">Бүгін кірген адам</dt><dd className="head text-[2rem] text-jasyl">{number(today?.visitors ?? 0)}</dd></div>
        <div><dt className="text-soft">Апта ішінде, күніне орташа</dt><dd className="head text-[2rem]">{average(sum(week, "visitors") / 7)}</dd></div>
        <div><dt className="text-soft">30 күнде ашылған бет</dt><dd className="head text-[2rem]">{number(sum(days, "views"))}</dd></div>
      </dl>

      <div className="mt-6 bg-white p-5 sm:p-7">
        <VisitChart days={days} />
        <p className="mt-4 max-w-[70ch] text-[0.9375rem] text-soft">Бір адам бір күнде бір рет саналады. Кімнің кіргені сақталмайды, тек саны ғана қалады. Іздеу роботтары есепке алынбайды.</p>
      </div>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[3fr_2fr]">
        <section className="bg-white p-5 sm:p-7">
          <h2 className="head text-[1.5rem]">Ең көп оқылған мақалалар</h2>
          {top.length === 0 ? (
            <p className="mt-3">Әзірге дерек жоқ. Оқырман мақаланы ашқанда осында шығады.</p>
          ) : (
            <ol className="mt-3 divide-y divide-line">
              {top.map((article) => (
                <li key={article.id} className="flex items-baseline justify-between gap-6 py-2.5">
                  <Link href={`/redaksia/maqala/${article.id}`} className="font-semibold hover:underline">{article.title}</Link>
                  <span className="shrink-0 tabular-nums">{number(article.views)}</span>
                </li>
              ))}
            </ol>
          )}
        </section>
        <section className="bg-white p-5 sm:p-7">
          <h2 className="head text-[1.5rem]">Оқырман жазбалары</h2>
          <dl className="mt-3 divide-y divide-line">
            {[
              ["Тіркелген оқырман", readers],
              ["Берілген жазба", posts.n],
              ["Жазбалар қаралды", posts.views],
              ["Нөмірі ашылды", posts.phones],
            ].map(([name, value]) => (
              <div key={name} className="flex items-baseline justify-between gap-6 py-2.5"><dt>{name}</dt><dd className="font-semibold tabular-nums">{number(Number(value))}</dd></div>
            ))}
          </dl>
        </section>
      </div>
    </>
  );
}
