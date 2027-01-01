"use client";

import type { ReactNode } from "react";
import Link from "@/components/Link";
import { DeskNav } from "@/components/desk/DeskNav";
import { LettersView } from "@/components/desk/LettersView";
import { OrdersView } from "@/components/desk/OrdersView";
import { type DeskPost, DeskPostView, type DeskRow, DeskPostsView, tabFrom } from "@/components/desk/PostsView";
import { isLive } from "@/lib/post-flow";
import { dayOf } from "@/lib/time";
import type { Post } from "@/server/db/schema-posts";
import { authorLink, Waiting } from "./Cabinet";
import { needsEditor } from "./flow";
import { useDemo, useNow, useQuery } from "./hooks";
import type { Data } from "./store";
import { TO_AUTHOR } from "./text";

/** Внутри этой рамки кнопки работают по-настоящему, остальные формы панели только показывают. */
const Live = ({ children }: { children: ReactNode }) => <div data-live>{children}</div>;

const waitingOrder = (status: string) => status === "claimed" || status === "refund_due";

export function NavDemo({ items }: { items: { href: string; label: string; count?: number }[] }) {
  const data = useDemo();
  const counts: Record<string, number> = data
    ? {
        "/redaksia/jazbalar": data.posts.filter((post) => needsEditor(data, post)).length,
        "/redaksia/tolemder": data.orders.filter((order) => waitingOrder(order.status)).length,
        "/redaksia/hattar": data.letters.filter((letter) => !letter.doneAt).length,
      }
    : {};
  return <DeskNav items={items.map((item) => ({ ...item, count: counts[item.href] }))} />;
}

const rowOf = (data: Data, post: Post): DeskRow => ({
  post,
  photo: data.photos.find((photo) => photo.postId === post.id)?.path ?? null,
  reports: data.reports.filter((report) => report.postId === post.id && !report.resolvedAt).length,
});

const fits = ({ post }: DeskRow, query: string) =>
  [post.title, post.text, post.contactName, post.contactPhone ?? "", String(post.number)].some((value) => value.toLowerCase().includes(query.toLowerCase()));

export function DeskPostsDemo({ samples }: { samples: DeskRow[] }) {
  const data = useDemo();
  const params = useQuery();
  const now = useNow();
  if (!data || !params) return <Waiting />;
  const code = params.get("saqtaldy") ?? undefined;

  const number = Number(params.get("jazba"));
  const post = data.posts.find((item) => item.number === number);
  if (post) {
    const own = { postId: post.id };
    const of = <T extends { postId: string }>(rows: T[]) => rows.filter((row) => row.postId === own.postId);
    return (
      <Live>
        {code === "1" && post.readerId === data.me && (
          <p className="mb-6 flex flex-wrap items-center justify-between gap-x-8 gap-y-2 bg-[#fff1cc] px-5 py-4">
            {TO_AUTHOR.text} <Link href={authorLink(post.number)} className="button">{TO_AUTHOR.open}</Link>
          </p>
        )}
        <DeskPostView
          key={post.updatedAt.getTime()}
          code={code}
          data={{
            post,
            reader: data.readers.find((reader) => reader.id === post.readerId) ?? null,
            photos: of(data.photos),
            messages: of(data.messages),
            checks: of(data.checks).reverse(),
            reports: of(data.reports).filter((report) => !report.resolvedAt),
            orders: of(data.orders).reverse(),
          }}
        />
      </Live>
    );
  }

  const query = (params.get("q") ?? "").trim().slice(0, 60);
  const view = tabFrom(params.get("kui"), query);
  const own = data.posts.map((item) => rowOf(data, item));
  const rows = (view === "review" ? own.filter((row) => needsEditor(data, row.post)) : [...own, ...(data.samples ? samples : [])].filter((row) => view === "all" || isLive(row.post, now)))
    .filter((row) => fits(row, query))
    .sort((a, b) => (view === "review" ? 1 : -1) * (a.post.updatedAt.getTime() - b.post.updatedAt.getTime()));
  return (
    <Live>
      <DeskPostsView rows={rows} view={view} query={query} page={1} hasNext={false} code={number ? "gone" : code} />
    </Live>
  );
}

/** Образец из ленты. Его страница собрана заранее, решение по нему не сохраняется. */
export const DeskSampleDemo = ({ data }: { data: DeskPost }) => <Live><DeskPostView data={data} /></Live>;

export function DeskOrdersDemo() {
  const data = useDemo();
  const params = useQuery();
  const now = useNow();
  if (!data || !params || !now.getTime()) return <Waiting />;
  const month = dayOf(now).slice(0, 7);
  const paid = data.orders.filter((order) => order.status === "paid" && order.paidAt);
  const sum = (rows: typeof paid) => rows.reduce((total, order) => total + order.amount, 0);
  const rows = data.orders
    .map((order) => {
      const post = data.posts.find((item) => item.id === order.postId);
      const late = order.status === "waiting" && order.expiresAt < now;
      return { order: late ? { ...order, status: "expired" as const } : order, number: post?.number ?? 0, title: post?.title ?? "" };
    })
    .sort((a, b) => Number(waitingOrder(b.order.status)) - Number(waitingOrder(a.order.status)) || b.order.createdAt.getTime() - a.order.createdAt.getTime());
  return (
    <Live>
      <OrdersView rows={rows} money={{ total: sum(paid), month: sum(paid.filter((order) => order.paidAt && dayOf(order.paidAt).startsWith(month))), count: paid.length }} page={1} hasNext={false} code={params.get("saqtaldy") ?? undefined} />
    </Live>
  );
}

export function DeskLettersDemo() {
  const data = useDemo();
  if (!data) return <Waiting />;
  const letters = [...data.letters].sort((a, b) => Number(Boolean(a.doneAt)) - Number(Boolean(b.doneAt)) || b.createdAt.getTime() - a.createdAt.getTime());
  return <Live><LettersView letters={letters} page={1} hasNext={false} /></Live>;
}
