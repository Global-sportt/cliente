/** Medios que el Smart Checkout de DaviPay/ePayco expone en Colombia (referencia pública). */
export interface DavipayMethodOption {
  id: string;
  label: string;
  detail: string;
  category: string;
}

export const DAVIPAY_METHOD_OPTIONS: readonly DavipayMethodOption[] = [
  {
    id: 'tdc',
    category: 'Tarjetas',
    label: 'Tarjeta crédito o débito',
    detail: 'Visa, Mastercard, Amex, Diners, Codensa y más',
  },
  {
    id: 'pse',
    category: 'Banca',
    label: 'PSE',
    detail: 'Cuentas de ahorro o corriente',
  },
  {
    id: 'bbc',
    category: 'Banca',
    label: 'Botón Bancolombia',
    detail: 'Cuentas de ahorro Davivienda',
  },
  {
    id: 'dp',
    category: 'Billeteras',
    label: 'Daviplata',
    detail: 'Pago desde la app Daviplata',
  },
  {
    id: 'cash',
    category: 'Efectivo',
    label: 'Efectivo',
    detail: 'Efecty, Gana, Punto Red, Red Servi, SuRed',
  },
  {
    id: 'pbr',
    category: 'Puntos',
    label: 'Puntos y bonos',
    detail: 'Davipuntos, Puntos Colombia',
  },
  {
    id: 'mi',
    category: 'Internacional',
    label: 'PayPal y SafetyPay',
    detail: 'Medios internacionales',
  },
  {
    id: 'breb',
    category: 'QR',
    label: 'QR Bre-B',
    detail: 'Transferencia instantánea',
  },
] as const;