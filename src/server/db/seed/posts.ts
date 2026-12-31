import type { postPrices, posts } from "../schema-posts";

/** Цены из согласованного прототипа. Редакция меняет их в панели, раздел «Баптау». */
export const PRICES: (typeof postPrices.$inferInsert)[] = [
  { term: "h24", hours: 24, amount: 500, nameKk: "24 сағат", nameRu: "24 часа", sort: 0 },
  { term: "d3", hours: 72, amount: 1200, nameKk: "3 күн", nameRu: "3 дня", sort: 1 },
  { term: "d5", hours: 120, amount: 1800, nameKk: "5 күн", nameRu: "5 дней", sort: 2 },
];

type Sample = Pick<typeof posts.$inferInsert, "rubric" | "title" | "text" | "price" | "priceNote" | "place"> & {
  photos?: { name: string; credit: string }[];
};

/**
 * Выдуманные примеры, чтобы лента не была пустой. На карточке стоит «Үлгі», телефона нет.
 * Редактор убирает их одной кнопкой в разделе «Жазбалар».
 */
export const SAMPLES: Sample[] = [
  { rubric: "qyzmet", title: "Тойға киіз үй жалға беріледі", text: "Алты қанат киіз үй, ішкі жиһазымен бірге. Өзіміз апарып тігеміз, кешке жинап әкетеміз.\n\nКүнін алдын ала айтсаңыз жеткілікті.", priceNote: "negotiable", place: "Аягөз", photos: [{ name: "kiiz-ui", credit: "Popolon, CC BY-SA 4.0" }, { name: "kiiz-ui-2", credit: "Nurken, CC BY-SA 4.0" }] },
  { rubric: "satu", title: "Кепкен отын сатамын, үйге жеткіземін", text: "Қайың отын, бір жыл кепкен, жарылған. Газельге екі текше метр сияды. Қала ішіне жеткізу бағаға кіреді.", price: 38000, place: "Аягөз", photos: [{ name: "otyn-2", credit: "Berillium, қоғамдық игілік" }] },
  { rubric: "jerles", title: "Берлинде Наурызға жиналамыз", text: "Аягөзден шыққандар болса, хабарласыңыздар. Былтыр он екі отбасы жиналдық, қазан көтердік. Биыл да сол орында кездесеміз.", place: "Германия", photos: [{ name: "berlin", credit: "Thomas Wolf, www.foto-tw.de, CC BY-SA 3.0" }] },
  { rubric: "qyzmet", title: "Торт пісіремін, тапсырыс екі күн бұрын", text: "Шоколадты, балды, жеміс қосылған торттар. Туған күнге жазуы мен безендіруін келісеміз. Бағасы бір келіге.", price: 6500, place: "Аягөз", photos: [{ name: "tort", credit: "Brassluff, CC0" }] },
  { rubric: "habar", title: "Вокзал жанынан қара сөмке табылды", text: "Ішінде құжаттар бар. Иесі хабарласып, сөмкенің ішінде не барын айтсын.", place: "Аягөз вокзалы", photos: [{ name: "stansa-perron", credit: "Nikolai Bulykin, CC BY-SA 4.0" }] },
  { rubric: "satu", title: "Пішен сатамын, 120 бума", text: "Осы жазда шабылған таза пішен, қорада тұр. Өзіміз жүктеп береміз. Бағасы бір бумаға.", price: 1500, place: "Мамырсу ауылы" },
  { rubric: "qyzmet", title: "Тарбағатайға бір күндік сапар", text: "Таңғы алтыда шығып, кешке қайтамыз. Көлік, түскі ас және жол көрсетуші бағаға кіреді. Топта он адамға дейін.", price: 15000, place: "Аягөз", photos: [{ name: "tarbagatai", credit: "Tarbagatai2018, CC BY-SA 4.0" }, { name: "alakol", credit: "Ruslanulyaki, CC BY-SA 4.0" }] },
  { rubric: "jumys", title: "Наубайханаға наубайшы керек", text: "Жұмыс кестесі екі күннен кейін екі күн, түнгі ауысым. Тамағы бар, үйренгіңіз келсе үйретеміз.", price: 220000, place: "Аягөз", photos: [{ name: "nan", credit: "Peter Grima, CC BY-SA 2.0" }] },
  { rubric: "satu", title: "Ескі тігін машинасы, жұмыс істейді", text: "Қолмен айналдыратын, қорабымен. Жақында майланған, инесі бар. Келіп көріп алуға болады.", price: 25000, place: "Аягөз", photos: [{ name: "tigin", credit: "Orce Wiki, CC BY-SA 4.0" }] },
  { rubric: "jerles", title: "Туған жердің даласын сағындық", text: "Отбасымызбен Алматыға көшкенімізге жеті жыл болды. Күзде ауылға барып, осы суретті түсіріп алдық. Көрші-қолаңға сәлем айтамыз.", place: "Алматы", photos: [{ name: "malshy", credit: "Togzhan Ibrayeva, CC BY-SA 4.0" }] },
  { rubric: "quttyq", title: "Ардақты анамызды мерейтойымен құттықтаймыз!", text: "Денсаулығыңыз мықты болсын, немере-шөберенің қызығын көріңіз. Балалары мен немерелері.", place: "Аягөз", photos: [{ name: "qys-tany", credit: "Miakamia, CC BY-SA 4.0" }] },
  { rubric: "qyzmet", title: "Ремонт холодильников и стиральных машин", text: "Приеду домой, посмотрю и скажу цену. Если ремонтируете у меня, осмотр бесплатно. Запчасти привожу с собой.", price: 2000, place: "Аягоз" },
  { rubric: "jerles", title: "Анталиядан ауылға сәлем", text: "Жиырма жылдан бері осындамын. Газеттің ескі сандарын сақтап жүрмін, суретін салып тұрамын.", place: "Түркия" },
];
