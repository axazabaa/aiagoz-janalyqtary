import Link from "@/components/Link";
import { Logo } from "@/components/brand/Logo";
import { CONTACT, getDictionary } from "@/i18n/dictionary";
import { getPostText } from "@/i18n/posts";
import type { Locale } from "@/lib/time";
import { getRubrics } from "@/server/queries";
import { readerLinks, rubricLinks } from "./nav";

export async function Footer({ locale }: { locale: Locale }) {
  const d = getDictionary(locale);
  const rubrics = rubricLinks(await getRubrics(), locale);
  const link = "inline-block py-1 hover:underline underline-offset-4";

  return (
    <footer className="on-blue mt-20 bg-kok text-white">
      <div className="wrap grid gap-x-10 gap-y-10 pt-12 pb-10 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1.4fr]">
        <div>
          <Link href={`/${locale}`} aria-label={`${d.siteName}, ${d.home}`} className="inline-block">
            <Logo tone="white" className="w-52" />
          </Link>
          <p className="mt-4 max-w-60 font-serif text-lg leading-snug italic">{d.tagline}</p>
          <Link href={`/${locale}/jazba-beru`} className="button mt-6 bg-al! hover:bg-[#b80f17]!">{getPostText(locale).submit}</Link>
        </div>
        <nav aria-label={d.rubrics}>
          <h2 className="mb-2 font-bold">{d.rubrics}</h2>
          <ul>
            {rubrics.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className={link}>{item.label}</Link>
              </li>
            ))}
          </ul>
        </nav>
        <nav aria-label={d.readers}>
          <h2 className="mb-2 font-bold">{d.readers}</h2>
          <ul>
            {readerLinks(d, locale).map((item) => (
              <li key={item.href}>
                <Link href={item.href} className={link}>{item.label}</Link>
              </li>
            ))}
            <li>
              <Link href={`/${locale}/ereje`} className={link}>{getPostText(locale).rulesTitle}</Link>
            </li>
            <li>
              <a href={CONTACT.instagram} className={link} rel="noopener">Instagram</a>
            </li>
            <li>
              <Link href="/redaksia" className={link}>{d.editorial}</Link>
            </li>
          </ul>
        </nav>
        <address className="not-italic">
          <h2 className="mb-2 font-bold">{d.contacts}</h2>
          <p className="py-1">{d.address}</p>
          <p className="py-1">{d.secretary}: {CONTACT.secretaryPhone}</p>
          {CONTACT.phones.map((phone) => (
            <p key={phone}>
              <a href={`tel:${phone.replace(/\s/g, "")}`} className={link}>{phone}</a>
            </p>
          ))}
          <p>
            <a href={`mailto:${CONTACT.email}`} className={link}>{CONTACT.email}</a>
          </p>
        </address>
      </div>
      <div className="bg-kok-deep">
        <div className="wrap grid gap-x-10 gap-y-1 py-5 text-sm leading-relaxed text-white/85 lg:grid-cols-2">
          <p>{d.legal}</p>
          <p>
            {d.editorName}. {d.opinions}
          </p>
        </div>
      </div>
    </footer>
  );
}
