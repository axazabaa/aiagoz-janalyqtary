import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DeskPostView } from "@/components/desk/PostsView";
import { DeskSampleDemo } from "@/demo/Desk";
import { DEMO } from "@/lib/demo";
import { isEditor } from "@/server/auth/permissions";
import { requireUser } from "@/server/auth/session";
import { getPostForDesk } from "@/server/posts/posts";

export const metadata: Metadata = { title: "Жазба" };

type Props = { params: Promise<{ number: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function DeskPostPage({ params, searchParams }: Props) {
  const user = await requireUser();
  const { number } = await params;
  if (!isEditor(user) || !/^\d{1,9}$/.test(number)) notFound();
  const data = await getPostForDesk(user, Number(number));
  if (!data) notFound();
  if (DEMO) return <DeskSampleDemo data={data} />;
  return <DeskPostView data={data} code={(await searchParams).saqtaldy} />;
}
