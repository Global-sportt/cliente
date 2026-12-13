import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { addMembership, updateMembership } from '../../api/memberships';
import { apiMessage, type MembershipStatus } from '../../api/establishments';
import { venueKeys } from '../../api/venue';
import { usePermissions } from '../../auth/usePermissions';
import { useVenueData } from '../../dashboard/useVenueData';
import { VenueSwitch } from '../../components/dashboard/VenueSwitch';
import { ConfirmDialog } from '../../components/dashboard/ConfirmDialog';
import {
  ASSIGNABLE_GROUP_LABEL,
  type AssignableGroupSlug,
} from '../../api/memberships';
import {
  MEMBERSHIP_STATUS_BADGE,
  MEMBERSHIP_STATUS_LABEL,
  TEAM_ROLE_LABEL,
  activeOwners,
  assignableGroups,
  canDeactivate,
  canReactivate,
  filterTeam,
  isUserId,
  summarizeTeam,
  teamMemberLabel,
  toTeam,
  type TeamMember,
} from '../../operacion/team';

const STATUS_FILTERS: Array<{ value: MembershipStatus | 'all'; label: string }> = [
  { value: 'all', label: 'Todos' },
  { value: 'active', label: 'Activos' },
  { value: 'invited', label: 'Invitados' },
  { value: 'suspended', label: 'Suspendidos' },
  { value: 'removed', label: 'Retirados' },
];

/**
 * Vista del dueño para administrar el equipo de su sede.
 *
 * La API decide: `membership:manage` habilita escrituras, un dueño solo asigna
 * `staff` y la sede conserva al menos un dueño activo. La pantalla anticipa esas
 * reglas para explicar el motivo, pero un 403/409 de la API siempre gana y se
 * muestra tal cual.
 */
export function TeamPage() {
  const data = useVenueData();
  const permissions = usePermissions(data.establishmentId ?? undefined);
  const canRead = permissions.requirePermission('membership:read', { scope: 'tenant' });
  const canManage = permissions.requirePermission('membership:manage', { scope: 'tenant' });
  const isPlatformAdmin = permissions.snapshot?.isPlatformAdmin ?? false;
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState<MembershipStatus | 'all'>('all');
  const [search, setSearch] = useState('');
  const [newUserId, setNewUserId] = useState('');
  const [newGroup, setNewGroup] = useState<AssignableGroupSlug>('staff');
  const [formError, setFormError] = useState<string | null>(null);
  const [editing, setEditing] = useState<TeamMember | null>(null);
  const [editGroup, setEditGroup] = useState<AssignableGroupSlug>('staff');
  const [deactivating, setDeactivating] = useState<TeamMember | null>(null);
  const [reactivating, setReactivating] = useState<TeamMember | null>(null);

  const memberships = data.memberships;
  const team = useMemo(() => toTeam(memberships.data ?? []), [memberships.data]);
  const summary = useMemo(() => summarizeTeam(team), [team]);
  const visible = useMemo(
    () => filterTeam(team, { status: statusFilter, query: search }),
    [team, statusFilter, search],
  );
  const groups = assignableGroups({ isPlatformAdmin });

  const invalidate = () =>
    queryClient.invalidateQueries({
      queryKey: venueKeys.memberships(data.establishmentId ?? 'none'),
    });

  const addMember = useMutation({
    mutationFn: (input: { userId: string; groupSlug: AssignableGroupSlug }) =>
      addMembership(data.establishmentId!, input),
    onSuccess: async () => {
      setNewUserId('');
      setFormError(null);
      await invalidate();
    },
  });

  const changeMembership = useMutation({
    mutationFn: (input: {
      membershipId: string;
      status?: MembershipStatus;
      groupSlug?: AssignableGroupSlug;
    }) =>
      updateMembership(data.establishmentId!, input.membershipId, {
        status: input.status,
        groupSlug: input.groupSlug,
      }),
    onSuccess: async () => {
      setEditing(null);
      setDeactivating(null);
      setReactivating(null);
      await invalidate();
    },
  });

  const deactivationDecision = deactivating
    ? canDeactivate(team, deactivating)
    : null;
  const reactivationDecision = reactivating
    ? canReactivate(reactivating, { isPlatformAdmin })
    : null;

  function submitInvite(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isUserId(newUserId)) {
      setFormError('Escribe el identificador (UUID) del usuario que ya tiene cuenta.');
      return;
    }
    setFormError(null);
    addMember.mutate({ userId: newUserId.trim(), groupSlug: newGroup });
  }

  function openEdit(member: TeamMember) {
    setEditing(member);
    setEditGroup(member.groupSlug === 'owner' ? 'owner' : 'staff');
    changeMembership.reset();
  }

  const busy = changeMembership.isPending;

  return (
    <section className="dash-page">
      <header className="dash-page-head">
        <div>
          <h2>Equipo de la sede</h2>
          <p>
            Altas, cambios de rol y bajas por desactivación. Una baja desactiva la
            membresía y conserva el historial y la cuenta del usuario.
          </p>
        </div>
        <VenueSwitch />
      </header>

      {!data.establishmentId && (
        <p className="dash-empty" role="status">
          No hay una sede seleccionada. Elige una sede para ver su equipo.
        </p>
      )}

      {data.establishmentId && !canRead && (
        <p className="dash-empty" role="alert">
          Tu cuenta no tiene permiso para ver el equipo de esta sede.
        </p>
      )}

      {data.establishmentId && canRead && (
        <>
          <div className="dash-report-stats">
            <article>
              <strong>{summary.active}</strong>
              <span>Membresías activas</span>
            </article>
            <article>
              <strong>{summary.invited}</strong>
              <span>Invitados</span>
            </article>
            <article>
              <strong>{summary.suspended}</strong>
              <span>Suspendidos</span>
            </article>
            <article>
              <strong>{activeOwners(team).length}</strong>
              <span>Dueños activos</span>
            </article>
          </div>

          {memberships.isPending && (
            <p className="dash-empty" role="status">
              Cargando equipo…
            </p>
          )}

          {memberships.isError && (
            <div className="dash-empty" role="alert">
              <p>{apiMessage(memberships.error)}</p>
              <button
                type="button"
                className="button button-ghost"
                onClick={() => void memberships.refetch()}
              >
                Reintentar
              </button>
            </div>
          )}

          {canManage && (
            <form className="dash-card" onSubmit={submitInvite} aria-labelledby="team-invite-title">
              <div className="dash-card-head">
                <h2 id="team-invite-title">Dar de alta un administrador</h2>
              </div>
              <p>
                El usuario debe existir y la API recibe su identificador (UUID), no
                el correo.
              </p>
              <div className="movements-filters">
                <label className="filter-field">
                  <span>Identificador del usuario</span>
                  <input
                    value={newUserId}
                    onChange={(event) => setNewUserId(event.target.value)}
                    placeholder="00000000-0000-0000-0000-000000000000"
                    autoComplete="off"
                    spellCheck={false}
                  />
                </label>
                <label className="filter-field">
                  <span>Rol</span>
                  <select
                    value={newGroup}
                    onChange={(event) =>
                      setNewGroup(event.target.value as AssignableGroupSlug)
                    }
                  >
                    {groups.map((group) => (
                      <option key={group} value={group}>
                        {ASSIGNABLE_GROUP_LABEL[group]}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="submit"
                  className="button button-primary"
                  disabled={addMember.isPending}
                >
                  {addMember.isPending ? 'Guardando…' : 'Agregar al equipo'}
                </button>
              </div>
              {formError && (
                <p className="dash-form-error" role="alert">
                  {formError}
                </p>
              )}
              {addMember.isError && (
                <p className="dash-form-error" role="alert">
                  {apiMessage(addMember.error)}
                </p>
              )}
              {addMember.isSuccess && (
                <p className="dash-empty" role="status">
                  Membresía creada. El usuario ya puede entrar a la sede.
                </p>
              )}
            </form>
          )}

          {!canManage && (
            <p className="dash-empty">
              Puedes consultar el equipo, pero no administrarlo: falta el permiso
              <code> membership:manage</code>.
            </p>
          )}

          <section className="dash-card" aria-labelledby="team-list-title">
            <div className="dash-card-head">
              <h2 id="team-list-title">Administradores y dueños</h2>
            </div>
            <div className="movements-filters">
              <label className="filter-field">
                <span>Buscar</span>
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Nombre o correo"
                  type="search"
                />
              </label>
              <label className="filter-field">
                <span>Estado</span>
                <select
                  value={statusFilter}
                  onChange={(event) =>
                    setStatusFilter(event.target.value as MembershipStatus | 'all')
                  }
                >
                  {STATUS_FILTERS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {memberships.isSuccess && team.length === 0 && (
              <p className="dash-empty">
                Esta sede todavía no tiene administradores.
              </p>
            )}

            {team.length > 0 && visible.length === 0 && (
              <p className="dash-empty">Ningún miembro coincide con el filtro.</p>
            )}

            {visible.length > 0 && (
              <div className="report-table-wrap">
                <table className="report-table">
                  <caption className="visually-hidden">
                    Membresías de la sede con su rol, estado y acciones
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Miembro</th>
                      <th scope="col">Rol</th>
                      <th scope="col">Estado</th>
                      <th scope="col">Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((member) => {
                      const deactivation = canDeactivate(team, member);
                      const reactivation = canReactivate(member, {
                        isPlatformAdmin,
                      });
                      return (
                        <tr key={member.id}>
                          <td>
                            <strong>{teamMemberLabel(member)}</strong>
                            <br />
                            <small>{member.email || 'Sin correo'}</small>
                          </td>
                          <td>{TEAM_ROLE_LABEL[member.role]}</td>
                          <td>
                            <span className={`badge ${MEMBERSHIP_STATUS_BADGE[member.status]}`}>
                              {MEMBERSHIP_STATUS_LABEL[member.status]}
                            </span>
                          </td>
                          <td>
                            {canManage ? (
                              <div className="dash-close-actions">
                                <button
                                  type="button"
                                  className="button button-ghost"
                                  onClick={() => openEdit(member)}
                                  disabled={busy}
                                >
                                  Editar
                                </button>
                                <button
                                  type="button"
                                  className="button button-ghost"
                                  onClick={() => {
                                    setReactivating(member);
                                    changeMembership.reset();
                                  }}
                                  disabled={
                                    busy ||
                                    member.status === 'active' ||
                                    member.status === 'removed'
                                  }
                                  title={reactivation.reason}
                                >
                                  Reactivar
                                </button>
                                <button
                                  type="button"
                                  className="button button-ghost"
                                  onClick={() => {
                                    setDeactivating(member);
                                    changeMembership.reset();
                                  }}
                                  disabled={busy || !deactivation.allowed}
                                  title={deactivation.reason}
                                >
                                  Desactivar
                                </button>
                              </div>
                            ) : (
                              <span className="badge badge-muted">Solo lectura</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {!canManage && team.length > 0 && (
              <p className="dash-empty">
                La edición y la baja requieren el permiso
                <code> membership:manage</code>.
              </p>
            )}
          </section>
        </>
      )}

      <ConfirmDialog
        open={Boolean(editing)}
        title="Cambiar rol del miembro"
        description={
          <>
            <span>
              {editing ? teamMemberLabel(editing) : ''} pasará a{' '}
              {ASSIGNABLE_GROUP_LABEL[editGroup]}.
            </span>
            <label className="filter-field">
              <span>Rol</span>
              <select
                value={editGroup}
                onChange={(event) =>
                  setEditGroup(event.target.value as AssignableGroupSlug)
                }
                disabled={busy}
              >
                {groups.map((group) => (
                  <option key={group} value={group}>
                    {ASSIGNABLE_GROUP_LABEL[group]}
                  </option>
                ))}
              </select>
            </label>
          </>
        }
        confirmLabel="Guardar rol"
        tone="primary"
        busy={busy}
        error={
          changeMembership.isError ? apiMessage(changeMembership.error) : null
        }
        onConfirm={() => {
          if (!editing) return;
          changeMembership.mutate({
            membershipId: editing.id,
            groupSlug: editGroup,
          });
        }}
        onClose={() => {
          if (!busy) setEditing(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(deactivating)}
        title="Desactivar administrador"
        description={
          deactivationDecision && !deactivationDecision.allowed
            ? deactivationDecision.reason
            : `${
                deactivating ? teamMemberLabel(deactivating) : ''
              } dejará de operar en la sede. La membresía queda suspendida y puedes reactivarla después.`
        }
        confirmLabel="Desactivar"
        busy={busy}
        error={
          changeMembership.isError ? apiMessage(changeMembership.error) : null
        }
        onConfirm={() => {
          if (!deactivating || !deactivationDecision?.allowed) return;
          changeMembership.mutate({
            membershipId: deactivating.id,
            status: 'suspended',
          });
        }}
        onClose={() => {
          if (!busy) setDeactivating(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(reactivating)}
        title="Reactivar membresía"
        description={
          reactivationDecision && !reactivationDecision.allowed
            ? reactivationDecision.reason
            : `${
                reactivating ? teamMemberLabel(reactivating) : ''
              } volverá a operar con el rol ${TEAM_ROLE_LABEL[reactivating?.role ?? 'member']}.`
        }
        confirmLabel="Reactivar"
        tone="primary"
        busy={busy}
        error={
          changeMembership.isError ? apiMessage(changeMembership.error) : null
        }
        onConfirm={() => {
          if (!reactivating || !reactivationDecision?.allowed) return;
          changeMembership.mutate({
            membershipId: reactivating.id,
            status: 'active',
          });
        }}
        onClose={() => {
          if (!busy) setReactivating(null);
        }}
      />
    </section>
  );
}
