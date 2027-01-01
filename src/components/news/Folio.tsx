import type { ReactNode } from "react";
import Link from "@/components/Link";

type Props = {
  title: string;
  href?: string;
  /** Правая часть линейки: ссылка «Все», номер и дата. */
  aside?: ReactNode;
  as?: "h1" | "h2";
  className?: string;
};

export function Folio({ title, href, aside, as: Heading = "h2", className = "" }: Props) {
  return (
    <div className={`folio ${className}`}>
      <Heading className="folio-title text-al">
        {href ? (
          <Link href={href} className="hover:underline decoration-2 underline-offset-4">
            {title}
          </Link>
        ) : (
          title
        )}
      </Heading>
      <span className="folio-slash" aria-hidden />
      {aside && <div className="folio-aside ml-auto text-right text-kok">{aside}</div>}
    </div>
  );
}
