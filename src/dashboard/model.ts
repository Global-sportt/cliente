import courtPhoto from '../assets/hero.jpg';

export type CourtStatus = 'active' | 'inactive';
export type SportKind = 'padel' | 'futbol' | 'tenis' | 'basquet';
export type ChartRange = '7' | '30' | '90';

export interface CourtItem {
  id: string;
  establishmentId: string;
  name: string;
  status: CourtStatus;
  image: string;
  href?: string;
  sport: SportKind;
}

export interface ChartPoint {
  label: string;
  value: number;
}

export function formatMinor(minor: string | number | bigint): string {
  let value: bigint;
  try {
    value = typeof minor === 'bigint' ? minor : BigInt(String(minor).split('.')[0] || '0');
  } catch {
    return '—';
  }
  const negative = value < 0n;
  const absolute = negative ? -value : value;
  const major = absolute / 100n;
  const cents = absolute % 100n;
  // Intl formatea BigInt sin pasar por Number: una diferencia fuera de
  // 2^53 se muestra exacta en el detalle y en el histórico.
  const formatter = new Intl.NumberFormat('es-CO');
  const formatted =
    typeof formatter.format === 'function' ? formatter.format(major) : major.toString();
  const text = cents === 0n ? formatted : `${formatted},${cents.toString().padStart(2, '0')}`;
  return `${negative ? '-' : ''}$ ${text}`;
}

export function formatCount(value: number): string {
  return new Intl.NumberFormat('es-CO').format(value);
}

export function courtPhotoSrc(): string {
  return courtPhoto;
}
