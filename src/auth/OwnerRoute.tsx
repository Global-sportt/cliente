import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { useOwnerCourts } from '../dashboard/useOwnerCourts';
import { useMasterAccess } from '../dashboard/useMasterAccess';
import { CREATE_ESTABLISHMENT_PATH } from './managedEstablishments';
import { routesPreviewOpen } from './routePreview';

export function OwnerRoute() {
  const location = useLocation();
  const { pendingEstablishments, establishmentsError, establishmentsStatus, canManage } = useOwnerCourts();
  const master = useMasterAccess();

  if (routesPreviewOpen()) {
    return <Outlet />;
  }

  if (pendingEstablishments || (!canManage && master.checking)) {
    return (
      <div className="page-loader" role="status" aria-live="polite">
        <span className="spinner" aria-hidden="true" />
        <span>Cargando tus sedes…</span>
      </div>
    );
  }

  if (establishmentsStatus === 401) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: `${location.pathname}${location.search}` }}
      />
    );
  }

  if (!master.isMaster && !establishmentsError && !canManage) {
    return <Navigate to={CREATE_ESTABLISHMENT_PATH} replace />;
  }

  if (!master.isMaster && establishmentsError) {
    return <NoVenues failed />;
  }

  return <Outlet />;
}

function NoVenues({ failed }: { failed: boolean }) {
  return (
    <main className="dash-gate">
      <section>
        <h1>{failed ? 'No pudimos cargar tus sedes' : 'No tienes sedes'}</h1>
        <p>
          {failed
            ? 'No se pudo comprobar si administras un establecimiento. El panel no muestra datos hasta confirmar tu acceso.'
            : 'Tu cuenta no administra ninguna sede. Este panel es solo para propietarios y staff.'}
        </p>
        <Link to="/">Ir a mi cuenta</Link>
      </section>
    </main>
  );
}
