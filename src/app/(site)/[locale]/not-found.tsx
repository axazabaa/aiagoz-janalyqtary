import { Logo } from "@/components/brand/Logo";
import { getDictionary } from "@/i18n/dictionary";

/** Адрес без языка, например /abc: неизвестно, на каком отвечать, поэтому отвечаем на обоих. */
export default function UnknownAddress() {
  const kk = getDictionary("kk");
  const ru = getDictionary("ru");
  return (
    <main id="main" className="grid min-h-dvh place-items-center bg-aspan p-5">
      <div className="w-full max-w-lg bg-white p-7 sm:p-10">
        <a href="/kk" aria-label={kk.siteName} className="inline-block"><Logo className="w-52" /></a>
        <h1 className="head mt-7 text-[2.25rem]">{kk.notFound}</h1>
        <p className="mt-2 text-lg text-soft">{kk.notFoundText}</p>
        <p lang="ru" className="mt-4 text-lg text-soft">{ru.notFound}. {ru.notFoundText}</p>
        <p className="mt-6 flex flex-wrap gap-3">
          <a href="/kk" className="button">{kk.home}</a>
          <a href="/ru" lang="ru" className="button button-quiet">{ru.home}</a>
        </p>
      </div>
    </main>
  );
}
