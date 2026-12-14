import hero from '../../assets/hero.jpg';
import { PublicLink } from '../../components/public/PublicLayout';
import { usePageMeta } from '../../public/pageMeta';

/**
 * Bienvenida pública (`/`) para visitantes sin sesión.
 *
 * Solo afirma lo que el producto hace hoy: buscar sede y horario, reservar,
 * pagar con tarjeta o en efectivo y administrar la sede desde el panel. Sin
 * cifras, testimonios ni clientes: no hay datos verificados en el repositorio.
 */
export function WelcomePage() {
  usePageMeta({
    title: 'Global Sport · Reserva canchas deportivas en Colombia',
    description:
      'Encuentra sedes deportivas, revisa horarios y reserva tu cancha con pago en línea. Las sedes administran espacios, reservas y recaudo en un solo panel.',
    path: '/',
  });

  return (
    <div className="site-page">
      <section className="site-hero" aria-labelledby="bienvenida-titulo">
        <div className="site-hero-copy">
          <p className="eyebrow">Colombia</p>
          <h1 id="bienvenida-titulo">Reserva tu cancha sin llamadas.</h1>
          <p className="site-hero-lede">
            Encuentra sedes deportivas, revisa los horarios disponibles y paga tu reserva en el
            mismo lugar. Si administras una sede, espacios, reservas y recaudo quedan en un panel.
          </p>
          <div className="site-hero-actions">
            <PublicLink to="/registro" variant="primary">
              Crear mi cuenta
            </PublicLink>
            <PublicLink to="/unete" variant="ghost">
              Tengo una sede
            </PublicLink>
          </div>
          <p className="site-hero-note">
            ¿Ya tienes cuenta? <PublicLink to="/login">Inicia sesión</PublicLink>
          </p>
        </div>
        <div className="site-hero-visual">
          <img src={hero} alt="" className="site-hero-image" />
        </div>
      </section>

      <section className="site-section" aria-labelledby="servicios-titulo">
        <header className="site-section-head">
          <p className="eyebrow">Servicios</p>
          <h2 id="servicios-titulo">Todo el ciclo de la reserva, en un solo lugar</h2>
          <p className="site-section-lede">
            Cada parte de la reserva tiene su herramienta: descubrir la sede, elegir la franja,
            pagar y conciliar el recaudo.
          </p>
        </header>

        <ul className="site-card-grid">
          <li className="site-card">
            <h3>Encontrar y reservar</h3>
            <p>
              Consulta las sedes disponibles, elige tu franja y confirma la reserva desde la
              cuenta del jugador.
            </p>
          </li>
          <li className="site-card">
            <h3>Pagar como prefieras</h3>
            <p>
              Pago con tarjeta en el checkout del proveedor de pagos, transferencia o efectivo en
              la sede. La plataforma no guarda los datos de la tarjeta.
            </p>
          </li>
          <li className="site-card">
            <h3>Administrar la sede</h3>
            <p>
              Espacios, horarios, precios, reservas y recaudo desde el panel, con recordatorios de
              pago por WhatsApp cuando una reserva sigue pendiente.
            </p>
          </li>
        </ul>
      </section>

      <section className="site-section site-split" aria-labelledby="jugadores-titulo">
        <div className="site-panel">
          <p className="eyebrow">Para jugadores</p>
          <h2 id="jugadores-titulo">De la búsqueda a la cancha</h2>
          <ul className="site-list">
            <li>Revisa sedes y horarios antes de reservar.</li>
            <li>Paga con tarjeta desde el enlace público de la reserva, sin crear otra cuenta.</li>
            <li>Consulta y gestiona tus reservas desde tu cuenta.</li>
          </ul>
          <PublicLink to="/como-funciona">Ver cómo funciona</PublicLink>
        </div>

        <div className="site-panel site-panel-accent">
          <p className="eyebrow">Para sedes</p>
          <h2>Tu operación, ordenada</h2>
          <ul className="site-list">
            <li>Registra la sede con su llave de transferencias y sus canchas.</li>
            <li>Define horarios y precios por espacio.</li>
            <li>Recibe reservas y sigue el recaudo por medio de pago.</li>
          </ul>
          <PublicLink to="/unete">Únete como sede</PublicLink>
        </div>
      </section>

      <section className="site-cta" aria-labelledby="cta-titulo">
        <div>
          <h2 id="cta-titulo">¿Administras una cancha?</h2>
          <p>
            Cuéntanos de tu sede y te acompañamos en el alta: datos del negocio, ciudad, deportes y
            contacto.
          </p>
        </div>
        <div className="site-cta-actions">
          <PublicLink to="/unete" variant="primary">
            Quiero unirme
          </PublicLink>
          <PublicLink to="/contacto" variant="ghost">
            Hablar con el equipo
          </PublicLink>
        </div>
      </section>
    </div>
  );
}
