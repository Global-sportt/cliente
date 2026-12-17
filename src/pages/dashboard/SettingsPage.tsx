import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { apiMessage } from '../../api/establishments';
import { changePassword } from '../../api/client';
import { useAuth } from '../../auth/AuthProvider';
import { usePermissions } from '../../auth/usePermissions';
import { VenueBrandingForm } from '../../components/dashboard/VenueBrandingForm';
import { PANEL_ACCESS } from '../../auth/panelAccess';
import { useVenueContext } from '../../dashboard/useVenueContext';

export function SettingsPage() {
  const { user } = useAuth();
  const venueContext = useVenueContext();
  const venue = venueContext.venues.find(item => item.id === venueContext.establishmentId);
  const owner = venue?.groups.includes('owner');
  const staff = venue?.groups.includes('staff');
  const permissions = usePermissions(venueContext.establishmentId ?? undefined);
  const team = PANEL_ACCESS['/panel/equipo'];
  const canReadTeam = owner && permissions.requirePermission(team.permission, { scope: 'tenant' });
  const canEditBranding = permissions.requirePermission('establishment:update', {
    scope: 'tenant',
  });
  const name = user?.displayName?.trim() || 'Propietario';
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const password = useMutation({
    mutationFn: () => changePassword({ currentPassword, newPassword }),
    onSuccess: () => {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setFormError(null);
    },
  });

  function submitPassword(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    if (newPassword.length < 12) {
      setFormError('La contraseña nueva debe tener al menos 12 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setFormError('La confirmación no coincide.');
      return;
    }
    password.mutate();
  }

  return (
    <section className="dash-page">
      <header className="dash-page-head">
        <div>
          <h2>Configuración</h2>
          <p>Datos de la cuenta que opera el establecimiento.</p>
        </div>
        {canReadTeam && (
          <Link className="button button-ghost button-compact" to={team.path}>
            {team.label}
          </Link>
        )}
      </header>
      <form className="dash-card dash-settings" onSubmit={(event) => event.preventDefault()}>
        <label>
          Nombre
          <input value={name} readOnly />
        </label>
        <label>
          Correo
          <input value={user?.email ?? ''} readOnly />
        </label>
        <label>
          Rol
          <input value={owner ? 'Propietario' : staff ? 'Staff' : 'Sin sede'} readOnly />
        </label>
        <label>
          Sede
          <input value={venue?.name ?? 'Sin sede activa'} readOnly />
        </label>
      </form>
      {venueContext.establishmentId && venueContext.detail ? (
        <VenueBrandingForm
          key={venueContext.establishmentId}
          establishmentId={venueContext.establishmentId}
          detail={venueContext.detail}
          canEdit={canEditBranding}
        />
      ) : (
        <section className="dash-card dash-settings">
          <h2>Identidad visual</h2>
          {venueContext.detailPending ? (
            <p className="dash-empty">Cargando la identidad visual de la sede…</p>
          ) : venueContext.detailError ? (
            <p className="dash-form-error" role="alert">
              No pudimos cargar la identidad visual de la sede. Intenta de nuevo.
            </p>
          ) : (
            <p className="dash-empty">
              Sin sede activa: no hay identidad visual que editar.
            </p>
          )}
        </section>
      )}
      <form className="dash-card dash-settings" onSubmit={submitPassword}>
        <h2>Contraseña</h2>
        <p>Se envía la contraseña actual y la nueva. Esta sesión sigue abierta; las demás se cierran.</p>
        <label>
          Contraseña actual
          <input
            type="password"
            value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)}
            autoComplete="current-password"
            required
          />
        </label>
        <label>
          Contraseña nueva
          <input
            type="password"
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            autoComplete="new-password"
            minLength={12}
            required
          />
        </label>
        <label>
          Confirmar contraseña
          <input
            type="password"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            autoComplete="new-password"
            minLength={12}
            required
          />
        </label>
        {formError && <p className="dash-form-error">{formError}</p>}
        {password.isError && <p className="dash-form-error">{apiMessage(password.error)}</p>}
        {password.isSuccess && <p className="dash-form-ok">{password.data.message}</p>}
        <button className="dash-lime" type="submit" disabled={password.isPending}>
          {password.isPending ? 'Guardando…' : 'Cambiar contraseña'}
        </button>
      </form>
    </section>
  );
}
