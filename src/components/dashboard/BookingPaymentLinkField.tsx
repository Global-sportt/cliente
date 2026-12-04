import { useMemo, useState } from 'react';
import type { Booking } from '../../api/venue';
import type { EstablishmentCustomer } from '../../api/venue';
import { resolvePlayerPhone } from '../../dashboard/playerContact';
import { absoluteBookingPaymentUrl } from '../../lib/bookingPaymentLink';
import { buildPaymentLinkWhatsAppUrlForPhone } from '../../lib/whatsappShare';

export type BookingPaymentLinkEmailAction = {
  onSend: () => void;
  pending?: boolean;
  disabled?: boolean;
  disabledHint?: string;
};

export function BookingPaymentLinkField({
  booking,
  customers,
  bookingId,
  publicCode,
  playerPhone: playerPhoneProp,
  phoneState = 'ready',
  onRetryPhone,
  compact = false,
  emailAction,
}: {
  booking?: Pick<Booking, 'id' | 'playerId'>;
  customers?: EstablishmentCustomer[];
  bookingId: string;
  publicCode?: string;
  playerPhone?: string | null;
  /** Estado de la consulta de contacto: distingue cargando/error de "sin teléfono". */
  phoneState?: 'loading' | 'error' | 'ready';
  onRetryPhone?: () => void;
  compact?: boolean;
  emailAction?: BookingPaymentLinkEmailAction;
}) {
  const url = absoluteBookingPaymentUrl(bookingId);
  const [copied, setCopied] = useState(false);

  const playerPhone = useMemo(() => {
    if (playerPhoneProp?.trim()) return playerPhoneProp.trim();
    if (booking && customers) {
      return resolvePlayerPhone(booking, customers);
    }
    return null;
  }, [playerPhoneProp, booking, customers]);

  const whatsAppHref = useMemo(() => {
    if (!playerPhone) return null;
    return buildPaymentLinkWhatsAppUrlForPhone(playerPhone, url, publicCode);
  }, [playerPhone, url, publicCode]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className={compact ? 'dash-booking-pay-link is-compact' : 'dash-booking-pay-link'}>
      <div className="dash-booking-pay-link-head">
        <span className="dash-booking-pay-link-badge" aria-hidden="true">
          Tarjeta
        </span>
        <p className="dash-booking-pay-link-label">
          Enlace de pago para el cliente
          {!compact && (
            <small>
              El jugador completa el pago en la pasarela. Al crear la reserva también llega por
              correo.
            </small>
          )}
        </p>
      </div>
      <div className="dash-booking-pay-link-url">
        <input
          type="text"
          readOnly
          className="dash-booking-pay-link-input"
          value={url}
          aria-label="Enlace de pago de la reserva"
          onFocus={(event) => event.target.select()}
        />
      </div>
      <div className="dash-booking-pay-link-toolbar" role="group" aria-label="Acciones del enlace">
        <button type="button" className="dash-pay-tool dash-pay-tool--copy" onClick={() => void copy()}>
          {copied ? 'Copiado' : 'Copiar'}
        </button>
        <a className="dash-pay-tool dash-pay-tool--open" href={url} target="_blank" rel="noreferrer">
          Abrir
        </a>
        {whatsAppHref ? (
          <a
            className="dash-pay-tool dash-pay-tool--wa"
            href={whatsAppHref}
            target="_blank"
            rel="noreferrer"
          >
            WhatsApp
          </a>
        ) : (
          <button
            type="button"
            className="dash-pay-tool dash-pay-tool--wa is-muted"
            disabled
            title={
              phoneState === 'loading'
                ? 'Consultando el teléfono del jugador'
                : phoneState === 'error'
                  ? 'No se pudo consultar el teléfono'
                  : 'Sin teléfono en el perfil del jugador'
            }
          >
            WhatsApp
          </button>
        )}
      </div>
      {playerPhone ? (
        <p className="dash-booking-pay-link-contact">
          WhatsApp al jugador de la reserva: <strong>{playerPhone}</strong>
        </p>
      ) : phoneState === 'loading' ? (
        <p className="dash-booking-pay-link-contact">Consultando el contacto del jugador…</p>
      ) : phoneState === 'error' ? (
        <p className="dash-booking-pay-link-contact is-warn">
          No pudimos consultar el teléfono del jugador.{' '}
          {onRetryPhone ? (
            <button type="button" className="dash-pay-tool" onClick={onRetryPhone}>
              Reintentar
            </button>
          ) : null}
        </p>
      ) : (
        <p className="dash-booking-pay-link-contact is-warn">
          El jugador no tiene teléfono en su perfil; agrega el número en la cuenta para enviar por
          WhatsApp.
        </p>
      )}
      {emailAction ? (
        <div className="dash-booking-pay-link-footer">
          <button
            type="button"
            className="dash-booking-pay-link-mail"
            disabled={emailAction.pending || emailAction.disabled}
            onClick={emailAction.onSend}
          >
            {emailAction.pending ? 'Enviando correo…' : 'Enviar enlace por correo'}
          </button>
          {emailAction.disabledHint ? (
            <p className="dash-payment-reminder-hint">{emailAction.disabledHint}</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}