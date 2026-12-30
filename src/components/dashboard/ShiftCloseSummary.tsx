import type { ShiftClose } from '../../api/shifts';
import { formatMinor } from '../../dashboard/model';
import {
  closeCashDisplay,
  closeTotals,
  formatCashMinor,
  shiftPaymentRows,
} from '../../operacion/shifts';

export function ShiftCloseSummary({
  close, timeZone,
}: {
  close: ShiftClose;
  timeZone: string | null;
}) {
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
        {formatMinor(totals.adjustmentsMinor.toString())}
      </p>
      {cash.verifiedOpeningCashMinor != null && (
        <p className="dash-empty">
          Fondo inicial verificado al reabrir:{' '}
          {formatCashMinor(cash.verifiedOpeningCashMinor)}
        </p>
      )}
      <div className="dash-report-stats">
        <article>
          <strong>{formatCashMinor(cash.openingCashMinor)}</strong>
          <span>Caja inicial</span>
        </article>
        <article>
          <strong>{formatCashMinor(cash.profitMinor)}</strong>
          <span>Ganancia</span>
        </article>
        <article>
          <strong>{formatCashMinor(cash.expectedCashMinor)}</strong>
          <span>Efectivo esperado</span>
        </article>
        {cash.declaredCashMinor != null && (
          <article>
            <strong>{formatCashMinor(cash.declaredCashMinor)}</strong>
            <span>Efectivo declarado</span>
          </article>
        )}
        <article>
          <strong>{formatCashMinor(cash.countedCashMinor)}</strong>
          <span>Efectivo contado</span>
        </article>
        <article>
          <strong>{formatCashMinor(cash.cashDifferenceMinor)}</strong>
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
                  {formatMinor(row.totalMinor)}
                </td>
                <td className="report-money">
                  {formatMinor(row.adjustmentMinor)}
                </td>
              </tr>
            ))}
            <tr>
              <th scope="row">Subtotal de reservas</th>
              <td>{close.bookingsCount}</td>
              <td className="report-money">
                {formatMinor(totals.bookingsMinor.toString())}
              </td>
              <td className="report-money">
                {formatMinor(totals.adjustmentsMinor.toString())}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="dash-empty">
        Total del cierre:{' '}
        <strong>{formatMinor(totals.totalMinor.toString())}</strong>
        {' · '}
        Retiros: {formatCashMinor(cash.withdrawalsTotalMinor)}
      </p>
    </>
  );
}
