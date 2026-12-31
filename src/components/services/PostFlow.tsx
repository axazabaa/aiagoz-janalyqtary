"use client";

import { type KeyboardEvent, type ReactNode, useRef, useState } from "react";
import { getDictionary } from "@/i18n/dictionary";
import type { Locale } from "@/lib/time";

/*
 * Предпросмотр будущей услуги: как читатель подаёт объявление.
 * Здесь нет ни форм, ни запросов, ни платежей. Настоящая логика описана в docs/PLAN.md.
 */

const TEXT = {
  kk: {
    steps: [
      { name: "Жазасыз", text: "Рубриканы таңдап, мәтін мен фотоны телефоннан қосасыз. Мерзімі: 24 сағат, 3 күн немесе 5 күн." },
      { name: "Модератор тексереді", text: "ИИ-модератор бірнеше секундта не жетпейтінін айтады. Күмәнді жазбаны редактор өзі қарайды." },
      { name: "QR арқылы төлейсіз", text: "Kaspi немесе Halyk қосымшасымен сканерлейсіз. Ақша газеттің шотына түседі." },
      { name: "Жазба шығады", text: "Төлем өткен соң жазба лентада көрінеді, мерзімі біткенде өзі түседі." },
    ],
    form: { title: "Жаңа жазба", rubric: "Рубрика", rubrics: ["Сату", "Қызмет", "Жұмыс", "Құттықтау"], text: "Мәтін", sample: "Пішен сатамын, 120 бума. Осы жазда шабылған, қорада тұр. Өзіміз жүктеп береміз.", photo: "Фото қосылды", term: "Мерзімі", terms: ["24 сағат", "3 күн", "5 күн"] },
    chat: { name: "ИИ-модератор", first: "Мәтіні түсінікті, тыйым салынған ештеңе жоқ. Бір бума қанша тұрады? Бағасын жазсаңыз, тезірек сатылады.", you: "Бір бумасы 1 500 теңге", second: "Рахмет, бағасын қостым. Жазба төлемге дайын.", handoff: "Күмәнді жағдайда жазба редакторға жіберіледі." },
    pay: { title: "3 күнге орналастыру", hint: "Кез келген банктің қосымшасымен сканерлеңіз", sample: "Үлгі: бұл QR оқылмайды", price: "Бағасын редакция белгілейді" },
    done: { rubric: "Сату", title: "Пішен сатамын, 120 бума", text: "Осы жазда шабылған, қорада тұр. Бір бумасы 1 500 теңге. Өзіміз жүктеп береміз.", left: "2 күн 23 сағат қалды", status: "Жарияланды" },
  },
  ru: {
    steps: [
      { name: "Пишете", text: "Выбираете рубрику, добавляете текст и фото с телефона. Срок: 24 часа, 3 дня или 5 дней." },
      { name: "Модератор проверяет", text: "ИИ-модератор за несколько секунд скажет, чего не хватает. Спорное объявление смотрит редактор." },
      { name: "Платите по QR", text: "Сканируете приложением Kaspi или Halyk. Деньги приходят на счёт газеты." },
      { name: "Объявление выходит", text: "После оплаты оно появляется в ленте, а когда срок закончится, само снимается." },
    ],
    form: { title: "Новое объявление", rubric: "Рубрика", rubrics: ["Продажа", "Услуги", "Работа", "Поздравления"], text: "Текст", sample: "Продам сено, 120 тюков. Скошено этим летом, лежит во дворе. Погрузим сами.", photo: "Фото добавлено", term: "Срок", terms: ["24 часа", "3 дня", "5 дней"] },
    chat: { name: "ИИ-модератор", first: "Текст понятный, запрещённого нет. Сколько стоит один тюк? С ценой продадите быстрее.", you: "1 500 тенге за тюк", second: "Спасибо, цену добавил. Объявление готово к оплате.", handoff: "В спорных случаях объявление уходит редактору." },
    pay: { title: "Размещение на 3 дня", hint: "Отсканируйте приложением любого банка", sample: "Образец: этот QR не считывается", price: "Цену назначит редакция" },
    done: { rubric: "Продажа", title: "Продам сено, 120 тюков", text: "Скошено этим летом, лежит во дворе. 1 500 тенге за тюк. Погрузим сами.", left: "осталось 2 дня 23 часа", status: "Опубликовано" },
  },
} as const;

const Choice = ({ active, children }: { active?: boolean; children: ReactNode }) => (
  <span className={`rounded-full px-3 py-1 text-[0.9375rem] ${active ? "bg-kok font-semibold text-white" : "bg-aspan"}`}>{children}</span>
);

/** Намеренно не QR-код, а рисунок: настоящий код создаёт банк под каждый заказ. */
function QrDrawing() {
  const corner = (x: number, y: number) => (
    <g key={`${x}-${y}`}>
      <rect x={x + 1} y={y + 1} width="16" height="16" rx="3" fill="none" stroke="#194599" strokeWidth="3" />
      <rect x={x + 6} y={y + 6} width="6" height="6" rx="1.5" fill="#db121a" />
    </g>
  );
  const dots: ReactNode[] = [];
  for (let y = 0; y < 13; y++) {
    for (let x = 0; x < 13; x++) {
      const inCorner = (x < 5 && y < 5) || (x > 7 && y < 5) || (x < 5 && y > 7);
      const inCentre = x > 3 && x < 9 && y > 3 && y < 9;
      if (inCorner || inCentre || (x * 7 + y * 5 + x * y) % 3 === 0) continue;
      dots.push(<circle key={`${x}-${y}`} cx={x * 5 + 2.5} cy={y * 5 + 2.5} r="1.7" fill="#194599" />);
    }
  }
  return (
    <svg viewBox="-2 -2 69 69" className="mx-auto w-44" aria-hidden>
      {dots}
      {corner(0, 0)}
      {corner(47, 0)}
      {corner(0, 47)}
      <path d="M22 34c4-5 8-5 11-1s7 4 10-1" fill="none" stroke="#00734a" strokeWidth="3.4" strokeLinecap="round" />
    </svg>
  );
}

export function PostFlow({ locale }: { locale: Locale }) {
  const t = TEXT[locale];
  const d = getDictionary(locale);
  const [step, setStep] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const panel = useRef<HTMLDivElement>(null);

  // На телефоне экран-пример стоит под списком шагов: подводим к нему, чтобы было видно, что изменилось.
  const choose = (index: number) => {
    setStep(index);
    if (window.matchMedia("(max-width: 1023px)").matches) {
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      panel.current?.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" });
    }
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const move = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
    if (!move) return;
    event.preventDefault();
    const next = (step + move + t.steps.length) % t.steps.length;
    setStep(next);
    tabs.current[next]?.focus();
  };

  const screens = [
    <div key="form" className="space-y-4">
      <p className="head text-[1.5rem]">{t.form.title}</p>
      <div>
        <p className="mb-1.5 text-sm text-soft">{t.form.rubric}</p>
        <p className="flex flex-wrap gap-1.5">{t.form.rubrics.map((name, i) => <Choice key={name} active={i === 0}>{name}</Choice>)}</p>
      </div>
      <div>
        <p className="mb-1.5 text-sm text-soft">{t.form.text}</p>
        <p className="rounded-md border border-line p-3">{t.form.sample}</p>
      </div>
      <p className="flex items-center gap-3 rounded-md bg-aspan p-2.5 text-[0.9375rem]">
        <svg viewBox="0 0 48 36" className="w-14 rounded-sm" aria-hidden>
          <path fill="#c3dfee" d="M0 0h48v36H0z" />
          <circle cx="37" cy="9" r="4" fill="#fff" />
          <path fill="#00734a" d="M0 27c12-7 30-7 48-2v11H0z" />
          <ellipse cx="17" cy="25" rx="8" ry="6" fill="#e0b04a" />
          <ellipse cx="29" cy="27" rx="6.5" ry="5" fill="#cf9b32" />
        </svg>
        {t.form.photo}
      </p>
      <div>
        <p className="mb-1.5 text-sm text-soft">{t.form.term}</p>
        <p className="flex gap-1.5">{t.form.terms.map((name, i) => <Choice key={name} active={i === 1}>{name}</Choice>)}</p>
      </div>
    </div>,
    <div key="chat" className="flex h-full flex-col gap-3">
      <p className="head text-[1.5rem]">{t.chat.name}</p>
      <p className="max-w-[88%] rounded-xl rounded-tl-sm bg-aspan px-4 py-3">{t.chat.first}</p>
      <p className="ml-auto max-w-[88%] rounded-xl rounded-tr-sm bg-kok px-4 py-3 text-white">{t.chat.you}</p>
      <p className="max-w-[88%] rounded-xl rounded-tl-sm bg-aspan px-4 py-3">{t.chat.second}</p>
      <p className="mt-auto border-t border-line pt-3 text-[0.9375rem] text-soft">{t.chat.handoff}</p>
    </div>,
    <div key="pay" className="flex h-full flex-col items-center justify-center gap-3 text-center">
      <p className="head text-[1.5rem]">{t.pay.title}</p>
      <QrDrawing />
      <p className="font-semibold">{t.pay.hint}</p>
      <p className="text-[0.9375rem] text-soft">{t.pay.price}</p>
      <p className="rounded-md bg-aspan px-3 py-1.5 text-[0.9375rem]">{t.pay.sample}</p>
    </div>,
    <div key="done" className="flex h-full flex-col justify-center gap-2">
      <p className="flex items-center gap-2 font-bold text-jasyl">
        <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="m4 13 5 5L20 6" />
        </svg>
        {t.done.status}
      </p>
      <div className="border-y border-line py-4">
        <p className="font-bold text-al">{t.done.rubric}</p>
        <p className="head mt-1 text-[1.625rem]">{t.done.title}</p>
        <p className="mt-2">{t.done.text}</p>
        <p className="mt-3 text-[0.9375rem] text-soft">{t.done.left}</p>
      </div>
    </div>,
  ];

  return (
    <div className="grid items-center gap-x-14 gap-y-8 lg:grid-cols-[1fr_24rem]">
      <div role="tablist" aria-orientation="vertical" aria-label={d.flowTitle} onKeyDown={onKeyDown}>
        {t.steps.map((item, i) => (
          <button
            key={item.name}
            ref={(node) => {
              tabs.current[i] = node;
            }}
            type="button"
            role="tab"
            id={`flow-tab-${i}`}
            aria-selected={step === i}
            aria-controls="flow-panel"
            tabIndex={step === i ? 0 : -1}
            onClick={() => choose(i)}
            className={`grid w-full grid-cols-[2.75rem_1fr] gap-x-3 border-b border-white/25 py-4 text-left transition-opacity ${step === i ? "" : "opacity-75 hover:opacity-100"}`}
          >
            <span className={`head grid size-9 place-items-center rounded-full text-xl ${step === i ? "bg-white text-kok" : "ring-2 ring-white/60 ring-inset"}`}>{i + 1}</span>
            <span>
              <span className="head block text-[1.5rem] leading-9">{item.name}</span>
              <span className="mt-1 block">{item.text}</span>
            </span>
          </button>
        ))}
      </div>
      <div
        ref={panel}
        role="tabpanel"
        id="flow-panel"
        aria-labelledby={`flow-tab-${step}`}
        className="mx-auto min-h-[31rem] w-full max-w-96 rounded-[1.75rem] bg-white p-6 text-ink shadow-[0_18px_50px_rgb(10_20_60/0.4)] [&>*]:min-h-[28rem]"
      >
        {screens[step]}
      </div>
    </div>
  );
}
