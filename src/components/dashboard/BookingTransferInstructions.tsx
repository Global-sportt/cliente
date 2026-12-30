import { useQuery } from '@tanstack/react-query';
import {
  bookingTransferKeys,
  fetchBookingTransferInstructions,
} from '../../api/bookingTransferInstructions';
import { shouldRetry } from '../../api/client';
import { apiMessage } from '../../api/establishments';
import { formatMinor } from '../../dashboard/model';
import { formatClock, dayKeyFromInstant, formatSchedule } from '../../dashboard/venueTime';
import { formatDayKey } from '../../dashboard/promotions';
import { useToast } from '../ToastProvider';

/**
 * Datos para pagar por transferencia una reserva propia pendiente.
 *
 * La llave solo existe en este endpoint: la API no la incluye en la reserva ni
 * la entrega a reservas que no sean por transferencia. El jugador la copia y
 * el personal confirma cuando la recibe.
 */
export function BookingTransferInstructions({
  bookingId,
  timeZone,
}: {
  bookingId: string;
  timeZone: string;
}) {
  const toast = useToast();
  const query = useQuery({
    queryKey: bookingTransferKeys.one(bookingId),
    queryFn: () => fetchBookingTransferInstructions(bookingId),
    retry: shouldRetry,
  });

  if (query.isPending) {
    return <p className="dash-empty">Cargando los datos de la transferencia…</p>;
  }

  if (query.isError) {
    return (
      <p className="dash-form-error" role="alert">
        {apiMessage(query.error)}
      </p>
    );
  }

  const data = query.data;
  if (!data.transferKey) {
    return (
      <p className="dash-empty">
        La sede no tiene una llave de transferencias configurada. Contacta a la
        sede para pagar.
      </p>
    );
  }

  const copyKey = async () => {
    try {
      await navigator.clipboard.writeText(data.transferKey);
      toast.success({ title: 'Llave copiada', message: data.transferKey });
    } catch {
      toast.error({
        title: 'No pudimos copiar',
        message: 'Copia la llave manualmente.',
      });
    }
  };

  return (
    <section className="public-payment-summary" aria-label="Datos para transferir">
      <h2>Paga por transferencia</h2>
      <p>
        Transfiere el total a la llave de la sede y conserva el comprobante. La
        reserva se confirma cuando la sede recibe el pago.
      </p>
      <dl>
        <div>
          <dt>Llave</dt>
          <dd>
            <code>{data.transferKey}</code>
          </dd>
        </div>
        <div>
          <dt>Total</dt>
          <dd>
            {formatMinor(data.totalMinor, data.currency)} {data.currency}
          </dd>
        </div>
        {data.expiresAt ? (
          <div>
            <dt>Pagar antes de</dt>
            <dd>
              {formatSchedule(data.expiresAt, data.expiresAt, timeZone).schedule.split(',')[0]}{' '}
              a las {formatClock(data.expiresAt, timeZone)} (
              {formatDayKey(dayKeyFromInstant(data.expiresAt, timeZone))})
            </dd>
          </div>
        ) : null}
      </dl>
      <button type="button" className="button button-primary" onClick={() => void copyKey()}>
        Copiar llave
      </button>
    </section>
  );
}
