import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DeskPostsView, tabFrom } from "@/components/desk/PostsView";
import { pageFrom } from "@/components/news/Pager";
import { DeskPostsDemo } from "@/demo/Desk";
import { DEMO } from "@/lib/demo";
import { isEditor } from "@/server/auth/permissions";
import { requireUser } from "@/server/auth/session";
import { DESK_PAGE, listPostsForDesk } from "@/server/posts/posts";

export const metadata: Metadata = { title: "Жазбалар" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function DeskPostsPage({ searchParams }: Props) {
  const user = await requireUser();
  if (!isEditor(user)) notFound();
  if (DEMO) return <DeskPostsDemo samples={(await listPostsForDesk(user, "all")).filter((row) => row.post.isSample)} />;
  const { kui, saqtaldy, q, bet } = await searchParams;
  const query = typeof q === "string" ? q.trim().slice(0, 60) : "";
  const view = tabFrom(kui, query);
  const page = pageFrom(bet);
  const found = await listPostsForDesk(user, view, { query, page });
  return <DeskPostsView rows={found.slice(0, DESK_PAGE)} view={view} query={query} page={page} hasNext={found.length > DESK_PAGE} code={saqtaldy} />;
}
