import { Link } from 'react-router-dom';
import { usePageMeta } from '../../public/pageMeta';
import { mailtoUrl, publicContact, whatsappChatUrl } from '../../public/siteConfig';

/**
 * Contacto (`/contacto`). Correo, WhatsApp y horario salen de la configuración
 * pública: si un canal no está configurado no se muestra un dato inventado.
 */
export function ContactPage() {
  const contact = publicContact();
  const mail = mailtoUrl('Consulta desde el sitio de Global Sport');
  const whatsapp = whatsappChatUrl('Hola, quiero información de Global Sport.');
  const hasChannels = Boolean(contact.email || whatsapp || contact.hours);

  usePageMeta({
    title: 'Contacto · Global Sport',
    description:
      'Canales de atención de Global Sport: correo, WhatsApp y horario de respuesta para jugadores y sedes.',
    path: '/contacto',
  });

  return (
    <div className="site-page site-page-narrow">
      <header className="site-page-head">
        <p className="eyebrow">Contacto</p>
        <h1>Hablemos de tu reserva o de tu sede</h1>
        <p className="site-section-lede">
          Escríbenos por el canal que prefieras. Si administras una sede, cuéntanos primero los datos
          del negocio en el formulario de interesados.
        </p>
      </header>

      {hasChannels ? (
        <ul className="site-card-grid site-card-grid-2">
          {contact.email && (
            <li className="site-card">
              <h2>Correo</h2>
              <p>
                <a href={mail ?? `mailto:${contact.email}`}>{contact.email}</a>
              </p>
              <p className="site-card-note">Respondemos en el horario de atención.</p>
            </li>
          )}
          {whatsapp && (
            <li className="site-card">
              <h2>WhatsApp</h2>
              <p>
                <a href={whatsapp} target="_blank" rel="noopener noreferrer">
                  Escribir por WhatsApp
                  <span className="visually-hidden"> (se abre en una pestaña nueva)</span>
                </a>
              </p>
              <p className="site-card-note">
                {contact.whatsappDisplay
                  ? `Número publicado: ${contact.whatsappDisplay}`
                  : 'Mensajes con el equipo de atención.'}
              </p>
            </li>
          )}
          {contact.hours && (
            <li className="site-card">
              <h2>Horario de atención</h2>
              <p>{contact.hours}</p>
              {contact.location && <p className="site-card-note">{contact.location}</p>}
            </li>
          )}
        </ul>
      ) : (
        <section className="site-notice" aria-labelledby="sin-canales">
          <h2 id="sin-canales">Los canales de contacto aún no están publicados</h2>
          <p>
            Estamos configurando el correo y el WhatsApp de atención. Mientras tanto, deja tus datos
            en el formulario de sedes interesadas y te contactamos desde ahí.
          </p>
          <div className="site-inline-actions">
            <Link className="button button-primary" to="/unete">
              Déjanos tus datos
            </Link>
            <Link className="button button-ghost" to="/faq">
              Ver preguntas frecuentes
            </Link>
          </div>
        </section>
      )}

      <section className="site-section" aria-labelledby="contacto-temas">
        <h2 id="contacto-temas">Qué puedes escribirnos</h2>
        <ul className="site-list">
          <li>Dudas sobre una reserva, su estado o su pago.</li>
          <li>Problemas con el enlace de pago o con el recordatorio.</li>
          <li>Apertura de una nueva sede y revisión de sus datos.</li>
          <li>Ejercicio de derechos sobre tus datos personales.</li>
        </ul>
        <p>
          Para los datos personales, el procedimiento quedará descrito en el{' '}
          <Link to="/tratamiento-de-datos">aviso de tratamiento de datos</Link>, todavía en revisión
          legal.
        </p>
      </section>
    </div>
  );
}
