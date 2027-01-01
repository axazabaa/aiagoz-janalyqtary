import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { letterDeleteAction, letterDoneAction } from "@/app/(desk)/redaksia/post-actions";
import { ConfirmForm } from "@/components/desk/ConfirmForm";
import { Submit } from "@/components/desk/fields";
import { PAGER } from "@/components/desk/labels";
import { Pager, pageFrom } from "@/components/news/Pager";
import { normalizePhone } from "@/lib/phone";
import { formatMoment } from "@/lib/time";
import { isEditor } from "@/server/auth/permissions";
import { requireUser } from "@/server/auth/session";
import { LETTERS_PAGE, listLetters } from "@/server/letters";

export const metadata: Metadata = { title: "Хаттар" };

const KIND = { news: "Жаңалық", question: "Сұрақ", ad: "Жарнама" };

/** Человек пишет телефон или почту в одно поле: что узнали, то и делаем ссылкой. */
function Contact({ value }: { value: string }) {
  const phone = normalizePhone(value);
  const href = phone ? `tel:${phone}` : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? `mailto:${value}` : null;
  return href ? <a href={href} className="font-semibold text-kok underline underline-offset-4">{value}</a> : <>{value}</>;
}

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function LettersPage({ searchParams }: Props) {
  const user = await requireUser();
  if (!isEditor(user)) notFound();
  const page = pageFrom((await searchParams).bet);
  const found = await listLetters(user, page);
  const letters = found.slice(0, LETTERS_PAGE);
  return (
    <>
      <h1 className="head text-[2.25rem]">Оқырман хаттары</h1>
      {letters.length === 0 ? (
        <p className="mt-6 text-lg">Хат әлі жоқ. Оқырман «Редакцияға хат» бетінен жазады.</p>
      ) : (
        <ul className="mt-5 space-y-4">
          {letters.map((letter) => (
            <li key={letter.id} className="grid gap-5 bg-white p-5 sm:grid-cols-[1fr_auto]">
              <div className={letter.doneAt ? "text-soft" : ""}>
                <p className="font-bold text-al">{KIND[letter.kind]}, {formatMoment(letter.createdAt, "kk")}</p>
                <p className="mt-1.5 text-lg break-words whitespace-pre-line">{letter.text}</p>
                <p className="mt-2 break-words text-soft">{letter.name}, <Contact value={letter.contact} /></p>
                {letter.photo && <a href={letter.photo} target="_blank" rel="noreferrer" className="mt-3 inline-block"><img src={letter.photo} alt="Хатқа қосылған сурет" className="max-h-56 rounded-sm" /></a>}
              </div>
              <div className="space-y-2">
                <form action={letterDoneAction}>
                  <input type="hidden" name="id" value={letter.id} />
                  <input type="hidden" name="done" value={letter.doneAt ? "0" : "1"} />
                  <Submit className="button button-quiet">{letter.doneAt ? "Қайта ашу" : "Жауап берілді"}</Submit>
                </form>
                {letter.doneAt && <ConfirmForm action={letterDeleteAction} fields={{ id: String(letter.id) }} label="Хатты өшіру" question="Хат пен ондағы байланыс біржола өшеді." sure="Иә, өшіру" />}
              </div>
            </li>
          ))}
        </ul>
      )}
      <Pager page={page} hasNext={found.length > LETTERS_PAGE} path="/redaksia/hattar" labels={PAGER} />
    </>
  );
}
