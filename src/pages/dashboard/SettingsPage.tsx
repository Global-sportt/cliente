import { useAuth } from '../../auth/AuthProvider';
import { useOwnerCourts } from '../../dashboard/useOwnerCourts';

export function SettingsPage() {
  const { user } = useAuth();
  const { venue, owner, staff } = useOwnerCourts();
  const name = user?.displayName?.trim() || 'Propietario';

  return (
    <section className="dash-page">
      <header className="dash-page-head">
        <div>
          <h2>Configuración</h2>
          <p>Datos de la cuenta que opera el establecimiento.</p>
        </div>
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
    </section>
  );
}
