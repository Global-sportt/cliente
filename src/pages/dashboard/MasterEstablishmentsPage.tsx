import { useState } from 'react';
import {
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from '@tanstack/react-query';
import { shouldRetry } from '../../api/client';
import {
  apiMessage,
  establishmentKeys,
  fetchAdminEstablishments,
  updateAdminEstablishmentStatus,
  type EstablishmentDetail,
  type EstablishmentLifecycleStatus,
} from '../../api/establishments';
import {
  fetchMemberships,
  venueKeys,
  type EstablishmentMembership,
} from '../../api/venue';
import { Alert } from '../../components/Alert';
import { ConfirmDialog } from '../../components/dashboard/ConfirmDialog';
import {
  MASTER_VENUE_STATUS_LABEL,
  activeVenueOwners,
  lifecycleToggle,
  masterVenueStatus,
  ownerNames,
  venueLocation,
} from '../../dashboard/masterVenues';
import { useMasterAccess } from '../../dashboard/useMasterAccess';

interface PendingChange {
  venue: EstablishmentDetail;
  next: EstablishmentLifecycleStatus;
}

const ACTIVATE_LABEL = { label: 'Activar', tone: 'primary' as const };
const DEACTIVATE_LABEL = { label: 'Desactivar', tone: 'danger' as const };

/**
 * «Mis establecimientos» del Maestro.
 *
 * Lista todas las sedes de la plataforma (`GET /admin/establishments`) con su
 * descripción, ubicación y propietario activo (membresías de cada sede). La
 * activación y desactivación usa `PATCH /admin/establishments/:id/status`, que
 * la API reserva a plataforma (`establishment:suspend`): la pantalla solo se
 * abre con acceso de maestro y el servidor decide igual con su propio 403/409.
 */
export function MasterEstablishmentsPage() {
  const { isMaster, checking, error, denied } = useMasterAccess();
  const queryClient = useQueryClient();
  const [pendingChange, setPendingChange] = useState<PendingChange | null>(null);

  const venues = useQuery({
    queryKey: establishmentKeys.adminList,
    queryFn: fetchAdminEstablishments,
    enabled: isMaster,
    retry: shouldRetry,
  });

  const rows = venues.data ?? [];

  const memberships = useQueries({
    queries: rows.map((venue) => ({
      queryKey: venueKeys.memberships(venue.id),
      queryFn: () => fetchMemberships(venue.id),
      retry: shouldRetry,
      enabled: isMaster,
    })),
  });

  const changeStatus = useMutation({
    mutationFn: (change: PendingChange) =>
      updateAdminEstablishmentStatus(change.venue.id, change.next),
    onSuccess: async (updated, change) => {
      setPendingChange(null);
      // El selector de sede del Maestro comparte esta caché: se actualiza la
      // fila con la respuesta y se revalidan el listado y el detalle de la sede
      // (su estado también alimenta el aviso de sede suspendida de Canchas).
      // Si la API responde 204 sin detalle, el cambio ya se aplicó: se refleja
      // con los datos de la confirmación y la revalidación trae el estado real.
      const patch: Partial<EstablishmentDetail> & { id: string } = updated ?? {
        id: change.venue.id,
        status: change.next,
      };
      queryClient.setQueryData<EstablishmentDetail[]>(
        establishmentKeys.adminList,
        (current) =>
          current?.map((venue) =>
            venue.id === patch.id ? { ...venue, ...patch } : venue,
          ),
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: establishmentKeys.adminList }),
        queryClient.invalidateQueries({
          queryKey: establishmentKeys.detail(patch.id),
        }),
      ]);
    },
  });

  if (checking) {
    return <p className="dash-empty">Comprobando el acceso del maestro…</p>;
  }

  if (!isMaster) {
    return (
      <section className="dash-page">
        <header className="dash-page-head">
          <div>
            <h2>Mis establecimientos</h2>
            <p>
              Solo el maestro puede consultar todas las sedes y activarlas o
              desactivarlas.
            </p>
          </div>
        </header>
        {denied ? (
          <p className="dash-empty">Tu cuenta no tiene permiso de maestro.</p>
        ) : (
          <Alert error={error} />
        )}
      </section>
    );
  }

  const copy = pendingChange ? confirmCopy(pendingChange) : null;

  return (
    <section className="dash-page">
      <header className="dash-page-head">
        <div>
          <h2>Mis establecimientos</h2>
          <p>
            Todos los establecimientos registrados en la plataforma, con su
            descripción, ubicación y propietario. Activar o desactivar es
            exclusivo del maestro.
          </p>
        </div>
      </header>

      {venues.isPending && (
        <p className="dash-empty" role="status">
          Cargando establecimientos…
        </p>
      )}
      <Alert error={venues.error} />
      {venues.isSuccess && rows.length === 0 && (
        <p className="dash-empty">Todavía no hay establecimientos registrados.</p>
      )}

      {rows.length > 0 && (
        <ul className="master-venues">
          {rows.map((venue, index) => (
            <MasterVenueRow
              key={venue.id}
              venue={venue}
              memberships={memberships[index]}
              busy={changeStatus.isPending}
              onToggle={() => {
                const toggle = lifecycleToggle(venue.status);
                if (!toggle) return;
                changeStatus.reset();
                setPendingChange({ venue, next: toggle.next });
              }}
            />
          ))}
        </ul>
      )}

      {pendingChange && copy && (
        <ConfirmDialog
          open
          title={copy.title}
          description={copy.description}
          confirmLabel={copy.confirmLabel}
          tone={copy.tone}
          busy={changeStatus.isPending}
          error={changeStatus.error ? apiMessage(changeStatus.error) : null}
          onConfirm={() => changeStatus.mutate(pendingChange)}
          onClose={() => {
            if (changeStatus.isPending) return;
            setPendingChange(null);
            changeStatus.reset();
          }}
        />
      )}
    </section>
  );
}

function confirmCopy(change: PendingChange) {
  if (change.next === 'suspended') {
    return {
      title: 'Desactivar establecimiento',
      description: `«${change.venue.name}» dejará de ser visible para los jugadores y no podrá recibir reservas nuevas. Las canchas, horarios y reservas se conservan.`,
      confirmLabel: DEACTIVATE_LABEL.label,
      tone: DEACTIVATE_LABEL.tone,
    };
  }
  return {
    title: 'Activar establecimiento',
    description: `«${change.venue.name}» volverá a estar visible para los jugadores y podrá recibir reservas nuevas.`,
    confirmLabel: ACTIVATE_LABEL.label,
    tone: ACTIVATE_LABEL.tone,
  };
}

function ownerLabel(memberships: UseQueryResult<EstablishmentMembership[]>): string {
  if (memberships.isPending) return 'Cargando propietario…';
  if (memberships.isError && !memberships.data) return 'No se pudo cargar el propietario';
  return ownerNames(activeVenueOwners(memberships.data ?? [])) ?? 'Sin propietario activo';
}

function MasterVenueRow({
  venue,
  memberships,
  busy,
  onToggle,
}: {
  venue: EstablishmentDetail;
  memberships: UseQueryResult<EstablishmentMembership[]>;
  busy: boolean;
  onToggle: () => void;
}) {
  const status = masterVenueStatus(venue.status);
  const toggle = lifecycleToggle(venue.status);
  const location = venueLocation(venue);
  const description = venue.description?.trim() || null;

  return (
    <li className="master-venue">
      <article className="dash-card master-venue-card">
        <header className="master-venue-head">
          <div>
            <h3>{venue.name}</h3>
            <span className={`master-venue-status is-${status}`}>
              {MASTER_VENUE_STATUS_LABEL[status]}
            </span>
          </div>
          {toggle ? (
            <button
              type="button"
              className={
                toggle.next === 'suspended'
                  ? 'button button-danger-ghost button-compact'
                  : 'button button-primary button-compact'
              }
              disabled={busy}
              onClick={onToggle}
            >
              {toggle.label}
            </button>
          ) : (
            <span className="master-venue-note">
              Estado pendiente: aún no se puede activar ni desactivar.
            </span>
          )}
        </header>
        <p
          className={
            description
              ? 'master-venue-description'
              : 'master-venue-description is-empty'
          }
        >
          {description ?? 'Sin descripción registrada.'}
        </p>
        <dl className="master-venue-facts">
          <div>
            <dt>Ubicación</dt>
            <dd>{location ?? 'Sin ubicación registrada.'}</dd>
          </div>
          <div>
            <dt>Propietario</dt>
            <dd>{ownerLabel(memberships)}</dd>
          </div>
        </dl>
      </article>
    </li>
  );
}

