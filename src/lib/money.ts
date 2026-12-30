const ZERO_DECIMAL = new Set([
  'COP',
  'BIF',
  'CLP',
  'DJF',
  'GNF',
  'ISK',
  'JPY',
  'KMF',
  'KRW',
  'PYG',
  'RWF',
  'UGX',
  'UYI',
  'VND',
  'VUV',
  'XAF',
  'XOF',
  'XPF',
]);
const THREE_DECIMAL = new Set(['BHD', 'IQD', 'JOD', 'KWD', 'LYD', 'OMR', 'TND']);
const FOUR_DECIMAL = new Set(['CLF', 'UYW']);
// ISO 4217 (SIX list-one.xml), with the platform's whole-peso COP override.
export function currencyExponent(currency: string | null | undefined = 'COP'): number {
  const code = (currency || 'COP').trim().toUpperCase() || 'COP';
  if (ZERO_DECIMAL.has(code)) return 0;
  if (THREE_DECIMAL.has(code)) return 3;
  if (FOUR_DECIMAL.has(code)) return 4;
  return 2;
}

export function minorToMajor(value: string | number | bigint, currency = 'COP'): number {
  return Number(value) / 10 ** currencyExponent(currency);
}
export function majorToMinor(value: number, currency = 'COP'): number {
  return Math.round(value * 10 ** currencyExponent(currency));
}
export function amountInputToMinor(value: string, currency = 'COP'): number | null {
  const scale = currencyExponent(currency);
  const normalized = value.trim().replace(',', '.');
  if (!new RegExp('^\\d+' + (scale ? '(\\.\\d{1,' + scale + '})?' : '') + '$').test(normalized))
    return null;
  const [whole, fraction = ''] = normalized.split('.');
  const minor = BigInt(whole) * 10n ** BigInt(scale) + BigInt(fraction.padEnd(scale, '0') || '0');
  return minor > 0n && minor <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(minor) : null;
}

/** Texto editable exacto, sin convertir el entero monetario a Number. */
export function minorToDecimalText(value: string | number | bigint, currency = 'COP'): string {
  const minor = BigInt(value);
  const scale = currencyExponent(currency);
  const factor = 10n ** BigInt(scale);
  const absolute = minor < 0n ? -minor : minor;
  const whole = absolute / factor;
  const fraction = scale ? `.${String(absolute % factor).padStart(scale, '0')}` : '';
  return `${minor < 0n ? '-' : ''}${whole}${fraction}`;
}
