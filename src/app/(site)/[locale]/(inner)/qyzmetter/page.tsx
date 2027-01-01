import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "@/components/Link";
import { PostFlow } from "@/components/services/PostFlow";
import { CONTACT, getDictionary } from "@/i18n/dictionary";
import { getPostText } from "@/i18n/posts";
import { isLocale } from "@/lib/time";
import { listServices } from "@/server/directory";
import { pageMeta } from "@/server/meta";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const d = getDictionary(locale);
  return pageMeta(locale, "/qyzmetter", { title: d.services, description: d.servicesLead });
}

export default async function ServicesPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const d = getDictionary(locale);
  const services = await listServices();
  const name = (service: (typeof services)[number]) => (locale === "ru" ? service.nameRu : service.nameKk);
  const text = (service: (typeof services)[number]) => (locale === "ru" ? service.textRu : service.textKk);

  return (
    <>
      <h1 className="head text-[clamp(2.375rem,1.4rem+4.2vw,4.25rem)]">{d.servicesTitle}</h1>
      <p className="mt-3 max-w-[58ch] font-serif text-[1.375rem] leading-normal text-soft">{d.servicesLead}</p>

      <section className="mt-12">
        <h2 className="head border-b-2 border-ink pb-2 text-[1.875rem]">{d.works}</h2>
        <ul className="grid gap-x-12 sm:grid-cols-2 lg:grid-cols-3">
          {services.filter((service) => service.status === "active").map((service) => (
            <li key={service.id} className="border-b border-line">
              <Link href={`/${locale}${service.href ?? ""}`} className="story block h-full py-5">
                <h3 className="story-title text-xl font-bold text-kok">{name(service)}</h3>
                <p className="mt-1.5">{text(service)}</p>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="on-blue mt-16 -mx-[clamp(1rem,4vw,2.25rem)] bg-kok px-[clamp(1rem,4vw,2.25rem)] py-12 text-white sm:rounded-sm lg:mx-0 lg:px-12 lg:py-14">
        <h2 className="head text-[clamp(1.875rem,1.4rem+2vw,2.75rem)]">{d.flowTitle}</h2>
        <p className="mt-1.5 mb-6 text-lg text-white/90">{d.flowNote}</p>
        <PostFlow locale={locale} />
        <p className="mt-8 flex flex-wrap gap-3">
          <Link href={`/${locale}/jazba-beru`} className="button bg-al! text-lg hover:bg-[#b80f17]!">{getPostText(locale).submit}</Link>
          <Link href={`/${locale}/ereje`} className="button button-quiet bg-white! text-lg">{getPostText(locale).rulesTitle}</Link>
        </p>
      </section>

      <section id="jarnama" className="mt-16 grid gap-x-14 gap-y-8 lg:grid-cols-[2fr_3fr]">
        <div>
          <h2 className="head text-[clamp(1.875rem,1.4rem+2vw,2.75rem)]">{d.adsTitle}</h2>
          <p className="mt-3 max-w-[52ch] text-lg">{d.adsText}</p>
          <p className="mt-6 flex flex-wrap gap-3">
            <Link href={`/${locale}/hat?tur=ad`} className="button">{d.adAction}</Link>
            <a href={`tel:${CONTACT.phones[0]?.replace(/\s/g, "")}`} className="button button-quiet">{CONTACT.phones[0]}</a>
          </p>
        </div>
        <ul>
          {d.adsPlaces.map(([title, description], i) => (
            <li key={title} className="grid grid-cols-[6.5rem_1fr] items-center gap-x-6 border-t border-line py-5 last:border-b">
              <svg viewBox="0 0 104 72" aria-hidden className="w-full">
                <path fill="#e6f2f8" d="M0 0h104v72H0z" />
                <path fill="#194599" d="M0 0h104v9H0z" />
                {i === 0 && <><path fill="#c3dfee" d="M7 16h60v18H7zM73 16h24v18H73zM7 58h27v9H7zM39 58h27v9H39zM71 58h26v9H71z" /><path fill="#db121a" d="M7 40h90v12H7z" /></>}
                {i === 1 && <><path fill="#c3dfee" d="M7 16h60v51H7zM73 16h24v3H73zM73 23h24v3H73zM73 30h24v3H73z" /><path fill="#db121a" d="M73 39h24v20H73z" /></>}
                {i === 2 && <><path fill="#c3dfee" d="M24 16h56v3H24zM24 23h56v3H24zM24 30h40v3H24zM24 57h56v3H24zM24 64h34v3H24z" /><path fill="#db121a" d="M24 38h56v14H24z" /></>}
              </svg>
              <div>
                <h3 className="text-xl font-bold">{title}</h3>
                <p className="mt-0.5 text-soft">{description}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
