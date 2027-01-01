import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { OrdersView } from "@/components/desk/OrdersView";
import { pageFrom } from "@/components/news/Pager";
import { DeskOrdersDemo } from "@/demo/Desk";
import { DEMO } from "@/lib/demo";
import { isEditor } from "@/server/auth/permissions";
import { requireUser } from "@/server/auth/session";
import { listOrders, ORDERS_PAGE, revenue } from "@/server/payments/orders";

export const metadata: Metadata = { title: "Төлемдер" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function OrdersPage({ searchParams }: Props) {
  const user = await requireUser();
  if (!isEditor(user)) notFound();
  if (DEMO) return <DeskOrdersDemo />;
  const { saqtaldy, bet } = await searchParams;
  const page = pageFrom(bet);
  const [found, money] = await Promise.all([listOrders(user, page), revenue(user)]);
  return <OrdersView rows={found.slice(0, ORDERS_PAGE)} money={money} page={page} hasNext={found.length > ORDERS_PAGE} code={saqtaldy} />;
}
