import Image from "next/image";
import Link from "@/components/Link";
import { Logo } from "@/components/brand/Logo";
import { Wave } from "@/components/brand/Wave";
import { TodayDemo } from "@/demo/City";
import { getDictionary } from "@/i18n/dictionary";
import { getPostText } from "@/i18n/posts";
import { DEMO } from "@/lib/demo";
import { formatDay, formatToday, type Locale } from "@/lib/time";
import { getIssues, getRubrics } from "@/server/queries";
import { NavBar } from "./NavBar";
import { readerLinks, rubricLinks } from "./nav";

/** Шапка главной повторяет первую полосу: небо, логотип на волне, девиз и свежий номер. */
export async function Header({ locale, variant }: { locale: Locale; variant: "home" | "inner" }) {
  const d = getDictionary(locale);
  const [rubrics, issues] = await Promise.all([getRubrics(), getIssues()]);
  const issue = issues[0];
  const home = variant === "home";

  return (
    <>
      <header className="relative isolate overflow-hidden bg-[radial-gradient(ellipse_60%_95%_at_50%_30%,#fff_35%,var(--color-aspan)_75%,var(--color-aspan-deep))]">
        <Wave className={`absolute inset-x-0 bottom-0 -z-10 w-full ${home ? "h-28 sm:h-36" : "h-16 sm:h-20"}`} />
        <div
          className={`wrap grid items-start justify-items-center gap-x-6 ${
            home ? "pt-5 pb-5 sm:pt-7 sm:pb-6 lg:grid-cols-[1fr_auto_1fr]" : "pt-3 pb-3 sm:pt-4"
          }`}
        >
          {home && (
            <div className="hidden w-full max-w-60 justify-self-start pt-3 lg:block">
              <p className="text-[0.9375rem] font-semibold text-soft first-letter:uppercase">{DEMO ? <TodayDemo locale={locale} builtAt={Date.now()} /> : formatToday(new Date(), locale)}</p>
              <p className="mt-2 font-serif text-[1.1875rem] leading-snug font-bold text-kok">{d.tagline}</p>
            </div>
          )}

          <Link href={`/${locale}`} aria-label={`${d.siteName}, ${d.home}`} className="block">
            <Logo
              outlined
              className={home ? "w-[min(80vw,21rem)] sm:w-[27rem] xl:w-[31rem]" : "w-44 sm:w-52"}
            />
          </Link>

          {home && issue && (
            <Link
              href={`/${locale}/nomir/${issue.totalNumber}`}
              className="group hidden items-start gap-4 justify-self-end pt-2 lg:flex"
            >
              <span className="pt-1 text-right">
                <span className="block text-[0.9375rem] font-semibold text-soft">{d.latestIssue}</span>
                <span className="mt-1 block font-serif text-[1.1875rem] font-bold whitespace-nowrap text-al">
                  № {issue.number} ({issue.totalNumber})
                </span>
                <span className="hidden text-[0.9375rem] font-semibold whitespace-nowrap text-kok group-hover:underline xl:block">
                  {formatDay(issue.publishedOn, locale)}
                </span>
              </span>
              {issue.cover && (
                <Image
                  src={issue.cover}
                  alt=""
                  width={92}
                  height={133}
                  sizes="92px"
                  priority
                  className="w-23 rotate-3 bg-white shadow-[0_6px_18px_rgb(26_47_120/0.28)] transition-transform duration-200 group-hover:rotate-1"
                />
              )}
            </Link>
          )}
        </div>
      </header>
      <NavBar
        locale={locale}
        rubrics={rubricLinks(rubrics, locale)}
        pages={readerLinks(d, locale)}
        labels={{
          menu: d.menu,
          close: d.close,
          search: d.search,
          home: d.home,
          siteName: d.siteName,
          posts: locale === "ru" ? "Объявления" : "Жазбалар",
          cabinet: getPostText(locale).cabinet,
          submit: getPostText(locale).submit,
          submitShort: locale === "ru" ? "Подать" : "Жазба беру",
        }}
      />
    </>
  );
}
