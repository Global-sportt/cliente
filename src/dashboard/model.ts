import { currencyExponent } from '../lib/money';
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

export function formatMinor(minor: string | number | bigint, currency: string): string {
  let value: bigint;
  try {
    value = typeof minor === 'bigint' ? minor : BigInt(String(minor).split('.')[0] || '0');
  } catch {
    return '—';
  }
  const scale = currencyExponent(currency);
  const absolute = value < 0n ? -value : value;
  const factor = 10n ** BigInt(scale);
  const formatter = new Intl.NumberFormat('es-CO');
  const whole = typeof formatter.format === 'function' ? formatter.format(absolute / factor) : String(absolute / factor);
  const fraction = scale ? ',' + String(absolute % factor).padStart(scale, '0') : '';
  return `${value < 0n ? '-' : ''}$ ${whole}${fraction}`;
}

export function formatCount(value: number): string {
  return new Intl.NumberFormat('es-CO').format(value);
}

export function courtPhotoSrc(): string {
  return courtPhoto;
}
