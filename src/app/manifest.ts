import type { MetadataRoute } from "next";
import { asset } from "@/lib/demo";

/** Чтобы портал можно было добавить на экран телефона, как приложение. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Аягөз жаңалықтары",
    short_name: "Аягөз",
    description: "Аягөз ауданының газеті",
    lang: "kk",
    start_url: asset("/kk"),
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#194599",
    icons: [
      { src: asset("/brand/icon-192.png"), sizes: "192x192", type: "image/png" },
      { src: asset("/brand/icon-512.png"), sizes: "512x512", type: "image/png" },
      { src: asset("/brand/icon-512.png"), sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
