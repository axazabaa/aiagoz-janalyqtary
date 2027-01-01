import type { Post, PostPhoto } from "@/server/db/schema-posts";

export type PostCard = {
  number: number;
  rubric: string;
  title: string;
  text: string;
  price: number | null;
  priceNote: string | null;
  place: string | null;
  contactName: string;
  hasPhone: boolean;
  sourceUrl: string | null;
  video: string | null;
  photos: { path: string; credit: string | null }[];
  publishedAt: Date;
  expiresAt: Date;
  views: number;
  isSample: boolean;
};

/** Наружу уходит только это: телефон отдаёт отдельный запрос по нажатию кнопки. */
export const toCard = (post: Post, photos: Pick<PostPhoto, "path" | "credit">[] = []): PostCard => ({
  number: post.number,
  rubric: post.rubric,
  title: post.title,
  text: post.text,
  price: post.price,
  priceNote: post.priceNote,
  place: post.place,
  contactName: post.contactName,
  hasPhone: Boolean(post.contactPhone),
  sourceUrl: post.sourceUrl,
  video: post.video,
  photos: photos.map(({ path, credit }) => ({ path, credit })),
  publishedAt: post.publishedAt ?? post.createdAt,
  expiresAt: post.expiresAt ?? post.createdAt,
  views: post.views,
  isSample: post.isSample,
});
