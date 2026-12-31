import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { letterDoneAction } from "@/app/(desk)/redaksia/post-actions";
import { Submit } from "@/components/desk/fields";
import { dayOf, formatDay } from "@/lib/time";
import { isEditor } from "@/server/auth/permissions";
import { requireUser } from "@/server/auth/session";
import { listLetters } from "@/server/letters";

export const metadata: Metadata = { title: "Хаттар" };

const KIND = { news: "Жаңалық", question: "Сұрақ", ad: "Жарнама" };

export default async function LettersPage() {
  const user = await requireUser();
  if (!isEditor(user)) notFound();
  const letters = await listLetters(user);
  return (
    <>
      <h1 className="head text-[2.25rem]">Оқырман хаттары</h1>
      {letters.length === 0 ? (
        <p className="mt-6 text-lg">Хат әлі жоқ. Оқырман «Редакцияға хат» бетінен жазады.</p>
      ) : (
        <ul className="mt-5 space-y-4">
          {letters.map((letter) => (
            <li key={letter.id} className={`grid gap-5 bg-white p-5 sm:grid-cols-[1fr_auto] ${letter.doneAt ? "opacity-65" : ""}`}>
              <div>
                <p className="font-bold text-al">{KIND[letter.kind]}, {formatDay(dayOf(letter.createdAt), "kk")}</p>
                <p className="mt-1.5 text-lg whitespace-pre-line">{letter.text}</p>
                <p className="mt-2 text-soft">{letter.name}, {letter.contact}</p>
                {letter.photo && <a href={letter.photo} target="_blank" rel="noreferrer" className="mt-3 inline-block"><img src={letter.photo} alt="Хатқа қосылған сурет" className="max-h-56 rounded-sm" /></a>}
              </div>
              <form action={letterDoneAction}>
                <input type="hidden" name="id" value={letter.id} />
                <input type="hidden" name="done" value={letter.doneAt ? "0" : "1"} />
                <Submit className="button button-quiet">{letter.doneAt ? "Қайта ашу" : "Жауап берілді"}</Submit>
              </form>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}