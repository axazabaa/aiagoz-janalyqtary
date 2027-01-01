import Link from "@/components/Link";
import { Folio } from "@/components/news/Folio";
import { type Dictionary, getDictionary } from "@/i18n/dictionary";
import { openState } from "@/lib/hours";
import { PRAYERS, type PrayerDay } from "@/lib/prayer-next";
import { formatDay, type Locale, localNow, type LocalNow } from "@/lib/time";
import type { Place } from "@/server/db/schema";
import { isOpen, openLabel } from "./OpenPlaces";
import { PrayerStrip } from "./PrayerStrip";

function PlaceRow({ place, locale, now, d }: { place: Place; locale: Locale; now: LocalNow; d: Dictionary }) {
  const state = openState(place.hours, now);
  const type = locale === "ru" ? place.typeRu : place.typeKk;
  const action = "inline-flex min-h-11 items-center font-bold text-kok underline underline-offset-4 hover:text-al";
  return (
    <li className="grid gap-x-8 gap-y-1 border-b border-line py-4 sm:grid-cols-[1fr_auto] sm:items-center">
      <div>
        <h3 className="flex flex-wrap items-baseline gap-x-3">
          <span className="head text-[1.5rem]">{place.name}</span>
          {type && <span className="text-soft">{type}</span>}
        </h3>
        <p>{locale === "ru" ? place.addressRu : place.addressKk}</p>
        {place.kind === "food" && (
          <p className={isOpen(state) ? "font-semibold text-jasyl" : "text-soft"}>{openLabel(state, d)}</p>
        )}
      </div>
      <p className="flex gap-x-6">
        {place.phone && (
          <a href={`tel:${place.phone}`} className={action} aria-label={`${d.call}: ${place.name}`}>{d.call}</a>
        )}
        {place.lat !== null && place.lng !== null && (
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${place.lat.toFixed(5)},${place.lng.toFixed(5)}`}
            target="_blank"
            rel="noopener noreferrer"
            className={action}
            aria-label={`${d.map}: ${place.name}`}
          >
            {d.map}
          </a>
        )}
      </p>
    </li>
  );
}

type DirectoryProps = { places: Place[]; week: PrayerDay[]; onlyOpen: boolean; locale: Locale; moment: Date };

/** Справочник целиком. moment – «сейчас»: от него зависят и намаз, и открытые кафе. */
export function DirectoryView({ places, week, onlyOpen, locale, moment }: DirectoryProps) {
  const d = getDictionary(locale);
  const now = localNow(moment);
  const [today, tomorrow] = week;
  return (
    <>
      <h1 className="head text-[clamp(2.125rem,1.4rem+3vw,3.25rem)]">{d.directoryTitle}</h1>
      {today && (
        <section id="namaz" className="mt-8">
          <PrayerStrip locale={locale} today={today} tomorrow={tomorrow ?? null} renderedAt={moment.getTime()} />
          <PrayerWeek week={week} today={now.date} locale={locale} />
        </section>
      )}
      <Places places={places} onlyOpen={onlyOpen} locale={locale} now={now} />
      <p className="mt-8 max-w-[62ch] text-[0.9375rem] text-soft">{d.directorySource}</p>
    </>
  );
}

/** Кафе и мечети. onlyOpen – только то, что открыто прямо сейчас. */
function Places({ places, onlyOpen, locale, now }: { places: Place[]; onlyOpen: boolean; locale: Locale; now: LocalNow }) {
  const d = getDictionary(locale);
  const food = places.filter((place) => place.kind === "food" && (!onlyOpen || isOpen(openState(place.hours, now))));
  const mosques = places.filter((place) => place.kind === "mosque");
  return (
    <div className="mt-14 grid items-start gap-x-14 gap-y-12 lg:grid-cols-[3fr_2fr]">
      <section>
        <Folio
          title={d.food}
          aside={
            <Link href={`/${locale}/anyqtamalyq${onlyOpen ? "" : "?ashyq=1"}`} scroll={false} className="underline underline-offset-4">
              {onlyOpen ? d.allPlaces : d.onlyOpen}
            </Link>
          }
        />
        {food.length > 0 ? (
          <ul>
            {food.map((place) => (
              <PlaceRow key={place.id} place={place} locale={locale} now={now} d={d} />
            ))}
          </ul>
        ) : (
          <p className="mt-5 text-lg">{d.noneOpen}</p>
        )}
      </section>
      <section>
        <Folio title={d.mosques} />
        <ul>
          {mosques.map((place) => (
            <PlaceRow key={place.id} place={place} locale={locale} now={now} d={d} />
          ))}
        </ul>
      </section>
    </div>
  );
}

/** Время намаза на неделю вперёд. */
function PrayerWeek({ week, today, locale }: { week: PrayerDay[]; today: string; locale: Locale }) {
  const d = getDictionary(locale);
  return (
    <>
      <div className="mt-6 overflow-x-auto" tabIndex={0} role="region" aria-label={d.prayerWeek}>
        <table className="w-full text-left text-[0.875rem] tabular-nums sm:text-base [&_td]:pr-2 [&_th]:pr-2 sm:[&_td]:pr-4 sm:[&_th]:pr-4">
          <caption className="pb-2 text-left font-bold">{d.prayerWeek}</caption>
          <thead>
            <tr className="border-b-2 border-ink">
              <th scope="col" className="py-2">{d.date}</th>
              {PRAYERS.map((prayer) => (
                <th key={prayer} scope="col" className="py-2">{d.prayerNames[prayer]}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {week.map((day) => (
              <tr key={day.date} className={`border-b border-line ${day.date === today ? "font-bold" : ""}`}>
                <th scope="row" className="py-2 font-[inherit]">
                  {day.date === today ? d.today : formatDay(day.date, locale)}
                </th>
                {PRAYERS.map((prayer) => (
                  <td key={prayer} className="py-2">{day.times[prayer]}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-[0.9375rem] text-soft">{d.prayerSource}</p>
    </>
  );
}
