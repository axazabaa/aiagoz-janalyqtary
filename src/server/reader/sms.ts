/**
 * Отправка кода по SMS через SMSC.kz. Другой сервис подключается заменой этого файла.
 * Пока логина нет, на своём компьютере код показывается прямо на странице входа.
 */
export const smsReady = () => Boolean(process.env.SMSC_LOGIN && process.env.SMSC_PASSWORD);

export const testLoginAllowed = () =>
  !smsReady() && (process.env.NODE_ENV !== "production" || process.env.ALLOW_TEST_MODE === "1");

export async function sendCode(phone: string, code: string): Promise<boolean> {
  const body = new URLSearchParams({
    login: process.env.SMSC_LOGIN ?? "",
    psw: process.env.SMSC_PASSWORD ?? "",
    phones: phone,
    mes: `Аягөз жаңалықтары: ${code}`,
    charset: "utf-8",
    fmt: "3",
    ...(process.env.SMSC_SENDER ? { sender: process.env.SMSC_SENDER } : {}),
  });
  try {
    const response = await fetch("https://smsc.kz/sys/send.php", {
      method: "POST",
      body,
      signal: AbortSignal.timeout(15_000),
    });
    const answer = (await response.json()) as { id?: number; error?: string; error_code?: number };
    if (answer.id && !answer.error) return true;
    console.error("SMSC отказал:", answer.error_code, answer.error);
  } catch (error) {
    console.error("SMSC недоступен:", error instanceof Error ? error.message : error);
  }
  return false;
}
