import { useEffect, useRef, useState, type ReactNode } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import {
  ApiError,
  currentSessionVersion,
  login as apiLogin,
  type LoginGuard,
} from '../api/client';
import {
  establishmentKeys,
  fetchMyEstablishments,
  type MyEstablishment,
} from '../api/establishments';
import {
  createPortalEstablishment,
  isAccountAlreadyExists,
  isIdempotencyKeyReused,
  isSessionChanged,
  isSlugTaken,
  onboardOwner,
  type OwnerOnboardingResult,
} from '../api/portal';
import type { PublicUser } from '../api/types';
import { useAuth } from '../auth/AuthProvider';
import { CREATE_ESTABLISHMENT_PATH } from '../auth/managedEstablishments';
import { SessionRestoreError } from '../auth/SessionRestoreError';
import { useMemberships } from '../auth/useMemberships';
import { Alert } from '../components/Alert';
import { PlanLimitNotice } from '../components/PlanLimitNotice';
import { planLimitProblem } from '../lib/planLimit';
import { Field } from '../components/Field';
import { FullPageLoader } from '../components/FullPageLoader';
import { RegisterUserLayout } from '../components/RegisterUserLayout';
import { selectEstablishment } from '../dashboard/activeVenue';
import {
  establishmentAttemptFor,
  clearEstablishmentAttempt,
  clearEstablishmentAttemptIfCurrent,
  readEstablishmentAttempt,
  type PendingEstablishmentAttempt,
} from '../lib/onboardingAttempt';
import {
  clearEstablishmentConfirmationIfKey,
  readEstablishmentConfirmation,
  saveEstablishmentConfirmation,
  type EstablishmentConfirmation,
} from '../lib/establishmentConfirmation';
import {
  adoptEstablishmentDraft,
  clearEstablishmentDraftIfCurrent,
  consumeAlternativeDraft,
  discardAlternativeDraft,
  readAlternativeDraft,
  readEstablishmentDraft,
  saveEstablishmentDraft,
  stashAlternativeDraft,
} from '../lib/onboardingDraft';
import {
  ownerAccountSchema,
  ownerEstablishmentSchema,
  type OwnerAccountValues,
  type OwnerEstablishmentValues,
} from '../lib/schemas';
import { slugifyEstablishmentName } from '../lib/slugify';

const EMPTY_ESTABLISHMENT: OwnerEstablishmentValues = {
  name: '',
  slug: '',
  timezone: 'America/Bogota',
  currency: 'COP',
  transferKey: '',
};

const EMPTY_ACCOUNT: OwnerAccountValues = {
  nationalId: '',
  email: '',
  displayName: '',
  password: '',
  confirmPassword: '',
  terms: false,
};

type WizardStep = 'establishment' | 'account';

/**
 * La API responde 409 por slug ocupado o por reutilizar la clave de
 * idempotencia con otros datos (ya hay una sede con ese identificador creada
 * por esta cuenta). En ambos casos el campo a corregir es el mismo.
 */
function slugConflictMessage(failure: unknown): string {
  return isIdempotencyKeyReused(failure)
    ? 'Ya creaste una sede con ese identificador. Revisa tu panel o elige otro.'
    : 'Ese identificador ya está en uso. Elige otro.';
}

const VENUE_FIELDS = [
  'name',
  'slug',
  'timezone',
  'currency',
  'transferKey',
] as const;

type VenueField = (typeof VENUE_FIELDS)[number];

function isVenueField(value: unknown): value is VenueField {
  return (
    typeof value === 'string' &&
    (VENUE_FIELDS as readonly string[]).includes(value)
  );
}

/**
 * Lectura fresca de las membresías/sedes de la cuenta y comprobación de que la
 * sede recién creada ya está en la lista.
 *
 * La caché no sirve para adoptar un alta: se cancela cualquier lectura en vuelo
 * y se pide al servidor con `staleTime: 0`, actualizando la misma clave que usa
 * el panel. Si la petición falla, el error se propaga; si la lista todavía no
 * incluye la sede, la lectura está obsoleta y también se propaga. Quien llama
 * conserva el acuse del 201 y ofrece reintentar, nunca un segundo POST.
 */
export async function ensureEstablishmentListed(
  queryClient: QueryClient,
  establishmentId: string,
): Promise<void> {
  await queryClient.cancelQueries({ queryKey: establishmentKeys.mine });
  const memberships = await queryClient.fetchQuery({
    queryKey: establishmentKeys.mine,
    queryFn: fetchMyEstablishments,
    staleTime: 0,
    // El reintento es explícito de la persona (botón), no un bucle silencioso
    // que retrase el aviso.
    retry: false,
  });
  if (!memberships.some((membership) => membership.id === establishmentId)) {
    throw new Error('La sede todavía no aparece en tus sedes.');
  }
}

/**
 * Alta de sede del portal.
 *
 * Anónimo: primero la sede (único borrador persistido en sessionStorage),
 * después la cuenta. Un solo POST crea dueño y sede juntos.
 * Autenticado: muestra los roles/sedes de la cuenta y crea la sede a nombre
 * de la sesión actual.
 */
export function CreateEstablishmentPage() {
  const { status, user } = useAuth();

  if (status === 'loading') return <FullPageLoader />;
  if (status === 'restore-error') return <SessionRestoreError />;
  // `key` por cuenta: al cambiar de sesión en la misma pestaña el asistente se
  // reinicia y no conserva ni muestra el formulario de la cuenta anterior.
  if (status === 'authenticated' && user) {
    return <VenueForSession key={user.id} user={user} />;
  }
  return <NewOwnerWizard />;
}

/* ------------------------------------------------------------------ */
/* Cuenta existente: una sola sede, sin pedir contraseña               */
/* ------------------------------------------------------------------ */

function VenueForSession({ user }: { user: PublicUser }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { memberships, isLoading, error, refetch } = useMemberships();
  const [initialDraft] = useState(() => adoptEstablishmentDraft(user.id));
  /**
   * Respaldo del traspaso anónimo que llegó cuando la cuenta ya tenía un
   * borrador propio: no se descarta en silencio, el asistente lo ofrece.
   */
  const [alternative, setAlternative] =
    useState<OwnerEstablishmentValues | null>(() =>
      readAlternativeDraft(user.id),
    );
  const [problem, setProblem] = useState<unknown>(null);
  /** Acuse de un 201 que no se pudo adoptar en su momento (salida o fallo). */
  const [confirmation, setConfirmation] =
    useState<EstablishmentConfirmation | null>(() =>
      readEstablishmentConfirmation(user.id),
    );
  /** Intento de la cuenta sin respuesta confirmada (timeout, red, salida). */
  const [pendingAttempt, setPendingAttempt] =
    useState<PendingEstablishmentAttempt | null>(() =>
      readEstablishmentAttempt(user.id),
    );
  const [notice, setNotice] = useState<string | null>(null);
  const [adopting, setAdopting] = useState(false);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const {
    register,
    handleSubmit,
    watch,
    getValues,
    setValue,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<OwnerEstablishmentValues>({
    resolver: zodResolver(ownerEstablishmentSchema),
    defaultValues: initialDraft ?? EMPTY_ESTABLISHMENT,
  });
  const [slugTouched, setSlugTouched] = useState(initialDraft !== null);
  const nameValue = watch('name');

  useEffect(() => {
    if (slugTouched) return;
    setValue('slug', slugifyEstablishmentName(nameValue || ''), {
      shouldValidate: Boolean(nameValue?.trim()),
    });
  }, [nameValue, setValue, slugTouched]);

  const onSubmit = handleSubmit(async (values) => {
    setProblem(null);
    setNotice(null);
    // El intento guarda cuerpo y clave exactos de esta cuenta: si la respuesta
    // se pierde, reintentar recupera el alta original en vez de duplicarla.
    const attempt = establishmentAttemptFor(user.id, values);
    const sessionAtSubmit = currentSessionVersion();
    saveEstablishmentDraft(attempt.input, user.id);
    setPendingAttempt(attempt);
    try {
      const created = await createPortalEstablishment(
        attempt.input,
        attempt.idempotencyKey,
      );
      // El acuse se guarda antes de tocar el intento o el borrador: la sede ya
      // existe y, si la pestaña se fue o la adopción falla, la misma cuenta lo
      // recupera al volver sin un segundo POST.
      const saved: EstablishmentConfirmation = {
        userId: user.id,
        establishmentId: created.id,
        idempotencyKey: attempt.idempotencyKey,
        name: attempt.input.name,
        startedAt: attempt.startedAt,
      };
      // Un 201 de un intento que ya fue reemplazado no registra acuse: la
      // cuenta está trabajando sobre un alta nueva. Y el acuse de un intento
      // anterior nunca pisa el de un alta posterior de la misma cuenta, aunque
      // su respuesta llegue más tarde o después de una recarga.
      const vigente = readEstablishmentAttempt(user.id);
      const previous = readEstablishmentConfirmation(user.id);
      const replacesNewer = Boolean(
        previous &&
          previous.idempotencyKey !== attempt.idempotencyKey &&
          previous.startedAt > attempt.startedAt,
      );
      if (
        !replacesNewer &&
        (!vigente || vigente.idempotencyKey === attempt.idempotencyKey)
      ) {
        saveEstablishmentConfirmation(saved);
      }
      // Solo se consume el intento y el borrador que produjeron este 201.
      clearEstablishmentAttemptIfCurrent(user.id, attempt.idempotencyKey);
      clearEstablishmentDraftIfCurrent(attempt.input, user.id);

      if (!alive.current) return;
      setPendingAttempt(readEstablishmentAttempt(user.id));
      if (currentSessionVersion() !== sessionAtSubmit) return;
      try {
        // Lectura fresca de verdad: la sede ya existe y la lista del panel
        // tiene que mostrarla antes de adoptarla.
        await ensureEstablishmentListed(queryClient, created.id);
      } catch {
        // La sede existe; solo falló (o está obsoleta) la lectura del panel.
        // El acuse queda para que «Continuar al panel» lo reintente, sin un
        // segundo POST.
        if (!alive.current) return;
        setConfirmation(readEstablishmentConfirmation(user.id));
        setProblem(
          new Error(
            'La sede se creó, pero tu lista de sedes todavía no la muestra. Intenta continuar.',
          ),
        );
        return;
      }
      // La sesión pudo cambiar durante la invalidación: no se adopta la sede
      // ni se navega a nombre de otra cuenta.
      if (!alive.current || currentSessionVersion() !== sessionAtSubmit) return;
      selectEstablishment(created.id);
      clearEstablishmentConfirmationIfKey(user.id, attempt.idempotencyKey);
      // `navigate` puede devolver una promesa (router de datos): se espera para
      // no dejar la navegación sin manejar dentro del flujo de creación.
      await navigate('/panel', { replace: true });
    } catch (failure) {
      // La respuesta pertenece a una sesión que ya no es la actual: no se
      // adopta ni se muestra a la cuenta que ahora usa la pestaña.
      if (!alive.current || isSessionChanged(failure)) return;
      if (isSlugTaken(failure) || isIdempotencyKeyReused(failure)) {
        setError('slug', {
          message: slugConflictMessage(failure),
        });
        return;
      }
      if (failure instanceof ApiError && failure.status === 0) {
        // Sin respuesta no sabemos si la API creó la sede: el intento exacto
        // sigue guardado para recuperarlo o descartarlo a mano.
        setPendingAttempt(readEstablishmentAttempt(user.id) ?? attempt);
        setNotice(
          'No sabemos si la sede se creó. Puedes recuperar el intento exacto (mismo cuerpo y clave) o descartarlo antes de editar.',
        );
      }
      setProblem(
        failure instanceof ApiError
          ? failure
          : new Error('No pudimos crear la sede. Intenta de nuevo.'),
      );
    }
  });

  /** Recupera datos y clave exactos del intento incierto de la cuenta. */
  const recoverAttempt = () => {
    if (!pendingAttempt) return;
    reset(pendingAttempt.input);
    setSlugTouched(true);
    setProblem(null);
    setNotice(
      'Recuperamos el intento original: al enviar se reutiliza su clave exacta.',
    );
  };

  /** Descarta explícitamente el intento incierto; el próximo envío estrena clave. */
  const discardAttempt = () => {
    if (!pendingAttempt) return;
    clearEstablishmentAttempt(user.id);
    setPendingAttempt(null);
    setNotice(
      'Descartamos el intento anterior. El próximo envío registrará de nuevo el alta.',
    );
  };

  /**
   * Trae el respaldo alternativo al formulario intercambiándolo con la edición
   * ACTUAL (no con el borrador guardado).
   *
   * La edición actual se valida ANTES de consumir el respaldo: si no es una
   * sede válida, el respaldo sigue disponible, se muestran los errores de sus
   * campos y no se toca nada. Cuando es válida, el respaldo pasa al formulario
   * y lo que la persona estaba editando ocupa el lugar del respaldo, así que se
   * puede volver a él.
   */
  const recoverAlternative = () => {
    if (!readAlternativeDraft(user.id)) return;
    const edited = ownerEstablishmentSchema.safeParse(getValues());
    if (!edited.success) {
      for (const issue of edited.error.issues) {
        const field = issue.path[0];
        if (isVenueField(field)) {
          setError(field, { type: 'manual', message: issue.message });
        }
      }
      setProblem(null);
      setNotice(
        'Revisa los datos de la sede: el respaldo sigue disponible cuando el formulario sea válido.',
      );
      return;
    }

    const recovered = consumeAlternativeDraft(user.id);
    if (!recovered) return;
    if (JSON.stringify(edited.data) !== JSON.stringify(recovered)) {
      stashAlternativeDraft(user.id, edited.data);
    }
    saveEstablishmentDraft(recovered, user.id);
    reset(recovered);
    setSlugTouched(true);
    setProblem(null);
    setAlternative(readAlternativeDraft(user.id));
    setNotice(
      'Recuperamos el respaldo. El borrador que tenías queda en su lugar, por si lo prefieres.',
    );
  };

  /**
   * Descarta el respaldo alternativo; el borrador activo no se toca. Si el
   * navegador no dejó borrarlo, se dice tal cual: no se anuncia un descarte que
   * el almacén conserva (la marca en memoria evita que reaparezca aquí).
   */
  const discardAlternative = () => {
    if (!readAlternativeDraft(user.id)) return;
    const removed = discardAlternativeDraft(user.id);
    setAlternative(readAlternativeDraft(user.id));
    setNotice(
      removed
        ? 'Descartamos el respaldo. Tu borrador actual sigue guardado.'
        : 'El navegador no dejó borrar el respaldo: lo ocultamos en esta pestaña para que no vuelva a ofrecerse aquí.',
    );
  };

  /**
   * Adopta el acuse de un 201 que quedó pendiente: refresca de verdad la lista
   * de sedes, comprueba que incluye la sede creada y abre el panel. Ni adopta
   * ni navega si la sesión cambió, y si la lectura falla o está obsoleta
   * conserva el acuse para reintentar sin un segundo POST.
   */
  const continueToPanel = async () => {
    if (!confirmation) return;
    const version = currentSessionVersion();
    setProblem(null);
    setAdopting(true);
    try {
      await ensureEstablishmentListed(queryClient, confirmation.establishmentId);
      if (!alive.current || currentSessionVersion() !== version) return;
      selectEstablishment(confirmation.establishmentId);
      clearEstablishmentConfirmationIfKey(
        user.id,
        confirmation.idempotencyKey,
      );
      setConfirmation(null);
      await navigate('/panel', { replace: true });
    } catch {
      if (!alive.current) return;
      setConfirmation(readEstablishmentConfirmation(user.id) ?? confirmation);
      setProblem(
        new Error(
          'La sede ya está creada, pero tu lista de sedes todavía no la muestra. Intenta de nuevo.',
        ),
      );
    } finally {
      if (alive.current) setAdopting(false);
    }
  };

  /** Descarta el acuse explícitamente para poder crear otra sede. */
  const discardConfirmation = () => {
    if (!confirmation) return;
    clearEstablishmentConfirmationIfKey(user.id, confirmation.idempotencyKey);
    setConfirmation(null);
  };

  return (
    <RegisterUserLayout
      title="Agrega una sede"
      subtitle="Se creará con tu cuenta y quedarás como propietario"
    >
      <AccountContext
        user={user}
        memberships={memberships}
        isLoading={isLoading}
        error={error}
        onRetry={() => void refetch()}
      />

      {planLimitProblem(problem) ? (
        <PlanLimitNotice error={problem} to="/panel/planes" />
      ) : (
        <Alert error={problem} />
      )}

      {confirmation ? (
        <section
          className="register-user-form"
          aria-labelledby="venue-created-title"
        >
          <h2 id="venue-created-title" className="onboarding-heading">
            Sede creada
          </h2>
          <p>
            La sede <strong>{confirmation.name}</strong> ya está creada con esta
            cuenta. Puedes continuar al panel sin volver a enviar el alta.
          </p>
          <button
            className="button button-primary register-user-submit"
            type="button"
            onClick={() => void continueToPanel()}
            disabled={adopting}
          >
            {adopting ? 'Abriendo el panel…' : 'Continuar al panel'}
          </button>
          <button
            className="button button-ghost register-user-submit"
            type="button"
            onClick={discardConfirmation}
            disabled={adopting}
          >
            Descartar aviso
          </button>
        </section>
      ) : (
        <form className="register-user-form" onSubmit={onSubmit} noValidate>
          <h2 className="onboarding-heading">Datos de la sede</h2>

          {pendingAttempt && (
            <div className="register-user-callout" role="note">
              <InfoIcon />
              <p>
                Hay un intento de alta anterior sin respuesta confirmada. Puedes
                recuperar sus datos y su clave exacta, o descartarlo. Si editas
                y envías, se usará una clave nueva.
              </p>
              <div className="content-actions">
                <button
                  type="button"
                  className="button button-ghost"
                  onClick={recoverAttempt}
                  disabled={isSubmitting}
                >
                  Recuperar intento
                </button>
                <button
                  type="button"
                  className="button button-ghost"
                  onClick={discardAttempt}
                  disabled={isSubmitting}
                >
                  Descartar intento
                </button>
              </div>
            </div>
          )}

          {alternative && (
            <div className="register-user-callout" role="note">
              <InfoIcon />
              <p>
                Tenemos otro borrador de sede para esta cuenta que no cupo como
                borrador activo: <strong>{alternative.name}</strong>. Puedes
                recuperarlo aquí o descartarlo; lo que ves ahora no se toca.
              </p>
              <div className="content-actions">
                <button
                  type="button"
                  className="button button-ghost"
                  onClick={recoverAlternative}
                  disabled={isSubmitting}
                >
                  Recuperar respaldo
                </button>
                <button
                  type="button"
                  className="button button-ghost"
                  onClick={discardAlternative}
                  disabled={isSubmitting}
                >
                  Descartar respaldo
                </button>
              </div>
            </div>
          )}

          {notice ? (
            <p className="onboarding-account-note" role="status">
              {notice}
            </p>
          ) : null}

          <VenueFields
            register={register}
            errors={errors}
            slugTouched={slugTouched}
            onSlugInput={() => setSlugTouched(true)}
            disabled={isSubmitting}
          />

          <div className="register-user-callout" role="note">
            <InfoIcon />
            <p>
              Crearemos una cancha principal según el deporte por defecto. Podrás
              añadir más espacios desde el panel.
            </p>
          </div>

          <button
            className="button button-primary register-user-submit"
            type="submit"
            disabled={isSubmitting}
          >
            {isSubmitting ? 'Creando sede…' : 'Crear sede'}
          </button>

          {!isSubmitting && (
            <p className="register-user-footer">
              <Link className="text-link" to="/panel">
                Cancelar
              </Link>
            </p>
          )}
        </form>
      )}
    </RegisterUserLayout>
  );
}

function AccountContext({
  user,
  memberships,
  isLoading,
  error,
  onRetry,
}: {
  user: PublicUser;
  memberships: MyEstablishment[];
  isLoading: boolean;
  error: unknown;
  onRetry: () => void;
}) {
  const name = user.displayName?.trim() || user.email;

  return (
    <section className="onboarding-account" aria-label="Tu cuenta y tus sedes">
      <p className="onboarding-account-lede">
        Crearás la sede con la cuenta <strong>{name}</strong>. No necesitas otra
        contraseña.
      </p>

      {isLoading ? (
        <p className="onboarding-account-note" role="status">
          Cargando tus roles y sedes…
        </p>
      ) : error ? (
        <div className="onboarding-account-note">
          <span>No pudimos cargar tus roles y sedes.</span>{' '}
          <button type="button" className="text-link" onClick={onRetry}>
            Reintentar
          </button>
        </div>
      ) : memberships.length === 0 ? (
        <p className="onboarding-account-note">
          Aún no administras sedes: esta será la primera.
        </p>
      ) : (
        <ul className="onboarding-memberships">
          {memberships.map((membership) => (
            <li key={membership.id}>
              <span className="onboarding-membership-name">{membership.name}</span>
              <span className="onboarding-role">{roleLabel(membership.groups)}</span>
              <span className={`onboarding-status is-${membership.status}`}>
                {statusLabel(membership.status)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Cuenta nueva: sede y cuenta en un solo envío                        */
/* ------------------------------------------------------------------ */

function NewOwnerWizard() {
  const navigate = useNavigate();
  const [draft, setDraft] = useState<OwnerEstablishmentValues | null>(() =>
    readEstablishmentDraft(),
  );
  const [step, setStep] = useState<WizardStep>(() =>
    draft ? 'account' : 'establishment',
  );
  const [problem, setProblem] = useState<unknown>(null);
  const [duplicate, setDuplicate] = useState(false);
  const [created, setCreated] = useState<{
    result: OwnerOnboardingResult;
    email: string;
  } | null>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const venueForm = useForm<OwnerEstablishmentValues>({
    resolver: zodResolver(ownerEstablishmentSchema),
    defaultValues: draft ?? EMPTY_ESTABLISHMENT,
  });
  const accountForm = useForm<OwnerAccountValues>({
    resolver: zodResolver(ownerAccountSchema),
    defaultValues: EMPTY_ACCOUNT,
  });

  const [slugTouched, setSlugTouched] = useState(draft !== null);
  const nameValue = venueForm.watch('name');

  useEffect(() => {
    if (slugTouched) return;
    venueForm.setValue('slug', slugifyEstablishmentName(nameValue || ''), {
      shouldValidate: Boolean(nameValue?.trim()),
    });
  }, [nameValue, slugTouched, venueForm]);

  const continueToAccount = venueForm.handleSubmit((values) => {
    setProblem(null);
    setDraft(saveEstablishmentDraft(values));
    setStep('account');
  });

  const editVenue = () => {
    setProblem(null);
    venueForm.reset(draft ?? EMPTY_ESTABLISHMENT);
    setStep('establishment');
  };

  const submitAccount = accountForm.handleSubmit(async (values) => {
    if (!draft) {
      setStep('establishment');
      return;
    }
    setProblem(null);
    setDuplicate(false);

    const submitted = draft;
    const sessionAtSubmit = currentSessionVersion();

    try {
      const result = await onboardOwner({
        user: {
          email: values.email,
          nationalId: values.nationalId,
          displayName: values.displayName,
          password: values.password,
        },
        establishment: { ...submitted },
      });
      // Solo se borra el borrador enviado: una respuesta tarde no borra uno
      // nuevo, ni deja datos de esta cuenta en la clave anónima para otra.
      clearEstablishmentDraftIfCurrent(submitted);

      // Respuesta abandonada: si el usuario salió de la página o la sesión
      // cambió (otra cuenta entró, se cerró sesión), no se inicia sesión con
      // las credenciales de este alta ni se muestra su correo.
      if (!alive.current) return;
      if (currentSessionVersion() !== sessionAtSubmit) return;

      // La API puede exigir verificar el correo antes de abrir sesión. Cuando
      // el login funciona, el usuario entra directo al panel con su sede.
      const outcome = await tryLogin(values.email, values.password, {
        sessionVersion: sessionAtSubmit,
        isActive: () => alive.current,
      });
      // La respuesta del login llegó tarde: la sesión de este alta no se
      // instala y aquí no se navega ni se pinta un alta que ya no es la de la
      // pestaña.
      if (outcome === 'abandoned') return;
      if (!alive.current) return;
      if (outcome === 'adopted') {
        selectEstablishment(result.establishment.id);
        await navigate('/panel', { replace: true });
        return;
      }
      setCreated({ result, email: values.email });
    } catch (failure) {
      if (!alive.current) return;
      if (isAccountAlreadyExists(failure)) {
        setDuplicate(true);
        setProblem(
          new Error(
            'Ya existe una cuenta con ese correo o esa cédula. Inicia sesión para continuar con el mismo borrador de sede.',
          ),
        );
        return;
      }
      if (isSlugTaken(failure) || isIdempotencyKeyReused(failure)) {
        venueForm.setError('slug', {
          message: slugConflictMessage(failure),
        });
        setStep('establishment');
        return;
      }
      setProblem(
        failure instanceof ApiError
          ? failure
          : new Error('No pudimos crear tu establecimiento. Intenta de nuevo.'),
      );
    }
  });

  if (created) {
    return (
      <OnboardingCreated
        name={created.result.establishment.name}
        email={created.email}
        verificationToken={created.result.dev?.verificationToken}
      />
    );
  }

  return (
    <RegisterUserLayout
      title="Crea tu establecimiento"
      subtitle={
        step === 'establishment'
          ? 'Primero tu sede; después tu cuenta'
          : 'Ya casi: crea la cuenta del propietario'
      }
    >
      <ol className="onboarding-steps" aria-label="Pasos del alta">
        <li
          className={step === 'establishment' ? 'is-current' : 'is-done'}
          aria-current={step === 'establishment' ? 'step' : undefined}
        >
          1. Sede
        </li>
        <li
          className={step === 'account' ? 'is-current' : undefined}
          aria-current={step === 'account' ? 'step' : undefined}
        >
          2. Tu cuenta
        </li>
      </ol>

      {planLimitProblem(problem) ? (
        <PlanLimitNotice error={problem} to="/planes" />
      ) : (
        <Alert error={problem} />
      )}

      {duplicate && (
        <div className="register-user-callout onboarding-duplicate" role="note">
          <InfoIcon />
          <p>
            <Link
              className="text-link"
              to="/login"
              state={{ from: CREATE_ESTABLISHMENT_PATH }}
            >
              Inicia sesión y continúa
            </Link>{' '}
            — conservamos el borrador de tu sede.
          </p>
        </div>
      )}

      {step === 'establishment' ? (
        <form className="register-user-form" onSubmit={continueToAccount} noValidate>
          <h2 className="onboarding-heading">Datos de la sede</h2>
          <VenueFields
            register={venueForm.register}
            errors={venueForm.formState.errors}
            slugTouched={slugTouched}
            onSlugInput={() => setSlugTouched(true)}
          />

          <div className="register-user-callout" role="note">
            <InfoIcon />
            <p>
              Guardamos este borrador en tu navegador. No pedimos cédula,
              correo ni contraseña todavía.
            </p>
          </div>

          <button
            className="button button-primary register-user-submit"
            type="submit"
          >
            Continuar
          </button>

          <p className="register-user-footer">
            <Link className="text-link" to="/">
              Cancelar
            </Link>
          </p>
        </form>
      ) : (
        <>
          {draft && (
            <DraftSummary
              draft={draft}
              onEdit={editVenue}
              disabled={accountForm.formState.isSubmitting}
            />
          )}

          <form className="register-user-form" onSubmit={submitAccount} noValidate>
            <h2 className="onboarding-heading">Tu cuenta</h2>

            <Field
              label={
                <>
                  Cédula
                  <RequiredMark />
                </>
              }
              type="text"
              inputMode="numeric"
              autoComplete="off"
              placeholder="Solo números"
              required
              error={accountForm.formState.errors.nationalId?.message}
              {...accountForm.register('nationalId')}
            />

            <Field
              label={
                <>
                  Correo del propietario
                  <RequiredMark />
                </>
              }
              type="email"
              autoComplete="email"
              placeholder="ejemplo@correo.com"
              required
              error={accountForm.formState.errors.email?.message}
              {...accountForm.register('email')}
            />

            <Field
              label={
                <>
                  Nombre del propietario
                  <RequiredMark />
                </>
              }
              type="text"
              autoComplete="name"
              placeholder="Ej. Camila Ríos"
              required
              hint="Se mostrará en la plataforma."
              error={accountForm.formState.errors.displayName?.message}
              {...accountForm.register('displayName')}
            />

            <div className="form-grid register-user-grid">
              <Field
                label={
                  <>
                    Contraseña
                    <RequiredMark />
                  </>
                }
                type="password"
                autoComplete="new-password"
                placeholder="Mínimo 12 caracteres"
                required
                error={accountForm.formState.errors.password?.message}
                {...accountForm.register('password')}
              />
              <Field
                label={
                  <>
                    Confirmar contraseña
                    <RequiredMark />
                  </>
                }
                type="password"
                autoComplete="new-password"
                placeholder="Repite la contraseña"
                required
                error={accountForm.formState.errors.confirmPassword?.message}
                {...accountForm.register('confirmPassword')}
              />
            </div>

            <label className="onboarding-terms">
              <input type="checkbox" {...accountForm.register('terms')} />
              <span>
                Acepto los términos y condiciones y el tratamiento de mis datos
                personales.
              </span>
            </label>
            {accountForm.formState.errors.terms?.message && (
              <span className="field-error" role="alert">
                {accountForm.formState.errors.terms.message}
              </span>
            )}

            <button
              className="button button-primary register-user-submit"
              type="submit"
              disabled={accountForm.formState.isSubmitting}
            >
              {accountForm.formState.isSubmitting
                ? 'Creando sede…'
                : 'Crear sede y cuenta'}
            </button>

            {!accountForm.formState.isSubmitting && (
              <p className="register-user-footer">
                <button type="button" className="text-link" onClick={editVenue}>
                  Volver a los datos de la sede
                </button>
                {' · '}
                <Link
                  className="text-link"
                  to="/login"
                  state={{ from: CREATE_ESTABLISHMENT_PATH }}
                >
                  ¿Ya tienes cuenta?
                </Link>
              </p>
            )}
          </form>
        </>
      )}
    </RegisterUserLayout>
  );
}

/* ------------------------------------------------------------------ */
/* Piezas compartidas                                                  */
/* ------------------------------------------------------------------ */

type EstablishmentErrors = {
  name?: { message?: string };
  slug?: { message?: string };
  timezone?: { message?: string };
  currency?: { message?: string };
  transferKey?: { message?: string };
};

function VenueFields({
  register,
  errors,
  slugTouched,
  onSlugInput,
  disabled = false,
}: {
  register: ReturnType<typeof useForm<OwnerEstablishmentValues>>['register'];
  errors: EstablishmentErrors;
  slugTouched: boolean;
  onSlugInput: () => void;
  disabled?: boolean;
}) {
  return (
    <>
      <Field
        label={
          <>
            Nombre del establecimiento
            <RequiredMark />
          </>
        }
        type="text"
        placeholder="Ej. Cancha Norte"
        required
        disabled={disabled}
        error={errors.name?.message}
        {...register('name')}
      />

      <Field
        label={
          <>
            Identificador en la URL (slug)
            <RequiredMark />
          </>
        }
        type="text"
        autoComplete="off"
        placeholder="cancha-norte"
        required
        disabled={disabled}
        hint={
          slugTouched
            ? 'Solo minúsculas, números y guiones.'
            : 'Se genera a partir del nombre; puedes editarlo.'
        }
        error={errors.slug?.message}
        {...register('slug', { onChange: onSlugInput })}
      />

      <div className="form-grid register-user-grid">
        <Field
          label={
            <>
              Zona horaria
              <RequiredMark />
            </>
          }
          type="text"
          placeholder="America/Bogota"
          required
          disabled={disabled}
          error={errors.timezone?.message}
          {...register('timezone')}
        />
        <Field
          label={
            <>
              Moneda
              <RequiredMark />
            </>
          }
          type="text"
          placeholder="COP"
          maxLength={3}
          required
          disabled={disabled}
          error={errors.currency?.message}
          {...register('currency')}
        />
      </div>

      <Field
        label={
          <>
            Llave de transferencias
            <RequiredMark />
          </>
        }
        type="text"
        autoComplete="off"
        placeholder="Dato bancario o referencia (4 a 120 caracteres)"
        required
        disabled={disabled}
        error={errors.transferKey?.message}
        {...register('transferKey')}
      />
    </>
  );
}

function DraftSummary({
  draft,
  onEdit,
  disabled = false,
}: {
  draft: OwnerEstablishmentValues;
  onEdit: () => void;
  disabled?: boolean;
}) {
  return (
    <section className="onboarding-summary" aria-label="Resumen de la sede">
      <div>
        <span>Sede</span>
        <strong>{draft.name}</strong>
      </div>
      <div>
        <span>Identificador</span>
        <code>{draft.slug}</code>
      </div>
      <div>
        <span>Zona y moneda</span>
        <strong>
          {draft.timezone} · {draft.currency}
        </strong>
      </div>
      <button
        type="button"
        className="text-link"
        onClick={onEdit}
        disabled={disabled}
      >
        Editar sede
      </button>
    </section>
  );
}

function OnboardingCreated({
  name,
  email,
  verificationToken,
}: {
  name: string;
  email: string;
  verificationToken?: string;
}) {
  return (
    <RegisterUserLayout
      title="Crea tu establecimiento"
      subtitle="Tu sede ya está creada"
    >
      <div className="register-user-success">
        <span className="success-icon" aria-hidden="true">
          ✉
        </span>
        <h2>Revisa el correo del propietario</h2>
        <p>
          Creamos <strong>{name}</strong> y enviamos un enlace de verificación a{' '}
          <strong>{email}</strong>. Verifica la cuenta e inicia sesión: entrarás
          directo al panel de tu sede.
        </p>
        {verificationToken && (
          <div className="dev-box">
            <p>Entorno de desarrollo</p>
            <a
              className="text-link"
              href={`/verify-email?token=${encodeURIComponent(verificationToken)}`}
            >
              Verificar este correo ahora
            </a>
          </div>
        )}
        <div className="register-user-success-actions">
          <Link className="button button-primary register-user-submit" to="/login">
            Ir a iniciar sesión
          </Link>
        </div>
      </div>
    </RegisterUserLayout>
  );
}

type LoginOutcome = 'adopted' | 'rejected' | 'abandoned';

/**
 * Inicia sesión con la cuenta que se acaba de crear.
 *
 * `abandoned` significa que la respuesta ya no sirve a esta pestaña: se salió
 * del alta o la sesión cambió mientras el login viajaba, así que no se instala
 * ni se anuncia nada. `rejected` es un login que la API negó (por ejemplo,
 * correo sin verificar) y mantiene el aviso de revisar el correo.
 */
async function tryLogin(
  email: string,
  password: string,
  guard: LoginGuard,
): Promise<LoginOutcome> {
  try {
    await apiLogin(email, password, guard);
    return 'adopted';
  } catch (failure) {
    // `SESSION_CHANGED` es el guardia del cliente: se salió del alta o entró
    // otra cuenta mientras el login viajaba.
    return isSessionChanged(failure) ? 'abandoned' : 'rejected';
  }
}

function roleLabel(groups: string[]): string {
  if (groups.includes('owner')) return 'Propietario';
  if (groups.includes('staff')) return 'Equipo';
  if (groups.includes('player')) return 'Jugador';
  return 'Sin rol';
}

function statusLabel(status: MyEstablishment['status']): string {
  switch (status) {
    case 'active':
      return 'Activa';
    case 'invited':
      return 'Invitada';
    case 'suspended':
      return 'Suspendida';
    case 'removed':
      return 'Retirada';
  }
}

function RequiredMark(): ReactNode {
  return (
    <span className="field-required" aria-hidden="true">
      {' '}
      *
    </span>
  );
}

function InfoIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M12 10v6M12 8h.01" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}
