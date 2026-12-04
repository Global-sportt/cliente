/** Medios que el Smart Checkout de DaviPay/ePayco expone en Colombia (referencia pública). */
export interface DavipayMethodOption {
  id: string;
  label: string;
  detail: string;
  category: string;
}

/** [id, categoría, etiqueta, detalle] — catálogo estático sin bloques repetidos para CPD. */
const DAVIPAY_METHOD_ROWS: ReadonlyArray<readonly [string, string, string, string]> = [
  ['tdc', 'Tarjetas', 'Tarjeta crédito o débito', 'Visa, Mastercard, Amex, Diners, Codensa y más'],
  ['pse', 'Banca', 'PSE', 'Cuentas de ahorro o corriente'],
  ['bbc', 'Banca', 'Botón Bancolombia', 'Cuentas de ahorro Davivienda'],
  ['dp', 'Billeteras', 'Daviplata', 'Pago desde la app Daviplata'],
  ['cash', 'Efectivo', 'Efectivo', 'Efecty, Gana, Punto Red, Red Servi, SuRed'],
  ['pbr', 'Puntos', 'Puntos y bonos', 'Davipuntos, Puntos Colombia'],
  ['mi', 'Internacional', 'PayPal y SafetyPay', 'Medios internacionales'],
  ['breb', 'QR', 'QR Bre-B', 'Transferencia instantánea'],
];

export const DAVIPAY_METHOD_OPTIONS: readonly DavipayMethodOption[] = DAVIPAY_METHOD_ROWS.map(
  ([id, category, label, detail]) => ({
    id,
    category,
    label,
    detail,
  }),
);