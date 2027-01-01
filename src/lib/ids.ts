const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Строгая проверка: неверный номер в адресе даёт страницу 404, а не ошибку базы. */
export const isUuid = (value: unknown): value is string => typeof value === "string" && UUID.test(value);