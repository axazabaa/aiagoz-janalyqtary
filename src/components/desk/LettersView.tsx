import { letterDeleteAction, letterDoneAction } from "@/app/(desk)/redaksia/post-actions";
import { Pager } from "@/components/news/Pager";
import { normalizePhone } from "@/lib/phone";
import { formatMoment } from "@/lib/time";
import type { Letter } from "@/server/db/schema-posts";
import { ConfirmForm } from "./ConfirmForm";
import { Submit } from "./fields";
import { PAGER } from "./labels";

const KIND = { news: "Жаңалық", question: "Сұрақ", ad: "Жарнама" };

/** Человек пишет телефон или почту в одно поле: что узнали, то и делаем ссылкой. */
function Contact({ value }: { value: string }) {
  const phone = normalizePhone(value);
  const href = phone ? `tel:${phone}` : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? `mailto:${value}` : null;
  return href ? <a href={href} className="font-semibold text-kok underline underline-offset-4">{value}</a> : <>{value}</>;
}

/** Письма читателей из формы «Редакцияға хат». */
export function LettersView({ letters, page, hasNext }: { letters: Letter[]; page: number; hasNext: boolean }) {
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
      <Pager page={page} hasNext={hasNext} path="/redaksia/hattar" labels={PAGER} />
    </>
  );
}
