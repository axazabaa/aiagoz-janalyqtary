import { Fira_Sans, Fira_Sans_Condensed, Source_Serif_4 } from "next/font/google";

/*
 * Шрифты скачиваются при сборке и отдаются с нашего сервера.
 * Менять их можно только на те, где есть все казахские буквы (набор cyrillic-ext)
 * и обычные, а не болгарские, формы кириллицы. Проверено для ә ғ қ ң ө ұ ү һ і.
 */

const fira = Fira_Sans({
  weight: ["400", "600", "700"],
  subsets: ["cyrillic", "cyrillic-ext", "latin", "latin-ext"],
  variable: "--font-fira",
  display: "swap",
});

const condensed = Fira_Sans_Condensed({
  weight: ["600", "800"],
  subsets: ["cyrillic", "cyrillic-ext", "latin", "latin-ext"],
  variable: "--font-fira-condensed",
  display: "swap",
});

const serif = Source_Serif_4({
  subsets: ["cyrillic", "cyrillic-ext", "latin", "latin-ext"],
  style: ["normal", "italic"],
  variable: "--font-source-serif",
  display: "swap",
});

export const fontVariables = `${fira.variable} ${condensed.variable} ${serif.variable}`;
