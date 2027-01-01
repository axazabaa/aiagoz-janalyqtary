"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import Link from "@/components/Link";
import { Logo } from "@/components/brand/Logo";
import type { Locale } from "@/lib/time";
import type { NavItem } from "./nav";

type Props = {
  locale: Locale;
  rubrics: NavItem[];
  pages: NavItem[];
  labels: { menu: string; close: string; search: string; home: string; siteName: string; posts: string; cabinet: string; submit: string; submitShort: string };
};

const SearchIcon = () => (
  <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
    <circle cx="10.5" cy="10.5" r="6.5" />
    <path d="m15.5 15.5 5 5" />
  </svg>
);

/** Ссылка на ту же страницу на другом языке, вместе с поисковым запросом. */
function LanguageLinks({ locale }: { locale: Locale }) {
  const pathname = usePathname();
  const query = useSearchParams().toString();
  const rest = pathname.replace(/^\/(kk|ru)(?=\/|$)/, "");
  return (
    <div className="flex items-center" role="group" aria-label="Тіл / Язык">
      {(["kk", "ru"] as const).map((code) => (
        <Link
          key={code}
          href={`/${code}${rest}${query ? `?${query}` : ""}`}
          hrefLang={code}
          lang={code}
          scroll={false}
          aria-current={code === locale ? "true" : undefined}
          className={`flex h-11 items-center px-2 text-[0.9375rem] font-bold ${
            code === locale ? "text-white underline decoration-2 underline-offset-[0.45em]" : "text-white/75 hover:text-white"
          }`}
        >
          {code === "kk" ? "Қаз" : "Рус"}
        </Link>
      ))}
    </div>
  );
}

export function NavBar({ locale, rubrics, pages, labels }: Props) {
  const pathname = usePathname();
  const sentinel = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDialogElement>(null);
  const [stuck, setStuck] = useState(false);

  useEffect(() => {
    const node = sentinel.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) => setStuck(entry ? !entry.isIntersecting : false));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  // Переход по ссылке закрывает мобильное меню.
  useEffect(() => menu.current?.close(), [pathname]);

  const isCurrent = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <>
      <div ref={sentinel} aria-hidden className="h-px -mb-px" />
      <div className={`on-blue sticky top-0 z-40 bg-kok text-white ${stuck ? "shadow-[0_2px_12px_rgb(26_47_120/0.35)]" : ""}`}>
        <div className="wrap flex h-14 items-center gap-1">
          <button
            type="button"
            onClick={() => menu.current?.showModal()}
            aria-label={labels.menu}
            className="-ml-2 flex h-11 shrink-0 items-center gap-2.5 px-2 font-bold hover:bg-white/12"
          >
            <svg viewBox="0 0 24 24" className="size-6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
              <path d="M3 6.5h18M3 12h18M3 17.5h12" />
            </svg>
            <span className="hidden sm:inline lg:hidden">{labels.menu}</span>
          </button>

          <Link
            href={`/${locale}`}
            aria-label={`${labels.siteName}, ${labels.home}`}
            tabIndex={stuck ? undefined : -1}
            className={`mr-2 hidden shrink-0 transition-[opacity,margin] duration-200 xl:block ${stuck ? "opacity-100" : "pointer-events-none -ml-12.5 opacity-0"}`}
          >
            <Logo shape="mark" tone="white" className="h-9 w-auto" />
          </Link>

          <nav aria-label={labels.menu} className="hidden min-w-0 lg:block">
            <ul className="flex">
              {rubrics.map((item, i) => (
                <li key={item.href} className={i > 5 ? "hidden min-[1440px]:block" : i > 3 ? "hidden xl:block" : undefined}>
                  <Link
                    href={item.href}
                    aria-current={isCurrent(item.href) ? "page" : undefined}
                    className="flex h-14 items-center px-2 font-head text-[1.125rem] font-semibold whitespace-nowrap hover:bg-white/12 aria-[current=page]:bg-al 2xl:px-2.5"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className="ml-auto flex items-center gap-1">
            <Link
              href={`/${locale}/jazbalar`}
              aria-current={isCurrent(`/${locale}/jazbalar`) ? "page" : undefined}
              className="hidden h-14 items-center px-2 font-head text-[1.125rem] font-semibold whitespace-nowrap hover:bg-white/12 aria-[current=page]:bg-al md:flex"
            >
              {labels.posts}
            </Link>
            <Link href={`/${locale}/izdeu`} aria-label={labels.search} className="grid size-11 place-items-center rounded-md hover:bg-white/12">
              <SearchIcon />
            </Link>
            <Link href={`/${locale}/kabinet`} aria-label={labels.cabinet} title={labels.cabinet} className="grid size-11 place-items-center rounded-md hover:bg-white/12">
              <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
                <circle cx="12" cy="8" r="4" />
                <path d="M4.500 20c1.200-4 4-5.500 7.500-5.500s6.300 1.500 7.500 5.500" />
              </svg>
            </Link>
            <Suspense>
              <LanguageLinks locale={locale} />
            </Suspense>
            <Link href={`/${locale}/jazba-beru`} className="ml-1 flex h-10 shrink-0 items-center rounded-md bg-al px-3 font-bold whitespace-nowrap hover:bg-[#b80f17] sm:px-4">
              <span className="sm:hidden">{labels.submitShort}</span>
              <span className="hidden sm:inline">{labels.submit}</span>
            </Link>
          </div>
        </div>
      </div>

      <dialog
        ref={menu}
        aria-label={labels.menu}
        className="on-blue m-0 h-dvh max-h-none w-full max-w-none bg-kok text-white backdrop:bg-kok-deep/60"
      >
        <div className="wrap flex h-14 items-center justify-between">
          <Logo shape="line" tone="white" className="h-7 w-auto" />
          <button type="button" onClick={() => menu.current?.close()} className="-mr-2 h-11 px-2 font-bold">
            {labels.close}
          </button>
        </div>
        <div className="wrap grid gap-x-16 pt-4 pb-10 md:grid-cols-2 md:pt-10">
          <ul>
            {rubrics.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="head block py-2.5 text-[1.875rem]">
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
          <ul className="mt-5 border-t border-white/30 pt-4 md:mt-0 md:border-0 md:pt-0">
            <li className="pb-3">
              <Link href={`/${locale}/jazba-beru`} className="button bg-al! text-lg hover:bg-[#b80f17]!">{labels.submit}</Link>
            </li>
            <li>
              <Link href={`/${locale}/kabinet`} className="block py-2.5 text-lg font-semibold">{labels.cabinet}</Link>
            </li>
            {pages.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="block py-2.5 text-lg font-semibold">
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </dialog>
    </>
  );
}
