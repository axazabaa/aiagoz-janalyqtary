import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { orderAction } from "@/app/(desk)/redaksia/post-actions";
import { ConfirmForm } from "@/components/desk/ConfirmForm";
import { Submit } from "@/components/desk/fields";
import { PAGER } from "@/components/desk/labels";
import { Saved } from "@/components/desk/Saved";
import { Pager, pageFrom } from "@/components/news/Pager";
import { getPostText } from "@/i18n/posts";
import { formatMoment } from "@/lib/time";
import { isEditor } from "@/server/auth/permissions";
import { requireUser } from "@/server/auth/session";
import type { Order } from "@/server/db/schema-posts";
import { listOrders, ORDERS_PAGE, revenue } from "@/server/payments/orders";

export const metadata: Metadata = { title: "Төлемдер" };

const STATUS: Record<Order["status"], { label: string; tone: string }> = {
  waiting: { label: "Төлем күтіп тұр", tone: "bg-[#e4e8ec]" },
  claimed: { label: "Тексеру керек", tone: "bg-al text-white" },
  paid: { label: "Төленді", tone: "bg-[#d5efe2]" },
  expired: { label: "Мерзімі бітті", tone: "bg-[#e4e8ec]" },
  cancelled: { label: "Расталмады", tone: "bg-[#e4e8ec]" },
  refund_due: { label: "Ақшаны қайтару керек", tone: "bg-al text-white" },
  refunded: { label: "Қайтарылды", tone: "bg-[#fff1cc]" },
};

const Act = ({ id, action, children }: { id: string; action: string; children: string }) => (
  <form action={orderAction}>
    <input type="hidden" name="id" value={id} />
    <input type="hidden" name="action" value={action} />
    <Submit className="min-h-11 rounded-md px-3 font-semibold text-kok ring-2 ring-kok ring-inset hover:bg-aspan">{children}</Submit>
  </form>
);

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function OrdersPage({ searchParams }: Props) {
  const user = await requireUser();
  if (!isEditor(user)) notFound();
  const { saqtaldy, bet } = await searchParams;
  const page = pageFrom(bet);
  const [found, money] = await Promise.all([listOrders(user, page), revenue(user)]);
  const rows = found.slice(0, ORDERS_PAGE);
  const t = getPostText("kk");

  return (
    <>
      <Saved code={saqtaldy} />
      <h1 className="head text-[2.25rem]">Төлемдер</h1>
      <dl className="mt-5 flex flex-wrap gap-x-12 gap-y-4 bg-white p-5 sm:p-7">
        <div><dt className="text-soft">Осы айда</dt><dd className="head text-[2rem] text-jasyl">{t.tenge(money.month)}</dd></div>
        <div><dt className="text-soft">Барлығы</dt><dd className="head text-[2rem]">{t.tenge(money.total)}</dd></div>
        <div><dt className="text-soft">Төленген шот</dt><dd className="head text-[2rem]">{money.count}</dd></div>
      </dl>
      {rows.length === 0 ? (
        <p className="mt-8 text-lg">Төлем әлі болған жоқ.</p>
      ) : (
        <ul className="mt-5 divide-y divide-line bg-white">
          {rows.map(({ order, number, title }) => {
            const asked = order.status === "claimed";
            const late = order.method === "kaspi" && (order.status === "waiting" || order.status === "expired");
            return (
              <li key={order.id} className="grid gap-x-6 gap-y-2 px-4 py-4 sm:px-5 lg:grid-cols-[8rem_1fr_auto_auto] lg:items-center">
                <span className="head text-[1.375rem]">{t.tenge(order.amount)}</span>
                <span>
                  <Link href={`/redaksia/jazbalar/${number}`} className="font-bold hover:underline">№ {number}, {title}</Link>
                  <span className="block text-[0.9375rem] text-soft">
                    {order.method === "halyk" ? "Halyk QR" : "Kaspi сілтемесі"}, {order.hours} сағат, {formatMoment(order.createdAt, "kk")}, шот {order.invoice}
                    {order.isTest && ", сынақ төлемі"}
                  </span>
                  {order.note && <span className="mt-1 block rounded bg-[#fff1cc] px-3 py-1.5">{order.note} Банк кабинетінен тексеріңіз.</span>}
                </span>
                <span className={`w-fit rounded px-2.5 py-1 text-[0.9375rem] font-semibold ${STATUS[order.status].tone}`}>{STATUS[order.status].label}</span>
                <span className="flex flex-wrap gap-2">
                  {(asked || late) && <Act id={order.id} action="confirm">Ақша келді</Act>}
                  {asked && <Act id={order.id} action="decline">Келген жоқ</Act>}
                  {!order.isTest && (order.status === "refund_due" || order.status === "paid") && (
                    <ConfirmForm
                      action={orderAction}
                      fields={{ id: order.id, action: "refund" }}
                      label={order.method === "halyk" ? "Банк арқылы қайтару" : "Қайтардым деп белгілеу"}
                      question={order.status === "paid" ? `${t.tenge(order.amount)} қайтарылады, осы төлем берген мерзім жазбадан алынады.` : `${t.tenge(order.amount)} қайтарылады.`}
                      sure="Иә, қайтару"
                    />
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <Pager page={page} hasNext={found.length > ORDERS_PAGE} path="/redaksia/tolemder" labels={PAGER} />
    </>
  );
}
