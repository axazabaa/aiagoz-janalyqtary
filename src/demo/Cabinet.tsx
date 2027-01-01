"use client";

import Link from "@/components/Link";
import { CabinetView, MyPostView, PaymentView } from "@/components/posts/views";
import { EditPostView, LoginView, NewPostView } from "@/components/posts/WriteViews";
import { postLinks } from "@/lib/post-links";
import { findPostRubric } from "@/lib/post-rubrics";
import type { Locale } from "@/lib/time";
import { PRICES } from "./flow";
import { useDemo, useNow, useQuery } from "./hooks";
import { readerOf } from "./store";
import { ROLE } from "./text";

const METHODS = { halyk: true, kaspi: true, test: true };

/** Место под страницу, пока она не ожила: подвал не прыгает. */
export const Waiting = () => <div className="min-h-[60vh]" aria-busy="true" />;

function RoleHint({ text, href, locale }: { text: string; href: string; locale: Locale }) {
  return (
    <div className="mb-7 flex flex-wrap items-center justify-between gap-x-8 gap-y-3 bg-[#fff1cc] px-5 py-4">
      <p className="max-w-[62ch]">{text}</p>
      <Link href={href} className="button">{ROLE[locale].open}</Link>
    </div>
  );
}

/** Кабинет в одной странице: что показать, видно по адресу. Ссылки собирает lib/post-links.ts. */
export function CabinetDemo({ locale }: { locale: Locale }) {
  const data = useDemo();
  const query = useQuery();
  const now = useNow();
  if (!data || !query || !now.getTime()) return <Waiting />;
  const reader = readerOf(data);
  if (!reader) return <LoginView locale={locale} next={query.get("next") ?? `/${locale}/kabinet`} />;

  const mine = data.posts.filter((post) => post.readerId === reader.id);
  const order = data.orders.find((item) => item.id === query.get("tolem"));
  const number = Number(query.get("jazba") ?? query.get("tuzetu"));
  const post = mine.find((item) => (order ? item.id === order.postId : item.number === number));
  const photosOf = (id: string) => data.photos.filter((photo) => photo.postId === id);

  if (post && order) {
    const late = order.status === "waiting" && order.expiresAt < now;
    return (
      <>
        {order.status === "claimed" && <RoleHint text={ROLE[locale].payment} href="/redaksia/tolemder" locale={locale} />}
        <PaymentView order={late ? { ...order, status: "expired" } : order} post={post} term={PRICES.find((price) => price.term === order.term)} locale={locale} />
      </>
    );
  }
  if (post && query.has("tuzetu") && post.status !== "rejected" && post.status !== "removed") {
    return <EditPostView post={post} photos={photosOf(post.id)} reader={reader} locale={locale} />;
  }
  if (post) {
    return (
      <>
        {(post.status === "in_review" || post.askedAt) && <RoleHint text={ROLE[locale].review} href={`/redaksia/jazbalar?jazba=${post.number}`} locale={locale} />}
        <MyPostView
          post={post}
          photos={photosOf(post.id)}
          messages={data.messages.filter((message) => message.postId === post.id)}
          orders={data.orders.filter((item) => item.postId === post.id).reverse()}
          prices={PRICES}
          methods={METHODS}
          locale={locale}
          now={now}
        />
      </>
    );
  }
  const rows = [...mine].sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime()).map((item) => ({ post: item, photo: photosOf(item.id)[0]?.path ?? null }));
  return <CabinetView reader={reader} rows={rows} locale={locale} now={now} />;
}

export function NewPostDemo({ locale }: { locale: Locale }) {
  const data = useDemo();
  const query = useQuery();
  if (!data || !query) return <Waiting />;
  return <NewPostView reader={readerOf(data)} rubric={findPostRubric(query.get("aidar") ?? "") ?? findPostRubric("satu")!} locale={locale} />;
}

/** Ссылка из панели обратно к автору: видна, когда объявление завёл сам посетитель. */
export const authorLink = (number: number) => postLinks("kk").mine(number);
