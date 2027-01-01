/** Поиск в панели: обычная форма, адрес с запросом можно переслать коллеге. */
export function DeskSearch({ query, hidden = {}, placeholder }: { query: string; hidden?: Record<string, string | undefined>; placeholder: string }) {
  return (
    <form role="search" className="mt-4 flex max-w-xl gap-2.5">
      {Object.entries(hidden).map(([name, value]) => value && <input key={name} type="hidden" name={name} value={value} />)}
      <input type="search" name="q" defaultValue={query} maxLength={80} aria-label={placeholder} placeholder={placeholder} className="field" />
      <button type="submit" className="button button-quiet bg-white!">Табу</button>
    </form>
  );
}
