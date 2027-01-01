import { formatDay } from "@/lib/time";
import type { DayStat } from "@/server/stats";

/** Верх шкалы – круглое число: 1, 2 или 5 с нулями. */
function roundTop(value: number): number {
  const step = 10 ** Math.floor(Math.log10(Math.max(value, 1)));
  return [1, 2, 5, 10].map((n) => n * step).find((n) => n >= value) ?? value;
}

/** Посетители по дням. Числа видны при наведении, все вместе – в таблице под графиком. */
export function VisitChart({ days }: { days: DayStat[] }) {
  const best = Math.max(...days.map((day) => day.visitors));
  const top = Math.max(roundTop(best), 2);
  const bestAt = days.findIndex((day) => day.visitors === best);
  const ticks = [top, top / 2, 0];

  return (
    <figure>
      <figcaption className="font-bold">Күніне қанша адам кірді</figcaption>
      <div className="mt-5 grid grid-cols-[auto_1fr] gap-x-3 text-sm text-soft">
        <div aria-hidden className="relative h-56 w-10 text-right tabular-nums">
          {ticks.map((tick) => (
            <span key={tick} className="absolute right-0 -translate-y-1/2" style={{ top: `${100 - (tick / top) * 100}%` }}>{tick.toLocaleString("ru-RU")}</span>
          ))}
        </div>
        <div className="relative h-56">
          {ticks.map((tick) => (
            <span key={tick} aria-hidden className="absolute inset-x-0 h-px bg-line" style={{ top: `${100 - (tick / top) * 100}%` }} />
          ))}
          <div className="absolute inset-0 flex">
            {days.map((day, i) => (
              <div key={day.day} className="group relative flex h-full min-w-0 flex-1 items-end justify-center px-px hover:bg-aspan/70">
                <span className="w-full max-w-6 rounded-t-[4px] bg-kok group-hover:bg-[#2f63c0]" style={{ height: `${(day.visitors / top) * 100}%` }} />
                {i === bestAt && best > 0 && (
                  <span aria-hidden className="absolute text-ink tabular-nums group-hover:hidden" style={{ bottom: `calc(${(best / top) * 100}% + 0.25rem)` }}>{best.toLocaleString("ru-RU")}</span>
                )}
                <span className={`pointer-events-none absolute bottom-full z-10 mb-1 hidden rounded-md bg-ink px-3 py-2 whitespace-nowrap text-white group-hover:block ${i < 4 ? "left-0" : i > days.length - 5 ? "right-0" : ""}`}>
                  <b className="block text-base">{day.visitors.toLocaleString("ru-RU")} адам</b>
                  {formatDay(day.day, "kk")}, {day.views.toLocaleString("ru-RU")} бет ашылды
                </span>
              </div>
            ))}
          </div>
        </div>
        <span />
        <div aria-hidden className="relative mt-2 h-5">
          {days.map((day, i) =>
            (days.length - 1 - i) % 7 === 0 ? (
              <span key={day.day} className={`absolute whitespace-nowrap ${i === days.length - 1 ? "right-0" : "-translate-x-1/2"}`} style={i === days.length - 1 ? undefined : { left: `${((i + 0.5) / days.length) * 100}%` }}>
                {formatDay(day.day, "kk")}
              </span>
            ) : null,
          )}
        </div>
      </div>
      <details className="mt-4">
        <summary className="w-fit cursor-pointer font-semibold text-kok underline underline-offset-4">Кесте түрінде көру</summary>
        <div className="mt-3 max-h-80 overflow-y-auto" tabIndex={0} role="region" aria-label="Күндер бойынша кесте">
          <table className="w-full max-w-md text-left tabular-nums">
            <thead>
              <tr className="border-b-2 border-ink">
                <th scope="col" className="py-1.5">Күні</th>
                <th scope="col" className="py-1.5 text-right">Адам</th>
                <th scope="col" className="py-1.5 text-right">Бет</th>
              </tr>
            </thead>
            <tbody>
              {[...days].reverse().map((day) => (
                <tr key={day.day} className="border-b border-line">
                  <th scope="row" className="py-1.5 font-normal">{formatDay(day.day, "kk")}</th>
                  <td className="py-1.5 text-right">{day.visitors}</td>
                  <td className="py-1.5 text-right">{day.views}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
