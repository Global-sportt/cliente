import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { Field } from '../../components/Field';
import { ESTABLISHMENT_SPORT_LABELS, ESTABLISHMENT_SPORT_VALUES } from '../../lib/establishmentSport';
import {
  joinLeadMessage,
  joinLeadSchema,
  submitJoinLead,
  type JoinLeadValues,
} from '../../public/joinLead';
import { usePageMeta } from '../../public/pageMeta';
import {
  CREATE_ESTABLISHMENT_CTA_PATH,
  joinLeadsEndpoint,
  mailtoUrl,
  publicContact,
  whatsappChatUrl,
} from '../../public/siteConfig';

type SubmitState =
  | { kind: 'idle' }
  | { kind: 'sending' }
  | { kind: 'sent' }
  | { kind: 'handoff'; values: JoinLeadValues }
  | { kind: 'error'; message: string };

/**
 * Únete (`/unete`): formulario para sedes interesadas.
 *
 * El agradecimiento solo aparece cuando el envío configurado respondió bien. Si
 * no hay destino configurado, se ofrece el mensaje listo para correo o WhatsApp
 * en vez de fingir que la solicitud se registró.
 */
export function JoinPage() {
  const endpoint = joinLeadsEndpoint();
  const [state, setState] = useState<SubmitState>({ kind: 'idle' });

  usePageMeta({
    title: 'Únete como sede · Global Sport',
    description:
      'Suma tu sede deportiva a Global Sport: cuéntanos el negocio, la ciudad, los deportes y tu contacto. Te acompañamos en el alta.',
    path: '/unete',
  });

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<JoinLeadValues>({
    resolver: zodResolver(joinLeadSchema),
    defaultValues: {
      businessName: '',
      city: '',
      sports: [],
      contactName: '',
      contactEmail: '',
      contactPhone: '',
      consent: false,
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    setState({ kind: 'sending' });
    try {
      const result = await submitJoinLead(values, { endpoint });
      setState(result === 'sent' ? { kind: 'sent' } : { kind: 'handoff', values });
    } catch (error) {
      setState({
        kind: 'error',
        message:
          error instanceof Error
            ? error.message
            : 'No pudimos enviar la solicitud. Inténtalo de nuevo.',
      });
    }
  });

  if (state.kind === 'sent') {
    return <JoinThankYou />;
  }

  return (
    <div className="site-page site-page-narrow">
      <header className="site-page-head">
        <p className="eyebrow">Únete</p>
        <h1>Suma tu sede a Global Sport</h1>
        <p className="site-section-lede">
          Cuéntanos de tu negocio y te contactamos para coordinar el alta. Si ya tienes tu cuenta
          creada, puedes registrar la sede tú mismo.
        </p>
        <p className="site-hero-note">
          <Link to={CREATE_ESTABLISHMENT_CTA_PATH}>Crear establecimiento</Link>
        </p>
      </header>

      <form className="site-form" onSubmit={onSubmit} noValidate>
        <fieldset className="site-fieldset">
          <legend>Tu negocio</legend>
          <div className="form-grid">
            <Field
              label="Nombre del negocio"
              type="text"
              autoComplete="organization"
              placeholder="Canchas El Estadio"
              error={errors.businessName?.message}
              {...register('businessName')}
            />
            <Field
              label="Ciudad"
              type="text"
              autoComplete="address-level2"
              placeholder="Bogotá"
              error={errors.city?.message}
              {...register('city')}
            />
          </div>
        </fieldset>

        <fieldset className="site-fieldset">
          <legend>Deportes que ofreces</legend>
          <p className="site-fieldset-hint">Elige todos los que apliquen.</p>
          <div className="site-check-grid">
            {ESTABLISHMENT_SPORT_VALUES.map((sport) => (
              <label key={sport} className="site-check">
                <input type="checkbox" value={sport} {...register('sports')} />
                <span>{ESTABLISHMENT_SPORT_LABELS[sport]}</span>
              </label>
            ))}
          </div>
          {errors.sports?.message && (
            <p className="field-error" role="alert">
              {errors.sports.message}
            </p>
          )}
        </fieldset>

        <fieldset className="site-fieldset">
          <legend>Contacto</legend>
          <div className="form-grid">
            <Field
              label="Nombre de la persona de contacto"
              type="text"
              autoComplete="name"
              error={errors.contactName?.message}
              {...register('contactName')}
            />
            <Field
              label="Teléfono o WhatsApp"
              type="tel"
              autoComplete="tel"
              placeholder="+57 300 000 0000"
              error={errors.contactPhone?.message}
              {...register('contactPhone')}
            />
          </div>
          <Field
            label="Correo de contacto"
            type="email"
            autoComplete="email"
            placeholder="contacto@sede.com"
            error={errors.contactEmail?.message}
            {...register('contactEmail')}
          />
        </fieldset>

        <div className={`site-consent${errors.consent ? ' site-consent-invalid' : ''}`}>
          <label className="site-check">
            <input type="checkbox" {...register('consent')} />
            <span>
              Autorizo el tratamiento de mis datos personales conforme al{' '}
              <Link to="/tratamiento-de-datos">aviso de tratamiento de datos</Link> y a la{' '}
              <Link to="/privacidad">política de privacidad</Link>.
            </span>
          </label>
          {errors.consent?.message && (
            <p className="field-error" role="alert">
              {errors.consent.message}
            </p>
          )}
        </div>

        <button className="button button-primary site-form-submit" type="submit" disabled={state.kind === 'sending'}>
          {state.kind === 'sending' ? 'Enviando…' : 'Enviar solicitud'}
        </button>

        {state.kind === 'error' && (
          <p className="field-error" role="alert">
            {state.message}
          </p>
        )}

        {state.kind === 'handoff' && <HandoffNotice values={state.values} />}
      </form>
    </div>
  );
}

function HandoffNotice({ values }: { values: JoinLeadValues }) {
  const { email } = publicContact();
  const message = joinLeadMessage(values);
  const mail = mailtoUrl('Quiero sumar mi sede a Global Sport', message);
  const whatsapp = whatsappChatUrl(message);

  return (
    <section className="site-notice" aria-labelledby="handoff-titulo">
      <h2 id="handoff-titulo">El envío en línea todavía no está habilitado</h2>
      <p>
        Tu solicitud está completa, pero este formulario aún no tiene un destino configurado. Envía
        el mismo mensaje por correo o WhatsApp y la recibimos igual.
      </p>
      <div className="site-inline-actions">
        {mail && (
          <a className="button button-primary" href={mail}>
            Enviar por correo{email ? ` a ${email}` : ''}
          </a>
        )}
        {whatsapp && (
          <a className="button button-ghost" href={whatsapp} target="_blank" rel="noopener noreferrer">
            Enviar por WhatsApp
            <span className="visually-hidden"> (se abre en una pestaña nueva)</span>
          </a>
        )}
        {!mail && !whatsapp && <Link to="/contacto">Ver canales de contacto</Link>}
      </div>
    </section>
  );
}

function JoinThankYou() {
  return (
    <div className="site-page site-page-narrow">
      <section className="site-notice site-notice-success" aria-labelledby="gracias-titulo">
        <p className="eyebrow">Solicitud recibida</p>
        <h1 id="gracias-titulo">Gracias, ya tenemos tus datos</h1>
        <p>
          Vamos a revisar la información de tu sede y te escribiremos al contacto que dejaste para
          coordinar el alta.
        </p>
        <div className="site-inline-actions">
          <Link className="button button-primary" to={CREATE_ESTABLISHMENT_CTA_PATH}>
            Crear establecimiento
          </Link>
          <Link className="button button-ghost" to="/como-funciona">
            Ver cómo funciona
          </Link>
        </div>
      </section>
    </div>
  );
}
