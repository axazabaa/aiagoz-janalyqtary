/**
 * Приводит номер к виду +77011234567.
 * Казахстанские номера можно писать с 8, 7 или +7, зарубежные – только с +.
 */
export function normalizePhone(input: string): string | null {
  const trimmed = input.trim();
  const digits = trimmed.replace(/\D/g, "");
  if (trimmed.startsWith("+") && !digits.startsWith("7")) {
    return /^[1-9]\d{7,14}$/.test(digits) ? `+${digits}` : null;
  }
  const local =
    digits.length === 11 && /^[78]/.test(digits) ? digits.slice(1) : digits.length === 10 ? digits : null;
  // Мобильные номера Казахстана начинаются с 70x, 74x, 75x, 76x, 77x, городские – с 71x и 72x.
  return local && /^7[0-24-7]\d{8}$/.test(local) ? `+7${local}` : null;
}

export function formatPhone(phone: string): string {
  const kz = phone.match(/^\+7(\d{3})(\d{3})(\d{2})(\d{2})$/);
  return kz ? `+7 ${kz[1]} ${kz[2]} ${kz[3]} ${kz[4]}` : phone;
}

/** Для своего же номера на экране: +7 701 ••• •• 67 */
export function maskPhone(phone: string): string {
  return phone.length < 8 ? phone : `${phone.slice(0, 2)} ${phone.slice(2, 5)} ••• •• ${phone.slice(-2)}`;
}
