import courtPhoto from '../assets/hero.jpg';

export type CourtStatus = 'active' | 'inactive';
export type ReservationStatus = 'confirmed' | 'pending';
export type SportKind = 'padel' | 'futbol' | 'tenis' | 'basquet';
export type ChartRange = '7' | '30' | '90';

export interface CourtItem {
  id: string;
  name: string;
  status: CourtStatus;
  image: string;
  href?: string;
}

export interface ReservationItem {
  id: string;
  court: string;
  when: string;
  status: ReservationStatus;
  sport: SportKind;
}

export interface ChartPoint {
  label: string;
  value: number;
}

/**
 * Reservas, ingresos y clientes todavía no tienen endpoint.
 * Estos valores dejan armada la pantalla del diseño hasta conectarlos.
 */
export const previewStats = {
  reservations: 48,
  incomeMinor: 7_250_000_00,
  clients: 1248,
};

export const previewCourts: CourtItem[] = [
  { id: 'padel-1', name: 'Cancha de Pádel 1', status: 'active', image: courtPhoto },
  { id: 'padel-2', name: 'Cancha de Pádel 2', status: 'active', image: courtPhoto },
  { id: 'futbol-5', name: 'Cancha Fútbol 5', status: 'active', image: courtPhoto },
  { id: 'tenis-1', name: 'Cancha de Tenis', status: 'inactive', image: courtPhoto },
];

export const previewReservations: ReservationItem[] = [
  {
    id: 'r1',
    court: 'Cancha de Pádel 1',
    when: 'Hoy, 4:00 PM – 5:00 PM',
    status: 'confirmed',
    sport: 'padel',
  },
  {
    id: 'r2',
    court: 'Cancha Fútbol 5',
    when: 'Hoy, 5:00 PM – 6:00 PM',
    status: 'confirmed',
    sport: 'futbol',
  },
  {
    id: 'r3',
    court: 'Cancha de Tenis',
    when: 'Mañana, 8:00 AM – 9:00 AM',
    status: 'pending',
    sport: 'tenis',
  },
  {
    id: 'r4',
    court: 'Cancha de Pádel 2',
    when: 'Mañana, 10:00 AM – 11:00 AM',
    status: 'confirmed',
    sport: 'padel',
  },
];

export const chartSeries: Record<ChartRange, ChartPoint[]> = {
  '7': [
    { label: 'Lun', value: 12 },
    { label: 'Mar', value: 18 },
    { label: 'Mié', value: 16 },
    { label: 'Jue', value: 22 },
    { label: 'Vie', value: 28 },
    { label: 'Sáb', value: 24 },
    { label: 'Dom', value: 20 },
  ],
  '30': [
    { label: 'Nov 01', value: 10 },
    { label: 'Nov 04', value: 14 },
    { label: 'Nov 07', value: 18 },
    { label: 'Nov 10', value: 16 },
    { label: 'Nov 14', value: 15 },
    { label: 'Nov 17', value: 22 },
    { label: 'Nov 21', value: 28 },
    { label: 'Nov 24', value: 17 },
    { label: 'Nov 27', value: 21 },
    { label: 'Nov 30', value: 24 },
  ],
  '90': [
    { label: 'Sep', value: 18 },
    { label: 'Oct', value: 22 },
    { label: 'Nov', value: 28 },
  ],
};

export const previewNotifications = [
  { id: 'n1', title: 'Nueva reserva en Pádel 1', when: 'Hace 12 min' },
  { id: 'n2', title: 'Pago confirmado · Fútbol 5', when: 'Hace 1 h' },
  { id: 'n3', title: 'Cancha de Tenis quedó inactiva', when: 'Ayer' },
];

export function formatMoney(minor: number): string {
  const major = Math.round(minor / 100);
  return `$ ${new Intl.NumberFormat('es-CO').format(major)}`;
}

export function formatCount(value: number): string {
  return new Intl.NumberFormat('es-CO').format(value);
}

export function courtPhotoSrc(): string {
  return courtPhoto;
}
