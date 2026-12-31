import type { PostText } from "@/i18n/posts";
import type { Post } from "@/server/db/schema-posts";
import { isLive } from "@/server/posts/flow";

const TONE = {
  needs_author: "bg-al text-white",
  in_review: "bg-[#fff1cc]",
  awaiting_payment: "bg-kok text-white",
  published: "bg-[#d5efe2]",
  expired: "bg-[#e4e8ec]",
  rejected: "bg-[#e4e8ec]",
  removed: "bg-[#e4e8ec]",
};

export function StatusBadge({ post, t }: { post: Pick<Post, "status" | "expiresAt">; t: PostText }) {
  const status = post.status === "published" && !isLive(post) ? "expired" : post.status;
  return <span className={`inline-block rounded px-2.5 py-1 text-[0.9375rem] font-semibold whitespace-nowrap ${TONE[status]}`}>{t.status[status]}</span>;
}