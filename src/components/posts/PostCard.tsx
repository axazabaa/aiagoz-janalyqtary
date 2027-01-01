import Image from "next/image";
import Link from "@/components/Link";
import { getPostText, timeLeft } from "@/i18n/posts";
import type { PostCard as Card } from "@/lib/post-card";
import { postLinks } from "@/lib/post-links";
import { formatPrice, postRubricName } from "@/lib/post-rubrics";
import type { Locale } from "@/lib/time";

export function PostCard({ post, locale, now }: { post: Card; locale: Locale; now: Date }) {
  const t = getPostText(locale);
  const price = formatPrice(post, locale);
  const photo = post.photos[0];
  return (
    <article className="h-full">
      <Link href={postLinks(locale).open(post.number)} className="story flex h-full flex-col overflow-hidden rounded-md bg-white ring-1 ring-line transition-shadow hover:shadow-[0_8px_24px_rgb(26_47_120/0.16)]">
        {photo ? (
          <span className="relative block aspect-[4/3] bg-aspan">
            <Image src={photo.path} alt="" fill sizes="(min-width: 1024px) 290px, (min-width: 640px) 45vw, 100vw" className="object-cover" />
            {post.photos.length > 1 && <span className="absolute right-2 bottom-2 rounded bg-kok-deep/85 px-2 py-0.5 text-sm font-semibold text-white">{post.photos.length}</span>}
          </span>
        ) : (
          <span className="flex aspect-[4/3] items-end overflow-hidden bg-aspan p-4 font-serif text-lg leading-snug text-kok italic">
            <span className="line-clamp-5">{post.text}</span>
          </span>
        )}
        <span className="flex flex-1 flex-col p-4">
          <span className="flex items-baseline justify-between gap-2 text-[0.9375rem]">
            <span className="font-bold text-al">{postRubricName(post.rubric, locale)}</span>
            {post.isSample && <span className="text-soft">{t.sample}</span>}
          </span>
          <span className="head story-title mt-1 block text-[1.3125rem]">{post.title}</span>
          {price && <span className="mt-1.5 block text-lg font-bold text-jasyl">{price}</span>}
          <span className="mt-auto flex flex-wrap justify-between gap-x-3 pt-3 text-[0.9375rem] text-soft">
            <span>{post.place}</span>
            {!post.isSample && <span>{timeLeft(post.expiresAt, now, t)}</span>}
          </span>
        </span>
      </Link>
    </article>
  );
}

export const PostGrid = ({ posts, locale, now }: { posts: Card[]; locale: Locale; now: Date }) => (
  <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
    {posts.map((post) => (
      <li key={post.number}>
        <PostCard post={post} locale={locale} now={now} />
      </li>
    ))}
  </ul>
);
