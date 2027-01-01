const NOTES: Record<string, { text: string; bad?: true }> = {
  "1": { text: "Сақталды." },
  stale: { text: "Сіз оқып отырғанда жазба өзгерді. Төменде жаңа нұсқасы тұр, қайта қарап шешіңіз.", bad: true },
  gone: { text: "Автор бұл жазбаны өзі алып тастады, оны қайта шығаруға болмайды.", bad: true },
  state: { text: "Бұл шоттың күйі өзгеріп қойған. Төмендегі тізімді қараңыз.", bad: true },
  bank_error: { text: "Банк ақшаны қайтармады. Банк кабинетінен қайтарып көріңіз немесе кейінірек қайталаңыз.", bad: true },
  money: { text: "Бұл оқырманның тексерілмеген не қайтарылмаған төлемі бар. Алдымен соны шешіңіз, содан кейін деректерін өшіріңіз.", bad: true },
};

/** Сообщение после действия: его код приходит в адресе, ?saqtaldy=1. */
export function Saved({ code }: { code: string | string[] | undefined }) {
  const note = typeof code === "string" ? NOTES[code] : undefined;
  if (!note) return null;
  return (
    <p role={note.bad ? "alert" : "status"} className={`mb-6 rounded-md px-4 py-3 font-semibold text-white ${note.bad ? "bg-al" : "bg-jasyl"}`}>{note.text}</p>
  );
}
