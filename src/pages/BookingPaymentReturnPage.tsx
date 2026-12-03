import { Link, useParams } from 'react-router-dom';

/** Destino de retorno tras el checkout (`WEB_APP_URL/reservas/:id` en la API). */
export function BookingPaymentReturnPage() {
  const { bookingId } = useParams<{ bookingId: string }>();

  return (
    <div className="app-shell">
      <main className="app-main">
        <section className="panel dash-payment-return">
          <h1>Gracias por tu pago</h1>
          <p>
            Si DaviPay aprobó el cobro, tu reserva
            {bookingId ? <> <strong>{bookingId.slice(0, 8)}…</strong></> : null} se confirmará en
            segundos. Si cerraste el checkout sin pagar, la reserva sigue en pendiente hasta que
            expire el hold.
          </p>
          <Link className="button-primary" to="/panel/reservas">
            Volver a reservas
          </Link>
        </section>
      </main>
    </div>
  );
}