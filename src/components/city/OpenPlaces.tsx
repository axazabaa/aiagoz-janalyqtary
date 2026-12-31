import { type Dictionary, getDictionary } from "@/i18n/dictionary";
import { type OpenState, openState } from "@/lib/hours";
import type { Locale, LocalNow } from "@/lib/time";
import type { Place } from "@/server/db/schema";

export const isOpen = (state: OpenState) => state.state === "open" || state.state === "always";

export function openLabel(state: OpenState, d: Dictionary): string {
  switch (state.state) {
    case "open":
      return d.openUntil(state.until);
    case "always":
      return d.openAlways;
    case "closed":
      return state.opensAt ? d.opensAt(state.opensAt) : d.closed;
    default:
      return d.hoursUnknown;
  }
}

/** Короткий список на главной: сначала те, кто открыт прямо сейчас. */
export function OpenPlaces({ places, locale, now, limit }: { places: Place[]; locale: Locale; now: LocalNow; limit: number }) {
  const d = getDictionary(locale);
  const rows = places
    .map((place) => ({ place, state: openState(place.hours, now) }))
    .sort((a, b) => Number(isOpen(b.state)) - Number(isOpen(a.state)))
    .slice(0, limit);

  return (
    <ul className="mt-2 grid gap-x-10 sm:grid-cols-2">
      {rows.map(({ place, state }) => (
        <li key={place.id} className="border-b border-line py-4">
          <p className="flex items-baseline justify-between gap-3">
            <span className="text-lg font-bold">{place.name}</span>
            <span className="text-[0.9375rem] text-soft">{locale === "ru" ? place.typeRu : place.typeKk}</span>
          </p>
          <p className="text-soft">{locale === "ru" ? place.addressRu : place.addressKk}</p>
          <p className={isOpen(state) ? "font-semibold text-jasyl" : "text-soft"}>{openLabel(state, d)}</p>
        </li>
      ))}
    </ul>
  );
}
