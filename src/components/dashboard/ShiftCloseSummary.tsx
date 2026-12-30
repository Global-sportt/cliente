import type { ShiftClose } from '../../api/shifts';
import { formatMinor } from '../../dashboard/model';
import {
  closeCashDisplay,
  closeTotals,
  formatCashMinor,
  shiftPaymentRows,
} from '../../operacion/shifts';

export function ShiftCloseSummary({
  close,
  timeZone,
}: {
  close: ShiftClose;
  timeZone: string | null;
}) {
  // La foto de cierre congela su propia moneda; no se interpreta con la
  // moneda actual de la sede, que pudo cambiar después del cierre.
  const currency = close.currency || 'COP';
  const paymentRows = shiftPaymentRows(close);
  const totals = closeTotals(close);
  const cash = closeCashDisplay(close);
  return (
    <>
      <p className="dash-empty">
        Cierre del{' '}
        {timeZone
          ? new Intl.DateTimeFormat('es-CO', {
              day: 'numeric',
              month: 'long',
              hour: 'numeric',
              minute: '2-digit',
              timeZone,
            }).format(new Date(close.closedAt))
          : close.closedAt}{' '}
        · canceladas: {close.cancelledCount} · ajustes:{' '}
        {formatMinor(totals.adjustmentsMinor.toString(), currency)}
      </p>
      {cash.verifiedOpeningCashMinor != null && (
        <p className="dash-empty">
          Fondo inicial verificado al reabrir:{' '}
          {formatCashMinor(cash.verifiedOpeningCashMinor, currency)}
        </p>
      )}
      <div className="dash-report-stats">
        <article>
          <strong>{formatCashMinor(cash.openingCashMinor, currency)}</strong>
          <span>Caja inicial</span>
        </article>
        <article>
          <strong>{formatCashMinor(cash.profitMinor, currency)}</strong>
          <span>Ganancia</span>
        </article>
        <article>
          <strong>{formatCashMinor(cash.expectedCashMinor, currency)}</strong>
          <span>Efectivo esperado</span>
        </article>
        {cash.declaredCashMinor != null && (
          <article>
            <strong>{formatCashMinor(cash.declaredCashMinor, currency)}</strong>
            <span>Efectivo declarado</span>
          </article>
        )}
        <article>
          <strong>{formatCashMinor(cash.countedCashMinor, currency)}</strong>
          <span>Efectivo contado</span>
        </article>
        <article>
          <strong>{formatCashMinor(cash.cashDifferenceMinor, currency)}</strong>
          <span>Diferencia</span>
        </article>
      </div>
      <div className="report-table-wrap">
        <table className="report-table">
          <caption className="visually-hidden">
            Cobrado del cierre por medio de pago
          </caption>
          <thead>
            <tr>
              <th scope="col">Medio de pago</th>
              <th scope="col">Reservas</th>
              <th scope="col" className="report-money">
                Cobrado
              </th>
              <th scope="col" className="report-money">
                Ajustes
              </th>
            </tr>
          </thead>
          <tbody>
            {paymentRows.map((row) => (
              <tr key={row.method}>
                <td>{row.label}</td>
                <td>{row.bookingsCount}</td>
                <td className="report-money">
                  {formatMinor(row.totalMinor, currency)}
                </td>
                <td className="report-money">
                  {formatMinor(row.adjustmentMinor, currency)}
                </td>
              </tr>
            ))}
            <tr>
              <th scope="row">Subtotal de reservas</th>
              <td>{close.bookingsCount}</td>
              <td className="report-money">
                {formatMinor(totals.bookingsMinor.toString(), currency)}
              </td>
              <td className="report-money">
                {formatMinor(totals.adjustmentsMinor.toString(), currency)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="dash-empty">
        Total del cierre:{' '}
        <strong>{formatMinor(totals.totalMinor.toString(), currency)}</strong>
        {' · '}
        Retiros: {formatCashMinor(cash.withdrawalsTotalMinor, currency)}
      </p>
    </>
  );
}
