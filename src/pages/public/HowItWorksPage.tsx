import { PublicLink } from '../../components/public/PublicLayout';
import { usePageMeta } from '../../public/pageMeta';

/**
 * Cómo funciona (`/como-funciona`): un recorrido por jugador y otro por sede.
 * Los pasos describen flujos que existen en el repositorio (alta de sede,
 * espacios y precios, reservas, enlace de pago, recordatorios y recaudo).
 */
export function HowItWorksPage() {
  usePageMeta({
    title: 'Cómo funciona · Global Sport',
    description:
      'Cómo reservar una cancha como jugador y cómo administrar una sede: alta, espacios y horarios, reservas, enlace de pago, recordatorios y recaudo.',
    path: '/como-funciona',
  });

  return (
    <div className="site-page site-page-narrow">
      <header className="site-page-head">
        <p className="eyebrow">Cómo funciona</p>
        <h1>Dos recorridos, una misma reserva</h1>
        <p className="site-section-lede">
          Un camino para quien juega y otro para quien administra la sede. Los dos se encuentran en
          la misma reserva, con su estado y su pago.
        </p>
        <nav className="site-anchor-nav" aria-label="Ir al recorrido">
          <a href="#jugador">Jugador</a>
          <a href="#dueno">Dueño de sede</a>
        </nav>
      </header>

      <section className="site-section" id="jugador" aria-labelledby="jugador-titulo">
        <h2 id="jugador-titulo">Si vas a jugar</h2>
        <ol className="site-steps">
          <li>
            <h3>Crea tu cuenta</h3>
            <p>Regístrate con tu correo y verifícalo, o entra con tu cuenta de Google.</p>
          </li>
          <li>
            <h3>Encuentra sede y horario</h3>
            <p>Consulta las sedes disponibles y las franjas libres de cada espacio.</p>
          </li>
          <li>
            <h3>Reserva la franja</h3>
            <p>Elige el espacio y la hora. La reserva queda registrada con su código.</p>
          </li>
          <li>
            <h3>Paga</h3>
            <p>
              Con tarjeta desde el enlace público de la reserva, por transferencia o en efectivo en
              la sede cuando esté habilitado.
            </p>
          </li>
          <li>
            <h3>Vuelve a tu reserva</h3>
            <p>
              Desde tu cuenta revisas el estado y retomas el pago si quedó pendiente, sin volver a
              registrarte.
            </p>
          </li>
        </ol>
        <PublicLink to="/registro" variant="primary">
          Crear mi cuenta
        </PublicLink>
      </section>

      <section className="site-section" id="dueno" aria-labelledby="dueno-titulo">
        <h2 id="dueno-titulo">Si administras una sede</h2>
        <ol className="site-steps">
          <li>
            <h3>Registra la sede</h3>
            <p>
              Nombre, ciudad, deporte principal, correo y teléfono de contacto, y la llave de
              transferencias de tu cuenta de recaudo.
            </p>
          </li>
          <li>
            <h3>Publica tus espacios</h3>
            <p>Configura canchas, horarios y precios para que el jugador vea la disponibilidad real.</p>
          </li>
          <li>
            <h3>Recibe reservas</h3>
            <p>Cada reserva llega al panel con su código, su franja y su estado de pago.</p>
          </li>
          <li>
            <h3>Cobra</h3>
            <p>
              Comparte el enlace de pago por WhatsApp o por correo, o registra el pago en efectivo
              de la sede.
            </p>
          </li>
          <li>
            <h3>Sigue el recaudo</h3>
            <p>
              Consulta los pagos por medio y por periodo, y envía recordatorios a las reservas que
              siguen pendientes.
            </p>
          </li>
        </ol>
        <div className="site-inline-actions">
          <PublicLink to="/unete" variant="primary">
            Unir mi sede
          </PublicLink>
          <PublicLink to="/faq">Ver preguntas frecuentes</PublicLink>
        </div>
      </section>
    </div>
  );
}
