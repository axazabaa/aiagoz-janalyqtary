/**
 * Приводит номер к виду +77011234567.
 * Казахстанские и российские номера можно писать с 8, 7 или +7, остальные зарубежные – только с +.
 */
export function normalizePhone(input: string): string | null {
  const trimmed = input.trim();
  const digits = trimmed.replace(/\D/g, "");
  if (trimmed.startsWith("+") && !digits.startsWith("7")) {
    return /^[1-9]\d{7,14}$/.test(digits) ? `+${digits}` : null;
  }
  const local =
    digits.length === 11 && /^[78]/.test(digits) ? digits.slice(1) : digits.length === 10 ? digits : null;
  // Казахстан: мобильные 70x, 74x, 75x, 76x, 77x, городские 71x и 72x. Россия: мобильные 9xx, там много земляков.
  return local && /^(7[0-24-7]|9\d)\d{8}$/.test(local) ? `+7${local}` : null;
}

export function formatPhone(phone: string): string {
  const kz = phone.match(/^\+7(\d{3})(\d{3})(\d{2})(\d{2})$/);
  return kz ? `+7 ${kz[1]} ${kz[2]} ${kz[3]} ${kz[4]}` : phone;
}
