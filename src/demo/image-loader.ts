/** Уменьшенные копии снимков готовит scripts/demo.mjs: имя.webp → имя-384.webp. Ширины те же, что в next.config.ts. */
export default function loader({ src, width }: { src: string; width: number }): string {
  return `${process.env.NEXT_PUBLIC_BASE ?? ""}${src.replace(/\.webp$/, `-${width}.webp`)}`;
}
