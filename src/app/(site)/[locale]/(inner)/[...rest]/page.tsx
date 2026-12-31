import { notFound } from "next/navigation";

/** Любой незнакомый адрес получает страницу 404 в оформлении сайта. */
export default function UnknownPage() {
  notFound();
}
