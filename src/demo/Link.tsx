import type { AnchorHTMLAttributes } from "react";
import { staticAddress } from "./address";

type Props = AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; scroll?: boolean; prefetch?: boolean; replace?: boolean };

/** Обычная ссылка. Сборка показательной версии ставит её вместо next/link: страницы готовы, сервер не нужен. */
export default function Link({ href, scroll: _scroll, prefetch: _prefetch, replace: _replace, ...rest }: Props) {
  return <a href={staticAddress(href)} {...rest} />;
}
