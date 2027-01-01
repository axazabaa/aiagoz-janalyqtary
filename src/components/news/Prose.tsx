import { Fragment, type ReactNode } from "react";
import Link from "@/components/Link";
import { type Inline, parseBody } from "@/lib/richtext";
import { Gallery } from "./Gallery";

const LINK = "text-kok underline underline-offset-4 hover:text-al";

const inline = (content: Inline[]) =>
  content.map((part, i) => {
    if (part.href?.startsWith("/")) return <Link key={i} href={part.href} className={LINK}>{part.text}</Link>;
    if (part.href) return <a key={i} href={part.href} target="_blank" rel="noopener noreferrer" className={LINK}>{part.text}</a>;
    return part.strong ? <strong key={i}>{part.text}</strong> : <Fragment key={i}>{part.text}</Fragment>;
  });

/** insert – врезка (реклама) после третьего блока, но не сразу после подзаголовка. */
export function Prose({ body, insert, labels }: { body: string; insert?: ReactNode; labels: Parameters<typeof Gallery>[0]["labels"] }) {
  const blocks = parseBody(body);
  let at = Math.min(3, blocks.length);
  if (blocks[at - 1]?.type === "heading") at += 1;

  return (
    <div className="prose-news break-words">
      {blocks.map((block, i) => (
        <Fragment key={i}>
          {i === at && insert}
          {block.type === "paragraph" && <p>{inline(block.content)}</p>}
          {block.type === "heading" && <h2>{block.text}</h2>}
          {block.type === "photos" && <div className="py-3 sm:-mx-6"><Gallery photos={block.photos} labels={labels} /></div>}
          {block.type === "list" && (
            <ul>
              {block.items.map((item, n) => (
                <li key={n}>{inline(item)}</li>
              ))}
            </ul>
          )}
          {block.type === "quote" && (
            <figure className="py-3 sm:-mx-6">
              <blockquote className="text-[1.3em] leading-[1.38] font-semibold text-jasyl italic">
                «{inline(block.content)}»
              </blockquote>
              {block.by && <figcaption className="mt-3 font-sans text-base text-soft">{block.by}</figcaption>}
            </figure>
          )}
          {block.type === "table" && (
            <div className="overflow-x-auto font-sans text-[1.0625rem] leading-snug" tabIndex={0} role="region" aria-label={block.head.join(", ")}>
              <table className="w-full border-collapse text-left tabular-nums">
                <thead>
                  <tr className="border-b-2 border-ink">
                    {block.head.map((cell, n) => (
                      <th key={n} scope="col" className="py-2 pr-4 font-bold last:pr-0">{cell}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((row, line) => (
                    <tr key={line} className="border-b border-line">
                      {row.map((cell, n) => (
                        <td key={n} className="py-2.5 pr-4 align-top last:pr-0">{cell}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Fragment>
      ))}
      {blocks.length <= at && insert}
    </div>
  );
}
