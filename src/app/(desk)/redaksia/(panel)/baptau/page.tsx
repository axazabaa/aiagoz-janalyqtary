import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Saved } from "@/components/desk/Saved";
import { SettingsForm } from "@/components/desk/SettingsForm";
import { isEditor } from "@/server/auth/permissions";
import { requireUser } from "@/server/auth/session";
import { aiReady } from "@/server/moderator/claude";
import { halykConfig } from "@/server/payments/halyk";
import { smsReady } from "@/server/reader/sms";
import { getSettings, listPrices } from "@/server/settings";

export const metadata: Metadata = { title: "Баптау" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function SettingsPage({ searchParams }: Props) {
  const user = await requireUser();
  if (!isEditor(user)) notFound();
  const [settings, prices] = await Promise.all([getSettings(), listPrices()]);
  const halyk = halykConfig();
  const links = [
    { name: "Halyk ePay, QR төлем", on: halyk?.mode === "live", text: halyk ? (halyk.mode === "live" ? "Қосулы, ақша газеттің шотына түседі." : "Сынақ режимі: QR нағыз, ақша алынбайды.") : "Қосылмаған. Банк берген үш кілт керек." },
    { name: "Kaspi Pay сілтемесі", on: Boolean(settings.kaspiLink), text: settings.kaspiLink ? "Қосулы, төлемді редактор растайды." : "Қосылмаған. Сілтемені төменге қойыңыз." },
    { name: "ИИ-модератор", on: aiReady(), text: aiReady() ? "Қосулы." : "Қосылмаған. Қазір қарапайым ереже ғана тексереді." },
    { name: "SMS код", on: smsReady(), text: smsReady() ? "Қосулы." : "Қосылмаған. Код кіру бетінде көрсетіледі, бұл тек сынаққа жарайды." },
  ];
  return (
    <>
      <Saved show={(await searchParams).saqtaldy === "1"} />
      <h1 className="head text-[2.25rem]">Баптау</h1>
      <div className="mt-5 grid items-start gap-8 lg:grid-cols-[1fr_24rem]">
        <SettingsForm
          settings={settings}
          aiReady={aiReady()}
          prices={prices.map((price) => ({ term: price.term, name: price.nameKk, amount: price.amount }))}
        />
        <section className="bg-white p-5 sm:p-6">
          <h2 className="head text-[1.5rem]">Қосылған қызметтер</h2>
          <ul className="mt-3 space-y-4">
            {links.map((link) => (
              <li key={link.name} className="grid grid-cols-[1rem_1fr] gap-3">
                <span aria-hidden className={`mt-1.5 size-3 rounded-full ${link.on ? "bg-jasyl" : "bg-[#f0b429]"}`} />
                <span><span className="block font-bold">{link.name}</span><span className="text-soft">{link.text}</span></span>
              </li>
            ))}
          </ul>
          <p className="mt-5 border-t border-line pt-4 text-[0.9375rem] text-soft">Кілттер серверде сақталады, оларды сайтты орнатқан маман қосады.</p>
        </section>
      </div>
    </>
  );
}