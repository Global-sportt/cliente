import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { shouldRetry } from '../../../api/client';
import {
  eventosKeys,
  fetchRegistrations,
  payRegistration,
  updateRegistrationStatus,
  type Competition,
  type ManualPaymentMethod,
  type RegistrationStatus,
  type RegistrationWithCompetitor,
} from '../../../api/eventos';
import { Alert } from '../../Alert';
import { useToast } from '../../ToastProvider';
import {
  PAYMENT_LABEL,
  REGISTRATION_BADGE,
  REGISTRATION_LABEL,
  formatEventFee,
  formatEventMoment,
} from '../../../eventos/model';

const NEXT_ACTIONS: Record<
  RegistrationStatus,
  Array<{ status: RegistrationStatus; label: string }>
> = {
  pending_payment: [
    { status: 'confirmed', label: 'Confirmar' },
    { status: 'rejected', label: 'Rechazar' },
    { status: 'cancelled', label: 'Cancelar' },
  ],
  confirmed: [{ status: 'cancelled', label: 'Cancelar' }],
  rejected: [],
  cancelled: [],
};

/**
 * Inscripciones de la competencia con las transiciones que documenta la API.
 *
 * Confirmar una inscripción con costo exige un pago registrado; por eso el
 * pago manual (efectivo o transferencia) se ofrece en la misma fila. `card` no
 * se registra aquí: se inicia desde el flujo del jugador con DaviPay.
 */
export function EventoInscripciones({
  establishmentId,
  competition,
  canManage,
  onChanged,
}: {
  establishmentId: string;
  competition: Competition;
  canManage: boolean;
  onChanged?: () => void;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [paying, setPaying] = useState<RegistrationWithCompetitor | null>(null);
  const [method, setMethod] = useState<ManualPaymentMethod>('cash');
  const [error, setError] = useState<unknown>(null);

  const query = useQuery({
    queryKey: eventosKeys.registrations(establishmentId, competition.id),
    queryFn: () => fetchRegistrations(establishmentId, competition.id, { limit: 100 }),
    retry: shouldRetry,
  });

  const refresh = async () => {
    await queryClient.invalidateQueries({
      queryKey: eventosKeys.registrations(establishmentId, competition.id),
    });
    await queryClient.invalidateQueries({
      queryKey: eventosKeys.competition(establishmentId, competition.id),
    });
    onChanged?.();
  };

  const changeStatus = useMutation({
    mutationFn: (input: { registrationId: string; status: RegistrationStatus }) =>
      updateRegistrationStatus(
        establishmentId,
        competition.id,
        input.registrationId,
        input.status,
      ),
    onSuccess: async (registration) => {
      await refresh();
      toast.success({
        title: 'Inscripción actualizada',
        message: `Quedó ${REGISTRATION_LABEL[registration.status].toLowerCase()}.`,
      });
    },
    onError: (failure) => setError(failure),
  });

  const pay = useMutation({
    mutationFn: (input: { registrationId: string; method: ManualPaymentMethod }) =>
      payRegistration(establishmentId, competition.id, input.registrationId, input.method),
    onSuccess: async () => {
      setPaying(null);
      await refresh();
      toast.success({
        title: 'Pago registrado',
        message: 'La inscripción quedó confirmada.',
      });
    },
    onError: (failure) => setError(failure),
  });

  const rows = query.data ?? [];
  const hasFee = BigInt(competition.registrationFeeMinor || '0') > 0n;

  if (query.isPending) return <p className="content-empty">Cargando inscripciones…</p>;
  if (query.isError) return <Alert error={query.error} />;

  return (
    <div>
      {error ? <Alert error={error} /> : null}
      {rows.length === 0 ? (
        <p className="content-empty">
          Todavía no hay inscripciones. Comparte la competencia publicada para abrir
          la inscripción.
        </p>
      ) : (
        <div className="content-table-wrap">
          <table className="content-table" aria-label="Inscripciones">
            <thead>
              <tr>
                <th scope="col">Competidor</th>
                <th scope="col">Tipo</th>
                <th scope="col">Estado</th>
                <th scope="col">Pago</th>
                <th scope="col">Alta</th>
                {canManage ? (
                  <th scope="col">
                    <span className="content-visually-hidden">Acciones</span>
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {rows.map((registration) => (
                <tr key={registration.id}>
                  <td>
                    <strong>
                      {registration.teamName ??
                        registration.playerName ??
                        'Inscripción sin nombre'}
                    </strong>
                  </td>
                  <td>{registration.teamId ? 'Equipo' : 'Jugador'}</td>
                  <td>
                    <span className={`badge ${REGISTRATION_BADGE[registration.status]}`}>
                      {REGISTRATION_LABEL[registration.status]}
                    </span>
                  </td>
                  <td>
                    {registration.paymentMethod
                      ? PAYMENT_LABEL[registration.paymentMethod]
                      : 'Sin pago'}
                    <br />
                    <span className="content-field-hint">
                      {formatEventFee(registration.amountMinor, registration.currency)}{' '}
                      {registration.currency}
                      {registration.paidAt
                        ? ` · ${formatEventMoment(registration.paidAt)}`
                        : ''}
                    </span>
                  </td>
                  <td>{formatEventMoment(registration.createdAt)}</td>
                  {canManage ? (
                    <td>
                      <div className="inline-actions">
                        {registration.status === 'pending_payment' && hasFee ? (
                          <button
                            type="button"
                            className="button button-ghost button-compact"
                            onClick={() => {
                              setError(null);
                              setMethod('cash');
                              setPaying(registration);
                            }}
                          >
                            Registrar pago
                          </button>
                        ) : null}
                        {NEXT_ACTIONS[registration.status].map((action) => (
                          <button
                            key={action.status}
                            type="button"
                            className="button button-ghost button-compact"
                            disabled={changeStatus.isPending}
                            onClick={() => {
                              setError(null);
                              changeStatus.mutate({
                                registrationId: registration.id,
                                status: action.status,
                              });
                            }}
                          >
                            {action.label}
                          </button>
                        ))}
                      </div>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {paying ? (
        <div className="dash-card evento-pay" role="group" aria-label="Registrar pago">
          <h3 className="content-card-title">
            Registrar pago de {paying.teamName ?? paying.playerName ?? 'la inscripción'}
          </h3>
          <p className="content-field-hint">
            El pago manual confirma la inscripción. El cobro con tarjeta se inicia
            desde el portal del jugador con DaviPay.
          </p>
          <div className="content-field-row">
            <label className="content-field">
              <span>Método</span>
              <select
                value={method}
                onChange={(event) => setMethod(event.target.value as ManualPaymentMethod)}
              >
                <option value="cash">Efectivo</option>
                <option value="transfer">Transferencia</option>
              </select>
            </label>
            <div className="content-actions">
              <button
                type="button"
                className="button button-ghost"
                onClick={() => setPaying(null)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="button button-primary"
                disabled={pay.isPending}
                onClick={() =>
                  pay.mutate({ registrationId: paying.id, method })
                }
              >
                {pay.isPending ? 'Registrando…' : 'Registrar pago'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
