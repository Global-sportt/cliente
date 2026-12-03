/** Deja solo dígitos; opcionalmente recorta longitud. */
export const digitsOnly = (raw: string, maxLen?: number): string => {
  let value = '';
  for (const ch of raw) {
    if (ch >= '0' && ch <= '9') value += ch;
  }
  return maxLen ? value.slice(0, maxLen) : value;
};

/** Agrupa dígitos en miles con punto (ej. 1234567 → 1.234.567). */
export const formatThousandsDotSeparated = (digits: string): string => {
  if (digits.length <= 3) return digits;
  const parts: string[] = [];
  let index = digits.length;
  while (index > 0) {
    const start = Math.max(0, index - 3);
    parts.unshift(digits.slice(start, index));
    index = start;
  }
  return parts.join('.');
};