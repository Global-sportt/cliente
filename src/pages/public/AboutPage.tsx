import { PublicLink } from '../../components/public/PublicLayout';
import { publicContact } from '../../public/siteConfig';
import { usePageMeta } from '../../public/pageMeta';

/**
 * Quiénes somos (`/quienes-somos`).
 *
 * Página pensada para buscadores: título y descripción propios, un solo `h1`,
 * contenido en secciones con `h2`. No incluye fundación, equipo, cifras de
 * usuarios ni testimonios porque el repositorio no tiene esos datos.
 */
export function AboutPage() {
  const { location } = publicContact();

  usePageMeta({
    title: 'Quiénes somos · Global Sport',
    description:
      'Global Sport es una plataforma para descubrir sedes deportivas, reservar canchas y pagar en línea en Colombia. También da a las sedes un panel para gestionar espacios, reservas y recaudo.',
    path: '/quienes-somos',
  });

  return (
    <div className="site-page site-page-narrow">
      <header className="site-page-head">
        <p className="eyebrow">Quiénes somos</p>
        <h1>Canchas disponibles, reservas claras</h1>
        <p className="site-section-lede">
          Global Sport conecta a quienes juegan con las sedes deportivas que tienen cupo, y le da a
          cada sede las herramientas para administrar su operación sin depender del teléfono.
        </p>
      </header>

      <section className="site-section" aria-labelledby="que-hacemos">
        <h2 id="que-hacemos">Qué hacemos</h2>
        <p>
          Reunimos en una sola plataforma tres cosas que hoy viven separadas: el catálogo de sedes y
          horarios, la reserva de la franja y el pago. El jugador encuentra, reserva y paga; la sede
          publica sus espacios, recibe las reservas y concilia su recaudo.
        </p>
        <p>
          El cobro ocurre entre el jugador y la sede. La plataforma registra la reserva y ofrece los
          medios de pago; no organiza los eventos ni administra las instalaciones.
        </p>
      </section>

      <section className="site-section" aria-labelledby="como-trabajamos">
        <h2 id="como-trabajamos">Cómo trabajamos</h2>
        <ul className="site-list site-list-spaced">
          <li>
            <strong>Datos a la vista.</strong> El estado de cada reserva, su medio de pago y su
            monto quedan registrados para el jugador y para la sede.
          </li>
          <li>
            <strong>Pagos sin guardar tarjetas.</strong> El checkout lo opera el proveedor de pagos;
            la plataforma no almacena números de tarjeta.
          </li>
          <li>
            <strong>Documentos versionados.</strong> Los textos legales publican versión y fecha, y
            avisan mientras siguen en revisión.
          </li>
        </ul>
      </section>

      <section className="site-section" aria-labelledby="donde-estamos">
        <h2 id="donde-estamos">Dónde estamos</h2>
        <p>
          {location
            ? `Operamos en ${location}.`
            : 'Operamos en Colombia. La cobertura por ciudad se publica a medida que se suman sedes.'}
        </p>
        <p>
          Si tienes una sede y quieres sumarte, el primer paso es contar tus datos en el formulario
          de sedes interesadas.
        </p>
        <div className="site-inline-actions">
          <PublicLink to="/unete" variant="primary">
            Unir mi sede
          </PublicLink>
          <PublicLink to="/contacto">Escribir al equipo</PublicLink>
        </div>
      </section>
    </div>
  );
}
