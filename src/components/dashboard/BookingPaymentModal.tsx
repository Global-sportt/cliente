import { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { apiMessage } from '../../api/establishments';
import {
  startTenantCardPayment,
  type CardOrigin,
  type CardPaymentStartResponse,
} from '../../api/cardPayments';
import type { Booking } from '../../api/venue';
import { formatMinor } from '../../dashboard/model';
import { DAVIPAY_METHOD_OPTIONS } from '../../lib/davipayMethods';
import { openDavipayCheckout } from '../../lib/davipayCheckout';

export function BookingPaymentModal({
  establishmentId,
  booking,
  queueLabel,
  onClose,
  onContinue,
}: {
  establishmentId: string;
  booking: Booking;
  /** Ej. "1 de 3" cuando hay varias reservas con tarjeta. */
  queueLabel?: string;
  onClose: () => void;
  onContinue?: () => void;
}) {
  const [cardOrigin, setCardOrigin] = useState<CardOrigin>('national');
  const [breakdown, setBreakdown] = useState<CardPaymentStartResponse | null>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const start = useMutation({
    mutationFn: () =>
      startTenantCardPayment(establishmentId, booking.id, { cardOrigin }),
    onSuccess: (session) => setBreakdown(session),
  });

  const checkout = useMutation({
    mutationFn: async (session: CardPaymentStartResponse) => {
      await openDavipayCheckout(session, 'onpage');
    },
  });

  const error = start.error ?? checkout.error;

  return (
    <div className="dash-modal" role="presentation" onClick={onClose}>
      <div
        className="dash-modal-card dash-payment-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="payment-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="dash-modal-stage dash-payment-stage" aria-hidden="true">
          <span className="dash-ball-shadow" />
          <span className="dash-ball">
            <svg viewBox="0 0 32 32">
              <circle cx="16" cy="16" r="15" fill="#b7f23a" />
              <circle cx="16" cy="16" r="15" fill="none" stroke="#76d900" strokeWidth="1" />
              <path d="M7 7.5c7 4.2 7 13 0 17.2" fill="none" stroke="#fff" strokeWidth="1.7" strokeLinecap="round" />
              <path d="M25 7.5c-7 4.2-7 13 0 17.2" fill="none" stroke="#fff" strokeWidth="1.7" strokeLinecap="round" />
            </svg>
          </span>
        </div>

        <div className="dash-modal-body dash-payment-body">
          <header>
            <div>
              <p>
                Pago con DaviPay
                {queueLabel ? ` · ${queueLabel}` : ''}
              </p>
              <h2 id="payment-title">Reserva {booking.publicCode}</h2>
            </div>
            <button type="button" aria-label="Cerrar" onClick={onClose}>
              ×
            </button>
          </header>

          <p className="dash-payment-lede">
            Elige el medio dentro del checkout seguro de DaviPay. La API ya creó tu reserva en{' '}
            <strong>pendiente de pago</strong>; al aprobarse el cobro pasa a confirmada.
          </p>

          <ul className="dash-payment-methods" aria-label="Medios de pago disponibles en DaviPay">
            {DAVIPAY_METHOD_OPTIONS.map((method) => (
              <li key={method.id}>
                <span className="dash-payment-method">
                  <strong>{method.label}</strong>
                  <small>{method.detail}</small>
                  <em>{method.category}</em>
                </span>
              </li>
            ))}
          </ul>

          {(!breakdown || !breakdown.internationalCardsAllowed) && (
            <fieldset className="dash-payment-origin">
              <legend>Origen de la tarjeta</legend>
              <label>
                <input
                  type="radio"
                  name="card-origin"
                  checked={cardOrigin === 'national'}
                  onChange={() => setCardOrigin('national')}
                />
                Nacional
              </label>
              <label>
                <input
                  type="radio"
                  name="card-origin"
                  checked={cardOrigin === 'international'}
                  onChange={() => setCardOrigin('international')}
                />
                Internacional
              </label>
            </fieldset>
          )}

          {breakdown && (
            <dl className="dash-payment-breakdown">
              <div>
                <dt>Reserva</dt>
                <dd>{formatMinor(breakdown.bookingAmountMinor)}</dd>
              </div>
              <div>
                <dt>Comisión plataforma</dt>
                <dd>{formatMinor(breakdown.platformFeeMinor)}</dd>
              </div>
              <div>
                <dt>Pasarela (estimada)</dt>
                <dd>{formatMinor(breakdown.gatewayFeeEstimatedMinor)}</dd>
              </div>
              <div className="is-total">
                <dt>Total a cobrar</dt>
                <dd>{formatMinor(breakdown.totalMinor)}</dd>
              </div>
            </dl>
          )}

          {error && <p className="dash-form-error">{apiMessage(error)}</p>}

          <div className="dash-payment-actions">
            {!breakdown ? (
              <button
                type="button"
                className="dash-lime"
                disabled={start.isPending}
                onClick={() => start.mutate()}
              >
                {start.isPending ? 'Preparando…' : 'Continuar al pago'}
              </button>
            ) : (
              <button
                type="button"
                className="dash-lime"
                disabled={checkout.isPending}
                onClick={() => checkout.mutate(breakdown)}
              >
                {checkout.isPending ? 'Abriendo checkout…' : 'Abrir checkout DaviPay'}
              </button>
            )}
            {onContinue && (
              <button type="button" className="dash-payment-secondary" onClick={onContinue}>
                Pagar después
              </button>
            )}
          </div>

          {breakdown?.checkout.testMode && (
            <p className="dash-payment-hint">Modo de pruebas activo: usa los medios de prueba de DaviPay.</p>
          )}
        </div>
      </div>
    </div>
  );
}