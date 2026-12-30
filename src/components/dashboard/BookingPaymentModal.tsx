import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { bookingKeys, updateBookingStatus } from '../../api/bookings';
import {
  startMyCardPayment,
  startTenantCardPayment,
  type CardOrigin,
  type CardPaymentStartResponse,
} from '../../api/cardPayments';
import { apiMessage } from '../../api/establishments';
import {
  resolveEstablishmentBooking,
  resolvePublicBookingForPayment,
} from '../../api/resolveBooking';
import type { Booking } from '../../api/venue';
import { venueKeys } from '../../api/venue';
import { upsertBookings } from '../../dashboard/bookingList';
import { formatMinor } from '../../dashboard/model';
import { formatSchedule } from '../../dashboard/venueTime';
import { isCardPaymentSettled, waitForBookingConfirmation } from '../../lib/bookingPaymentPoll';
import { openDavipayCheckout } from '../../lib/davipayCheckout';
import { paymentFlowMock } from '../../mocks/paymentFlow';
import type { MockPayOutcome } from '../../mocks/paymentFlowMock';
import {
  DavipayCheckoutFields,
  validateMockCheckout,
  validateMockCheckoutFields,
  type DavipayCheckoutDraft,
  type DavipayFieldErrors,
} from './DavipayCheckoutFields';
import { useToast } from '../ToastProvider';
import { DavipayChannelsList } from './DavipayChannelsList';

const PAYMENT_FAILED_MESSAGE =
  'El pago falló o fue rechazado por la pasarela. La reserva sigue en pendiente de pago: revisa los datos, elige otro medio o cancela si ya no deseas la reserva.';

type CheckoutResult =
  | { kind: 'failed' }
  | { kind: 'paid'; booking: Booking }
  | { kind: 'verify' };

export function BookingPaymentModal({
  establishmentId,
  booking,
  timeZone,
  queueLabel,
  onClose,
  onContinue,
  onPaid,
  variant = 'modal',
  audience = 'staff',
}: {
  establishmentId: string;
  booking: Booking;
  timeZone: string;
  /** Ej. "1 de 3" cuando hay varias reservas con tarjeta. */
  queueLabel?: string;
  onClose: () => void;
  onContinue?: () => void;
  /** La reserva dejó `pending_payment` (p. ej. confirmada). */
  onPaid?: (booking: Booking) => void;
  variant?: 'modal' | 'embedded';
  audience?: 'staff' | 'player';
}) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [cardOrigin, setCardOrigin] = useState<CardOrigin>('national');
  const [breakdown, setBreakdown] = useState<CardPaymentStartResponse | null>(null);
  const [syncing, setSyncing] = useState(false);
  const flowMock = paymentFlowMock();
  const [mockOutcome, setMockOutcome] = useState<MockPayOutcome>(
    () => flowMock?.getMockPayOutcome() ?? 'success',
  );
  const [checkoutMethod, setCheckoutMethod] = useState('tdc');
  const [checkoutDraft, setCheckoutDraft] = useState<DavipayCheckoutDraft>({});
  const [checkoutError, setCheckoutError] = useState<DavipayFieldErrors>({});
  const checkoutFormId = 'davipay-checkout-form';
  const checkoutHasForm = ['tdc', 'pse', 'dp', 'bbc'].includes(checkoutMethod);
  useEffect(() => {
    if (variant !== 'modal') return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose, variant]);

  const reloadBooking = () =>
    audience === 'player'
      ? resolvePublicBookingForPayment(booking.id)
      : resolveEstablishmentBooking(establishmentId, booking.id);

  const refreshBookingQueries = async () => {
    if (audience === 'player') {
      await queryClient.invalidateQueries({
        queryKey: bookingKeys.detail(booking.id, 'public'),
      });
      return;
    }
    await queryClient.invalidateQueries({
      queryKey: venueKeys.bookings(establishmentId),
    });
  };

  const startCardPayment = (cardOrigin: CardOrigin) =>
    audience === 'player'
      ? startMyCardPayment(booking.id, { cardOrigin })
      : startTenantCardPayment(establishmentId, booking.id, { cardOrigin });

  const notifyPaymentFailed = () => {
    toast.error({
      title: 'Pago fallido',
      message:
        audience === 'player'
          ? `${PAYMENT_FAILED_MESSAGE} Puedes corregir los datos y pulsar de nuevo «Pagar ahora».`
          : PAYMENT_FAILED_MESSAGE,
    });
  };

  const notifyPaymentSuccess = (updated: Booking) => {
    if (audience === 'player') return;
    toast.success({
      title: 'Pago exitoso',
      message: `La reserva ${updated.publicCode} quedó confirmada.`,
    });
  };

  const syncAfterCheckout = async () => {
    setSyncing(true);
    try {
      const updated = await waitForBookingConfirmation(reloadBooking, {
        timeoutMs: flowMock ? 1_500 : 18_000,
      });
      if (isCardPaymentSettled(updated)) {
        setBreakdown(null);
        if (audience === 'staff') {
          queryClient.setQueryData<Booking[]>(venueKeys.bookings(establishmentId), (current) =>
            upsertBookings(current ?? [], [updated]),
          );
        }
        await refreshBookingQueries();
        notifyPaymentSuccess(updated);
        onPaid?.(updated);
        return;
      }
      if (updated.status === 'pending_payment') {
        toast.info({
          title: 'Pago en proceso',
          message:
            audience === 'player'
              ? 'Aún no vemos la confirmación del cobro. Espera un momento y vuelve a comprobar el estado; no se ha rechazado el pago.'
              : 'El cobro puede tardar unos segundos. Revisa el estado antes de dar por fallido el pago.',
        });
        return;
      }
      if (updated.status === 'cancelled' || updated.status === 'expired') {
        toast.error({
          title: 'Reserva no disponible',
          message: `La reserva ${updated.publicCode} ya no está pendiente de pago (${
            updated.status === 'cancelled' ? 'cancelada' : 'vencida'
          }).`,
        });
        return;
      }
      notifyPaymentFailed();
      await refreshBookingQueries();
    } finally {
      setSyncing(false);
    }
  };

  const start = useMutation({
    mutationFn: () =>
      flowMock ? Promise.resolve(flowMock.mockCardPaymentStart()) : startCardPayment(cardOrigin),
    onSuccess: (session) => {
      setBreakdown(session);
    },
    onError: (error) => {
      toast.error({
        title: 'Error',
        message: error instanceof Error ? error.message : apiMessage(error),
      });
    },
  });

  const checkout = useMutation({
    mutationFn: async (session: CardPaymentStartResponse): Promise<CheckoutResult> => {
      if (flowMock) {
        const validation = validateMockCheckout(checkoutMethod, checkoutDraft);
        if (validation) {
          throw new Error(validation);
        }
        flowMock.setMockPayOutcome(mockOutcome);
        setSyncing(true);
        try {
          await flowMock.mockSimulateCheckout(booking.id);
          if (mockOutcome === 'pending') {
            return { kind: 'verify' };
          }
          const updated = await reloadBooking();
          return isCardPaymentSettled(updated)
            ? { kind: 'paid', booking: updated }
            : updated.status === 'pending_payment'
              ? { kind: 'verify' }
              : { kind: 'failed' };
        } finally {
          setSyncing(false);
        }
      }
      setSyncing(true);
      try {
        await openDavipayCheckout(session, 'onpage');
        return { kind: 'verify' };
      } finally {
        setSyncing(false);
      }
    },
    onSuccess: async (result) => {
      if (result.kind === 'failed') {
        notifyPaymentFailed();
        await refreshBookingQueries();
        return;
      }
      if (result.kind === 'paid') {
        setBreakdown(null);
        if (audience === 'staff') {
          queryClient.setQueryData<Booking[]>(venueKeys.bookings(establishmentId), (current) =>
            upsertBookings(current ?? [], [result.booking]),
          );
        }
        await refreshBookingQueries();
        notifyPaymentSuccess(result.booking);
        onPaid?.(result.booking);
        return;
      }
      await syncAfterCheckout();
    },
    onError: (error) => {
      toast.error({
        title: 'Error',
        message: error instanceof Error ? error.message : apiMessage(error),
      });
    },
  });

  const runCheckout = () => {
    if (flowMock) {
      const errors = validateMockCheckoutFields(checkoutMethod, checkoutDraft);
      if (Object.keys(errors).length > 0) {
        setCheckoutError(errors);
        return;
      }
    }
    setCheckoutError({});
    if (breakdown) checkout.mutate(breakdown);
  };

  const cancelBooking = useMutation({
    mutationFn: () =>
      flowMock
        ? Promise.resolve(flowMock.mockSetBookingStatus(booking.id, 'cancelled'))
        : updateBookingStatus(establishmentId, booking.id, 'cancelled'),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: venueKeys.bookings(establishmentId),
      });
      toast.success({
        title: 'Reserva cancelada',
        message: `Se canceló la reserva ${booking.publicCode}.`,
      });
      onClose();
    },
    onError: (error) => {
      toast.error({
        title: 'Error',
        message: error instanceof Error ? error.message : apiMessage(error),
      });
    },
  });

  const slot = formatSchedule(booking.startsAt, booking.endsAt, timeZone);
  const isPlayer = audience === 'player';

  const card = (
    <div
      className="dash-modal-card dash-payment-card"
      role={variant === 'modal' ? 'dialog' : 'region'}
      aria-modal={variant === 'modal' ? true : undefined}
      aria-labelledby="payment-title"
      onClick={variant === 'modal' ? (event) => event.stopPropagation() : undefined}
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
              <p className="dash-payment-slot">{slot.schedule}</p>
            </div>
            {variant === 'modal' && (
              <button type="button" aria-label="Cerrar" onClick={onClose}>
                ×
              </button>
            )}
          </header>

          <p className="dash-payment-lede">
            {isPlayer
              ? 'Completa el pago con DaviPay para confirmar tu reserva. Si el cobro falla, puedes reintentar; la reserva sigue en pendiente de pago.'
              : flowMock
                ? 'Paso 1: calcula el total. Paso 2: elige medio (tarjeta, PSE, etc.) y completa los datos de prueba.'
                : 'Elige el medio dentro del checkout seguro de DaviPay. La API ya creó tu reserva en '}
            {!isPlayer && !flowMock && (
              <>
                <strong>pendiente de pago</strong>; al aprobarse el cobro pasa a confirmada.
              </>
            )}
            {!isPlayer && flowMock && (
              <>
                {' '}
                La reserva queda en <strong>pendiente de pago</strong> hasta confirmar el cobro.
              </>
            )}
          </p>

          {!breakdown ? (
            <DavipayChannelsList />
          ) : flowMock ? (
            <>
              <DavipayChannelsList selectedId={checkoutMethod} onSelect={setCheckoutMethod} />
              <DavipayCheckoutFields
                methodId={checkoutMethod}
                draft={checkoutDraft}
                onChange={(patch) => {
                  setCheckoutError({});
                  setCheckoutDraft((current) => ({ ...current, ...patch }));
                }}
                formId={checkoutFormId}
                onSubmit={runCheckout}
                errors={checkoutError}
              />
            </>
          ) : (
            <DavipayChannelsList />
          )}

          {flowMock && breakdown && (
            <fieldset className="dash-payment-mock-outcome">
              <legend>Simulación (prueba)</legend>
              <label>
                <input
                  type="radio"
                  name="mock-outcome"
                  checked={mockOutcome === 'success'}
                  onChange={() => setMockOutcome('success')}
                />
                Pago aprobado
              </label>
              <label>
                <input
                  type="radio"
                  name="mock-outcome"
                  checked={mockOutcome === 'pending'}
                  onChange={() => setMockOutcome('pending')}
                />
                Pago fallido / pendiente
              </label>
            </fieldset>
          )}

          {(!breakdown || (!breakdown.internationalCardsAllowed && checkoutMethod === 'tdc')) && (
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
                <dd>{formatMinor(breakdown.bookingAmountMinor, booking.currency)}</dd>
              </div>
              <div>
                <dt>Comisión plataforma</dt>
                <dd>{formatMinor(breakdown.platformFeeMinor, booking.currency)}</dd>
              </div>
              <div>
                <dt>Pasarela (estimada)</dt>
                <dd>{formatMinor(breakdown.gatewayFeeEstimatedMinor, booking.currency)}</dd>
              </div>
              <div className="is-total">
                <dt>Total a cobrar</dt>
                <dd>{formatMinor(breakdown.totalMinor, booking.currency)}</dd>
              </div>
            </dl>
          )}

          <div className="dash-payment-actions">
            {!breakdown ? (
              <button
                type="button"
                className="dash-lime"
                disabled={start.isPending || syncing}
                onClick={() => start.mutate()}
              >
                {start.isPending ? 'Preparando…' : 'Continuar al pago'}
              </button>
            ) : (
              <button
                type={flowMock && checkoutHasForm ? 'submit' : 'button'}
                form={flowMock && checkoutHasForm ? checkoutFormId : undefined}
                className="dash-lime"
                disabled={checkout.isPending || syncing}
                onClick={flowMock && checkoutHasForm ? undefined : runCheckout}
              >
                {checkout.isPending || syncing
                  ? 'Procesando pago…'
                  : flowMock
                    ? 'Pagar ahora'
                    : 'Abrir checkout DaviPay'}
              </button>
            )}
            {onContinue && audience === 'staff' && (
              <button type="button" className="dash-payment-secondary" onClick={onContinue}>
                Pagar después
              </button>
            )}
            {audience === 'staff' && (
              <button
                type="button"
                className="dash-payment-secondary"
                disabled={cancelBooking.isPending || syncing}
                onClick={() => cancelBooking.mutate()}
              >
                {cancelBooking.isPending ? 'Cancelando…' : 'Cancelar reserva'}
              </button>
            )}
          </div>

          {breakdown?.checkout.testMode && (
            <p className="dash-payment-hint">Modo de pruebas activo: usa los medios de prueba de DaviPay.</p>
          )}
        </div>
    </div>
  );

  if (variant === 'embedded') {
    return <div className="public-payment-checkout">{card}</div>;
  }

  return (
    <div className="dash-modal" role="presentation" onClick={onClose}>
      {card}
    </div>
  );
}