/** Возврат после входа – только на страницы этого же сайта. «//» и «..» могли бы увести на чужой. */
export const safeNext = (value: unknown, fallback: string): string =>
  typeof value === "string" && !value.includes("//") && !value.includes("..") && /^\/(kk|ru)(\/[\w./-]*)?(\?[\w=&%-]*)?$/.test(value)
    ? value
    : fallback;
