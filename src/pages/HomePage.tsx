import { useEffect, useId, useState, type ChangeEvent, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { API_BASE_URL, fetchMe } from '../api/client';
import {
  AVATAR_FILE_MESSAGES,
  BIRTH_DATE_MESSAGES,
  avatarFileProblem,
  birthDateProblem,
  replaceAvatar,
  updateMyProfile,
} from '../api/profile';
import { useAuth } from '../auth/AuthProvider';
import { Alert } from '../components/Alert';
import { ageLabel } from '../credits/creditModel';
import { dateInTimeZone } from '../dashboard/venueTime';
import { safeImageUrl } from '../lib/geo';
import { localTimeZone } from '../lib/localTimeZone';
import logo from '../assets/logo.png';

const MONTHS = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
];

/** `1995-04-23` → `23 abr 1995`; `null` cuando la fecha no existe o no vino. */
function formatBirthDate(value: string | null): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((value ?? '').trim());
  if (!match) return null;
  const month = MONTHS[Number(match[2]) - 1];
  if (!month) return null;
  return `${Number(match[3])} ${month} ${match[1]}`;
}

function initials(name: string, email: string): string {
  const source = name.trim() || email;
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function HomePage() {
  const { status, user, logout, logoutAll, refreshUser } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const photoInputId = useId();
  const birthInputId = useId();
  const [busy, setBusy] = useState<'logout' | 'all' | null>(null);
  const [problem, setProblem] = useState<unknown>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoProblem, setPhotoProblem] = useState<unknown>(null);
  const [photoNotice, setPhotoNotice] = useState<string | null>(null);
  const [birthDraft, setBirthDraft] = useState(user?.birthDate ?? '');
  const [birthBusy, setBirthBusy] = useState(false);
  const [birthProblem, setBirthProblem] = useState<unknown>(null);
  const [birthNotice, setBirthNotice] = useState<string | null>(null);

  const { data: profile } = useQuery({
    queryKey: ['me'],
    queryFn: fetchMe,
    enabled: status === 'authenticated',
    initialData: user ?? undefined,
    staleTime: 60_000,
    retry: 0,
  });

  const current = profile ?? user;
  const currentBirthDate = current?.birthDate ?? null;

  // La ficha manda: cuando la API confirma otra fecha, el borrador la sigue.
  useEffect(() => {
    setBirthDraft(currentBirthDate ?? '');
  }, [currentBirthDate]);

  if (!current) return null;

  const displayName = current.displayName ?? current.email.split('@')[0];
  const firstName = displayName.split(/\s+/)[0];
  const birthDate = formatBirthDate(current.birthDate);
  const today = dateInTimeZone(localTimeZone());
  const age = ageLabel(current.birthDate, today);
  /**
   * La foto es un dato del usuario: se pinta solo si es una URL http(s) válida.
   * Un `avatarUrl` manipulado (`javascript:`, `data:`, host ajeno con
   * credenciales) se descarta y la ficha cae al inicial en vez de cargarlo.
   */
  const avatarSrc = safeImageUrl(current.avatarUrl);

  /**
   * La foto la reemplaza el propio cliente: se firma la carga, el archivo va
   * al almacenamiento y `PATCH /me/profile` guarda la URL. La sede solo ve el
   * resultado en la ficha; ningún operador edita la foto de nadie.
   */
  const handlePhoto = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Permite volver a elegir el mismo archivo después de un error.
    event.target.value = '';
    if (!file) return;

    const invalid = avatarFileProblem(file);
    if (invalid) {
      setPhotoNotice(null);
      setPhotoProblem(new Error(AVATAR_FILE_MESSAGES[invalid]));
      return;
    }

    setPhotoBusy(true);
    setPhotoProblem(null);
    setPhotoNotice(null);
    try {
      const uploaded = await replaceAvatar(file);
      const avatarUrl = safeImageUrl(uploaded);
      if (!avatarUrl) {
        throw new Error('La API devolvió una foto con una URL no válida.');
      }
      queryClient.setQueryData(['me'], (previous: typeof current | undefined) =>
        previous ? { ...previous, avatarUrl } : previous,
      );
      await refreshUser();
      setPhotoNotice('Foto actualizada. La sede ya la ve en tu ficha.');
    } catch (failure) {
      setPhotoProblem(failure);
    } finally {
      setPhotoBusy(false);
    }
  };

  /**
   * La fecha de nacimiento también es del cliente: `PATCH /me/profile` con
   * `birthDate` en `YYYY-MM-DD`, la misma fecha que calcula la edad cumplida.
   * Si la API rechaza el cambio, la ficha conserva el valor anterior.
   */
  const handleBirthDate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBirthNotice(null);

    const invalid = birthDateProblem(birthDraft);
    if (invalid) {
      setBirthProblem(new Error(BIRTH_DATE_MESSAGES[invalid]));
      return;
    }

    setBirthBusy(true);
    setBirthProblem(null);
    try {
      const updated = await updateMyProfile({ birthDate: birthDraft.trim() });
      queryClient.setQueryData(['me'], (previous: typeof current | undefined) =>
        previous
          ? {
              ...previous,
              birthDate: updated.birthDate,
              avatarUrl: updated.avatarUrl,
            }
          : previous,
      );
      setBirthNotice('Fecha guardada.');
      try {
        await refreshUser();
      } catch {
        // La ficha ya muestra el valor que la API confirmó.
      }
    } catch (failure) {
      setBirthProblem(failure);
    } finally {
      setBirthBusy(false);
    }
  };

  const handleLogout = async () => {
    setBusy('logout');
    setProblem(null);
    try {
      await logout();
      navigate('/login', { replace: true });
    } catch (error) {
      setProblem(error);
    } finally {
      setBusy(null);
    }
  };

  const handleLogoutAll = async () => {
    if (
      !window.confirm(
        '¿Cerrar todas tus sesiones? Tendrás que iniciar sesión de nuevo en todos tus dispositivos.',
      )
    ) {
      return;
    }
    setBusy('all');
    setProblem(null);
    try {
      await logoutAll();
      navigate('/login', { replace: true });
    } catch (error) {
      setProblem(error);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-header-inner">
          <Link to="/" className="wordmark wordmark-dark" aria-label="Global Sport">
            <img className="wordmark-logo" src={logo} alt="" />
          </Link>
          <div className="app-header-actions">
            <Link className="header-link" to="/cuenta/reservas">
              Mis reservas
            </Link>
            <Link className="header-link" to="/panel">
              Panel
            </Link>
            <a
              className="header-link"
              href={`${API_BASE_URL}/docs`}
              target="_blank"
              rel="noreferrer"
            >
              API
            </a>
            <div className="user-chip">
              {avatarSrc ? (
                <img
                  className="avatar"
                  src={avatarSrc}
                  alt=""
                  referrerPolicy="no-referrer"
                />
              ) : (
                <span className="avatar avatar-fallback" aria-hidden="true">
                  {initials(displayName, current.email)}
                </span>
              )}
              <span className="user-chip-name">{displayName}</span>
            </div>
          </div>
        </div>
      </header>

      <main className="app-main">
        <section className="app-hero">
          <div>
            <p className="eyebrow">Tu cuenta</p>
            <h1>Hola, {firstName}.</h1>
            <p className="app-hero-lede">
              La autenticación ya está lista. Ahora seguimos con sedes,
              disponibilidad y reservas.
            </p>
          </div>
          <div className="session-badge">
            <span className="status-dot" aria-hidden="true" />
            <div>
              <strong>Sesión protegida</strong>
              <span>Access token de 15 min + refresh rotatorio</span>
            </div>
          </div>
        </section>

        <Alert error={problem} />

        <div className="app-grid">
          <section className="panel">
            <div className="panel-heading">
              <h2>Tu perfil</h2>
            </div>

            <div className="profile-photo">
              {avatarSrc ? (
                <img
                  className="profile-photo-image"
                  src={avatarSrc}
                  alt={`Foto de ${displayName}`}
                  referrerPolicy="no-referrer"
                />
              ) : (
                <span className="profile-photo-image profile-photo-fallback" aria-hidden="true">
                  {initials(displayName, current.email)}
                </span>
              )}
              <div className="profile-photo-actions">
                <label
                  className="button button-ghost button-compact"
                  htmlFor={photoInputId}
                  aria-disabled={photoBusy}
                >
                  {photoBusy ? 'Subiendo…' : 'Cambiar foto'}
                </label>
                <input
                  id={photoInputId}
                  className="visually-hidden"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handlePhoto}
                  disabled={photoBusy}
                />
                <p className="field-hint">
                  PNG, JPG o WebP de hasta 20 MB. La sede solo consulta tu foto:
                  nadie más la edita.
                </p>
              </div>
            </div>

            <Alert error={photoProblem} />
            {photoNotice && (
              <p className="profile-photo-notice" role="status">
                {photoNotice}
              </p>
            )}

            <form className="profile-birth" onSubmit={handleBirthDate} noValidate>
              <div className="field">
                <label htmlFor={birthInputId}>Tu fecha de nacimiento</label>
                <input
                  id={birthInputId}
                  type="date"
                  autoComplete="bday"
                  value={birthDraft}
                  max={today}
                  onChange={(event) => setBirthDraft(event.target.value)}
                  disabled={birthBusy}
                />
                <span className="field-hint">
                  La usamos para tu edad cumplida ({age}); la sede solo consulta
                  el dato.
                </span>
              </div>
              <button
                className="button button-ghost button-compact"
                type="submit"
                disabled={birthBusy || birthDraft === (current.birthDate ?? '')}
              >
                {birthBusy ? 'Guardando…' : 'Guardar fecha'}
              </button>
            </form>
            <Alert error={birthProblem} />
            {birthNotice && (
              <p className="profile-photo-notice" role="status">
                {birthNotice}
              </p>
            )}

            <dl className="detail-list">
              <div>
                <dt>Correo</dt>
                <dd>
                  {current.email}{' '}
                  {current.emailVerified ? (
                    <span className="badge badge-ok">Verificado</span>
                  ) : (
                    <span className="badge badge-warn">Sin verificar</span>
                  )}
                </dd>
              </div>
              <div>
                <dt>Nombre</dt>
                <dd>{current.displayName ?? 'Sin nombre'}</dd>
              </div>
              <div>
                <dt>Fecha de nacimiento</dt>
                <dd>{birthDate ?? 'Sin registrar'}</dd>
              </div>
              <div>
                <dt>Edad cumplida</dt>
                <dd>{age}</dd>
              </div>
              <div>
                <dt>Miembro desde</dt>
                <dd>
                  <time dateTime={current.createdAt}>
                    {new Date(current.createdAt).toLocaleDateString('es-CO', {
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                    })}
                  </time>
                </dd>
              </div>
              <div>
                <dt>Idioma</dt>
                <dd>{current.locale}</dd>
              </div>
            </dl>

            <div className="button-row">
              <Link className="button button-primary" to="/panel">
                Volver al panel
              </Link>
              <button
                className="button button-ghost"
                type="button"
                onClick={handleLogout}
                disabled={busy !== null}
              >
                {busy === 'logout' ? 'Cerrando…' : 'Cerrar sesión'}
              </button>
              <button
                className="button button-danger-ghost"
                type="button"
                onClick={handleLogoutAll}
                disabled={busy !== null}
              >
                {busy === 'all' ? 'Cerrando…' : 'Cerrar todas las sesiones'}
              </button>
            </div>
          </section>

          <section className="panel panel-security">
            <div className="panel-heading">
              <h2>Seguridad</h2>
            </div>
            <ul className="security-list">
              <li>
                <span aria-hidden="true">01</span>
                <div>
                  <strong>Contraseñas con Argon2id</strong>
                  <p>Salt individual y hash resistente a GPU; nunca se cifran reversiblemente.</p>
                </div>
              </li>
              <li>
                <span aria-hidden="true">02</span>
                <div>
                  <strong>Refresh con detección de reuso</strong>
                  <p>Si un token viejo reaparece, se revoca la sesión completa.</p>
                </div>
              </li>
              <li>
                <span aria-hidden="true">03</span>
                <div>
                  <strong>Cookies httpOnly + CSRF</strong>
                  <p>El navegador nunca guarda tokens en localStorage.</p>
                </div>
              </li>
            </ul>
          </section>

          <section className="panel panel-wide">
            <div className="panel-heading">
              <h2>Qué sigue</h2>
              <span className="pill pill-muted">Roadmap MVP</span>
            </div>
            <div className="roadmap">
              <article>
                <span className="roadmap-index">01</span>
                <h3>Sedes y canchas</h3>
                <p>Catálogo, fotos, servicios y políticas por sede.</p>
                <span className="pill pill-muted">Siguiente</span>
              </article>
              <article>
                <span className="roadmap-index">02</span>
                <h3>Disponibilidad</h3>
                <p>Horarios, excepciones, franjas y precios claros.</p>
                <span className="pill pill-muted">Pendiente</span>
              </article>
              <article>
                <span className="roadmap-index">03</span>
                <h3>Reservas y pagos</h3>
                <p>Hold, confirmación, checkout alojado y webhooks.</p>
                <span className="pill pill-muted">Pendiente</span>
              </article>
            </div>
          </section>
        </div>
      </main>

      <footer className="app-footer">
        <span>Reservas deportivas · Fase de validación</span>
        <a
          className="text-link"
          href={`${API_BASE_URL}/docs`}
          target="_blank"
          rel="noreferrer"
        >
          Documentación OpenAPI
        </a>
      </footer>
    </div>
  );
}
