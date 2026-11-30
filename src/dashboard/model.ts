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

/** The panel has no in-app notification feed yet. */
export const previewNotifications = [
  { id: 'n1', title: 'Nueva reserva en Pádel 1', when: 'Hace 12 min' },
  { id: 'n2', title: 'Pago confirmado · Fútbol 5', when: 'Hace 1 h' },
  { id: 'n3', title: 'Cancha de Tenis quedó inactiva', when: 'Ayer' },
];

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
  const formatted = new Intl.NumberFormat('es-CO').format(Number(major));
  const text = cents === 0n ? formatted : `${formatted},${cents.toString().padStart(2, '0')}`;
  return `${negative ? '-' : ''}$ ${text}`;
}

export function formatCount(value: number): string {
  return new Intl.NumberFormat('es-CO').format(value);
}

export function courtPhotoSrc(): string {
  return courtPhoto;
}
