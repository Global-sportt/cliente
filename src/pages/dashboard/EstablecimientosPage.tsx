import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { shouldRetry } from '../../api/client';
import { establishmentKeys, fetchEstablishment } from '../../api/establishments';
import { usePermissions } from '../../auth/usePermissions';
import { AddVenueCard, OwnerVenueCard } from '../../components/dashboard/OwnerVenueCard';
import { VenueProfileForm } from '../../components/dashboard/VenueProfileForm';
import { useOwnerDashboard } from '../../dashboard/useOwnerDashboard';
import { editorVenueId } from '../../dashboard/venueEditor';

/**
 * Editor de los datos de contacto de una sede del dueño.
 *
 * Usa la misma clave de caché que el tablero (`establishmentKeys.detail`), así
 * que abrir el editor no duplica tráfico, y evalúa los permisos contra esa
 * sede: guardar no cambia la sede activa del panel.
 */
function VenueProfileEditor({
  establishmentId,
  onClose,
}: {
  establishmentId: string;
  onClose: () => void;
}) {
  const permissions = usePermissions(establishmentId);
  const canEditProfile = permissions.requirePermission('establishment:update', {
    scope: 'tenant',
  });
  const canEditTransferKey = permissions.requirePermission(
    'establishment:transfer-key',
    { scope: 'tenant' },
  );

  const detail = useQuery({
    queryKey: establishmentKeys.detail(establishmentId),
    queryFn: () => fetchEstablishment(establishmentId),
    retry: shouldRetry,
  });

  if (detail.isPending) {
    return <p className="dash-empty">Cargando los datos de la sede…</p>;
  }
  if (detail.isError || !detail.data) {
    return (
      <p className="dash-form-error" role="alert">
        No pudimos cargar los datos de la sede. Intenta de nuevo.
      </p>
    );
  }

  return (
    <VenueProfileForm
      key={establishmentId}
      establishmentId={establishmentId}
      detail={detail.data}
      canEditProfile={canEditProfile}
      canEditTransferKey={canEditTransferKey}
      onCancel={onClose}
    />
  );
}

export function EstablecimientosPage() {
  const dashboard = useOwnerDashboard();
  const [searchParams] = useSearchParams();
  const requested = editorVenueId(searchParams.get('editar'), dashboard.venues);
  const [openId, setOpenId] = useState<string | null>(requested);

  // El checklist enlaza con `?editar=<id>`: al llegar se abre esa sede.
  useEffect(() => {
    if (requested) setOpenId(requested);
  }, [requested]);

  return (
    <section className="dash-page">
      <header className="dash-page-head">
        <div>
          <h2>Mis establecimientos</h2>
          <p>
            Cada establecimiento tiene sus canchas, reservas y contenido. El
            contenido se muestra a los jugadores de su ciudad.
          </p>
        </div>
      </header>

      {dashboard.pending ? (
        <p className="dash-empty">Cargando tus establecimientos…</p>
      ) : null}
      {!dashboard.pending && !dashboard.hasVenues ? (
        <p className="dash-empty">
          Tu cuenta aún no administra establecimientos activos.
        </p>
      ) : null}

      {dashboard.hasVenues ? (
        <>
          <div className="odash-venues odash-venues-page">
            {dashboard.venues.map((venue) => (
              <div
                key={venue.id}
                id={`sede-${venue.id}`}
                className="odash-venue-editor"
              >
                <OwnerVenueCard venue={venue} />
                <button
                  type="button"
                  className="button button-ghost button-compact"
                  aria-expanded={openId === venue.id}
                  aria-controls={`sede-editor-${venue.id}`}
                  onClick={() =>
                    setOpenId((current) =>
                      current === venue.id ? null : venue.id,
                    )
                  }
                >
                  Editar datos de la sede
                </button>
              </div>
            ))}
            <AddVenueCard />
          </div>

          {openId ? (
            <div id={`sede-editor-${openId}`}>
              <VenueProfileEditor
                establishmentId={openId}
                onClose={() => setOpenId(null)}
              />
            </div>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
