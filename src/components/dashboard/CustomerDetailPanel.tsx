import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  closeCredit,
  creditKeys,
  registerCreditPayment,
  type Credit,
  type CreditPaymentMethod,
  type CustomerProfile,
} from '../../api/credits';
import { useToast } from '../ToastProvider';
import { formatMinor } from '../../dashboard/model';
import { dateInTimeZone, formatSchedule } from '../../dashboard/venueTime';
import {
  CREDIT_PAYMENT_METHOD_LABEL,
  CREDIT_STATUS_LABEL,
  creditBalanceMinor,
  isCreditSettled,
  minorToPesosInput,
  newIdempotencyKey,
  paymentAmountError,
  paymentAmountErrorMessage,
  pesosToMinor,
} from '../../credits/creditModel';
import { creditErrorMessage } from '../../credits/creditErrors';
import { CustomerProfileCard } from './CustomerProfileCard';

function formatPaymentDay(instant: string, timeZone: string): string {
  return new Intl.DateTimeFormat('es-CO', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone,
  }).format(new Date(instant));
}

/**
 * Detalle de un crédito: ficha del deudor, totales, historial de abonos y las
 * dos acciones que cambian la cartera. El cierre exige saldo cero; el botón se
 * deshabilita y la API vuelve a validarlo.
 */
export function CustomerDetailPanel({
  establishmentId,
  credit,
  timeZone,
  profile,
  profileLoading,
  profileError,
  canManage,
  canEditPhoto,
  onRetryProfile,
  onClose,
}: {
  establishmentId: string;
  credit: Credit;
  timeZone: string;
  profile: CustomerProfile | undefined;
  profileLoading: boolean;
  profileError: unknown;
  canManage: boolean;
  canEditPhoto: boolean;
  onRetryProfile: () => void;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<CreditPaymentMethod>('cash');
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmingClose, setConfirmingClose] = useState(false);

  const balanceMinor = creditBalanceMinor(credit);
  const settled = isCreditSettled({ balanceMinor });
  const amountError = paymentAmountError(amount, balanceMinor);
  const amountErrorMessage = paymentAmountErrorMessage(amountError, balanceMinor);
  const schedule = formatSchedule(credit.startsAt, credit.endsAt, timeZone);
  const payments = [...credit.payments].sort((left, right) =>
    right.createdAt.localeCompare(left.createdAt),
  );
  const closedDay = credit.closedAt
    ? dateInTimeZone(timeZone, new Date(credit.closedAt))
    : null;

  const invalidateList = () =>
    queryClient.invalidateQueries({
      queryKey: creditKeys.listPrefix(establishmentId),
    });

  const payment = useMutation({
    mutationFn: (input: {
      amountMinor: string;
      method: CreditPaymentMethod;
      note: string | null;
    }) =>
      registerCreditPayment(
        establishmentId,
        credit.id,
        input,
        newIdempotencyKey(),
      ),
    onSuccess: async (updated, input) => {
      queryClient.setQueryData(creditKeys.detail(establishmentId, credit.id), updated);
      setAmount('');
      setNote('');
      setFormError(null);
      toast.success({
        title: input.amountMinor === credit.balanceMinor ? 'Abono completo' : 'Abono registrado',
        message:
          input.amountMinor === credit.balanceMinor
            ? 'El saldo quedó en cero. Ya puedes cerrar el crédito.'
            : `Saldo pendiente: ${formatMinor(updated.balanceMinor)}.`,
      });
      await invalidateList();
    },
    onError: (error) => {
      setFormError(creditErrorMessage(error));
    },
  });

  const close = useMutation({
    mutationFn: () => closeCredit(establishmentId, credit.id),
    onSuccess: async (updated) => {
      queryClient.setQueryData(creditKeys.detail(establishmentId, credit.id), updated);
      setConfirmingClose(false);
      toast.success({
        title: 'Crédito cerrado',
        message: 'El crédito quedó cerrado con saldo cero.',
      });
      await invalidateList();
    },
    onError: (error) => {
      setConfirmingClose(false);
      toast.error({ title: 'No se pudo cerrar', message: creditErrorMessage(error) });
    },
  });

  function submitPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage || payment.isPending) return;
    const minor = pesosToMinor(amount);
    if (!minor) {
      setFormError('Ingresa un monto mayor a cero.');
      return;
    }
    if (amountError) {
      setFormError(amountErrorMessage);
      return;
    }
    setFormError(null);
    payment.mutate({ amountMinor: minor, method, note: note.trim() || null });
  }

  function fillFullBalance() {
    setAmount(minorToPesosInput(balanceMinor));
    setFormError(null);
  }

  return (
    <section
      id="credit-detail"
      className="dash-card credit-detail"
      aria-labelledby="credit-detail-title"
      tabIndex={-1}
    >
      <div className="dash-card-head credit-detail-head">
        <div>
          <h2 id="credit-detail-title">
            Crédito de {credit.customerName?.trim() || 'cliente'}
          </h2>
          <p>
            {credit.spaceName} · {schedule.schedule} · Creado el{' '}
            {dateInTimeZone(timeZone, new Date(credit.createdAt))}
          </p>
        </div>
        <div className="credit-detail-head-actions">
          <span
            className={`badge ${credit.status === 'closed' ? 'badge-muted' : 'badge-warn'}`}
          >
            {CREDIT_STATUS_LABEL[credit.status]}
          </span>
          <button
            type="button"
            className="button button-ghost button-compact"
            onClick={onClose}
          >
            Volver a la lista
          </button>
        </div>
      </div>

      <div className="credit-detail-grid">
        <CustomerProfileCard
          establishmentId={establishmentId}
          customerId={credit.customerId}
          fallbackNationalId={credit.debtorNationalId}
          fallbackName={credit.customerName}
          profile={profile}
          loading={profileLoading}
          error={profileError}
          canEditPhoto={canEditPhoto}
          timeZone={timeZone}
          onRetry={onRetryProfile}
        />

        <div className="credit-detail-main">
          <dl className="credit-totals" aria-label="Totales del crédito">
            <div>
              <dt>Total</dt>
              <dd>{formatMinor(credit.totalMinor)}</dd>
            </div>
            <div>
              <dt>Abonado</dt>
              <dd>{formatMinor(credit.paidMinor)}</dd>
            </div>
            <div className={settled ? 'credit-total-zero' : undefined}>
              <dt>Saldo</dt>
              <dd>{formatMinor(balanceMinor)}</dd>
            </div>
          </dl>

          <section className="credit-history" aria-labelledby="credit-history-title">
            <div className="credit-history-head">
              <h3 id="credit-history-title">Historial de abonos</h3>
              <span className="dash-pill">
                {payments.length} abono{payments.length === 1 ? '' : 's'}
              </span>
            </div>
            {payments.length === 0 ? (
              <p className="dash-empty">Todavía no hay abonos registrados.</p>
            ) : (
              <div className="report-table-wrap">
                <table className="report-table credit-payments">
                  <caption className="visually-hidden">
                    Abonos registrados para este crédito, del más reciente al más antiguo.
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Fecha</th>
                      <th scope="col">Tipo</th>
                      <th scope="col">Método</th>
                      <th scope="col" className="report-money">Monto</th>
                      <th scope="col">Nota</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payments.map((item) => (
                      <tr key={item.id}>
                        <td>{formatPaymentDay(item.createdAt, timeZone)}</td>
                        <td>
                          <span className={`badge ${item.settlesBalance ? 'badge-ok' : 'badge-muted'}`}>
                            {item.settlesBalance ? 'Abono completo' : 'Abono parcial'}
                          </span>
                        </td>
                        <td>{CREDIT_PAYMENT_METHOD_LABEL[item.method]}</td>
                        <td className="report-money">{formatMinor(item.amountMinor)}</td>
                        <td>{item.note?.trim() || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {credit.status === 'closed' ? (
            <p className="credit-closed-note" role="status">
              Crédito cerrado{closedDay ? ` el ${closedDay}` : ''}. No admite nuevos abonos.
            </p>
          ) : null}

          {credit.status === 'open' && canManage && !settled ? (
            <form className="credit-payment-form" onSubmit={submitPayment} aria-labelledby="credit-payment-title">
              <h3 id="credit-payment-title">Registrar abono</h3>
              <div className="credit-payment-fields">
                <label className="filter-field">
                  <span>Monto (COP)</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={amount}
                    onChange={(event) => {
                      setAmount(event.target.value);
                      setFormError(null);
                    }}
                    placeholder="Ej. 50000"
                    autoComplete="off"
                    aria-describedby="credit-payment-hint"
                    aria-invalid={Boolean(amountError && amount) || undefined}
                  />
                </label>
                <label className="filter-field">
                  <span>Método</span>
                  <select
                    value={method}
                    onChange={(event) => setMethod(event.target.value as CreditPaymentMethod)}
                  >
                    {Object.entries(CREDIT_PAYMENT_METHOD_LABEL).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="filter-field credit-payment-note">
                  <span>Nota (opcional)</span>
                  <input
                    type="text"
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    maxLength={160}
                    autoComplete="off"
                    placeholder="Ej. transferencia Bancolombia"
                  />
                </label>
              </div>
              <p className="credit-payment-hint" id="credit-payment-hint">
                Puedes abonar cualquier monto hasta el saldo pendiente. El abono queda en el historial.
              </p>
              <div className="inline-actions credit-payment-actions">
                <button
                  type="submit"
                  className="button button-primary button-compact"
                  disabled={payment.isPending || Boolean(amountError)}
                >
                  {payment.isPending ? 'Registrando…' : 'Registrar abono'}
                </button>
                <button
                  type="button"
                  className="button button-ghost button-compact"
                  onClick={fillFullBalance}
                  disabled={payment.isPending}
                >
                  Abonar saldo total ({formatMinor(balanceMinor)})
                </button>
              </div>
              {payment.isError ? (
                <p className="dash-form-error" role="alert">
                  {creditErrorMessage(payment.error)}
                </p>
              ) : null}
              {formError ? (
                <p className="dash-form-error" role="alert">{formError}</p>
              ) : null}
            </form>
          ) : null}

          {credit.status === 'open' && settled ? (
            <section className="credit-close-box" aria-labelledby="credit-close-title">
              <h3 id="credit-close-title">Cerrar crédito</h3>
              <p>
                El saldo está en cero. El cierre deja el crédito solo de consulta y no se puede
                deshacer.
              </p>
              {!canManage ? (
                <p className="credit-payment-hint">
                  Tu grupo puede consultar el crédito, pero no cerrarlo.
                </p>
              ) : confirmingClose ? (
                <div className="inline-actions">
                  <button
                    type="button"
                    className="button button-primary button-compact"
                    onClick={() => close.mutate()}
                    disabled={close.isPending}
                  >
                    {close.isPending ? 'Cerrando…' : 'Confirmar cierre'}
                  </button>
                  <button
                    type="button"
                    className="button button-ghost button-compact"
                    onClick={() => setConfirmingClose(false)}
                    disabled={close.isPending}
                  >
                    Cancelar
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="button button-primary button-compact"
                  onClick={() => setConfirmingClose(true)}
                >
                  Cerrar crédito
                </button>
              )}
            </section>
          ) : null}

          {credit.status === 'open' && !settled ? (
            <p className="credit-payment-hint" id="credit-close-gate">
              {canManage
                ? `Solo podrás cerrar el crédito cuando el saldo llegue a cero. Saldo actual: ${formatMinor(balanceMinor)}.`
                : 'Tu grupo puede consultar el crédito, pero no registrar abonos.'}
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}
