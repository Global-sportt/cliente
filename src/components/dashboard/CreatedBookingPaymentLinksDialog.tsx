import type { Booking, EstablishmentCustomer } from '../../api/venue';
import { BookingPaymentLinkField } from './BookingPaymentLinkField';
import { useModalFocus } from './useModalFocus';

export function CreatedBookingPaymentLinksDialog({
  bookings,
  playerEmail,
  serverSendsEmail = true,
  customers,
  onClose,
}: {
  bookings: Pick<Booking, 'id' | 'publicCode' | 'playerId'>[];
  /** Correo del jugador asociado; el servidor envía el enlace allí al crear con tarjeta. */
  playerEmail?: string | null;
  /** False en mock local: no hay envío real por correo. */
  serverSendsEmail?: boolean;
  /** Contactos de la sede para resolver el teléfono de cada reserva. */
  customers?: EstablishmentCustomer[];
  onClose: () => void;
}) {
  const dialogRef = useModalFocus<HTMLDivElement>({ onEscape: onClose });
  if (bookings.length === 0) return null;

  return (
    <div className="dash-modal" role="presentation" onClick={onClose}>
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="dash-modal-card dash-modal-card-wide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="created-pay-links-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="dash-modal-body">
          <header>
            <div>
              <p>Reserva con tarjeta</p>
              <h2 id="created-pay-links-title">Enlaces de pago</h2>
              <p className="dash-reservation-when">
                El cobro con tarjeta ocurre solo en la ruta pública de pago, no en el panel.
              </p>
              <p className="dash-booking-pay-delivery">
                {!serverSendsEmail ? (
                  <>
                    Modo demo: el correo no se envía desde aquí. Con la API activa, el enlace sale al
                    email del jugador al crear la reserva.
                  </>
                ) : playerEmail ? (
                  <>
                    El servidor envió el enlace al correo del jugador:{' '}
                    <strong>{playerEmail}</strong>.
                  </>
                ) : (
                  <>
                    No encontramos el correo del jugador en esta sede; comparte el enlace manualmente
                    o confirma que el cliente tenga cuenta con email.
                  </>
                )}{' '}
                También puedes usar el botón WhatsApp en cada enlace (envío automático por API llegará
                después).
              </p>
            </div>
            <button type="button" aria-label="Cerrar" onClick={onClose}>
              ×
            </button>
          </header>
          <ul className="dash-created-pay-links">
            {bookings.map((booking) => (
              <li key={booking.id}>
                <p className="dash-created-pay-links-code">{booking.publicCode}</p>
                <BookingPaymentLinkField
                  bookingId={booking.id}
                  publicCode={booking.publicCode}
                  booking={booking}
                  customers={customers}
                  compact
                />
              </li>
            ))}
          </ul>
          <button type="button" className="dash-lime" onClick={onClose}>
            Entendido
          </button>
        </div>
      </div>
    </div>
  );
}