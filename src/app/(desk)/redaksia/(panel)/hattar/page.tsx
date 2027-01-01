import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LettersView } from "@/components/desk/LettersView";
import { pageFrom } from "@/components/news/Pager";
import { DeskLettersDemo } from "@/demo/Desk";
import { DEMO } from "@/lib/demo";
import { isEditor } from "@/server/auth/permissions";
import { requireUser } from "@/server/auth/session";
import { LETTERS_PAGE, listLetters } from "@/server/letters";

export const metadata: Metadata = { title: "Хаттар" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function LettersPage({ searchParams }: Props) {
  const user = await requireUser();
  if (!isEditor(user)) notFound();
  if (DEMO) return <DeskLettersDemo />;
  const page = pageFrom((await searchParams).bet);
  const found = await listLetters(user, page);
  return <LettersView letters={found.slice(0, LETTERS_PAGE)} page={page} hasNext={found.length > LETTERS_PAGE} />;
}
