/** Сообщение после сохранения: приходит из адреса ?saqtaldy=1. */
export function Saved({ show, children = "Сақталды." }: { show: boolean; children?: string }) {
  if (!show) return null;
  return (
    <p role="status" className="mb-6 rounded-md bg-jasyl px-4 py-3 font-semibold text-white">{children}</p>
  );
}
