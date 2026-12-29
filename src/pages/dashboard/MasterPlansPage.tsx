import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { shouldRetry } from '../../api/client';
import { apiMessage } from '../../api/establishments';
import {
  adminPlanKeys,
  createAdminPlan,
  fetchAdminPlan,
  fetchAdminPlanCapabilities,
  fetchAdminPlans,
  type AdminPlanBenefit,
} from '../../api/adminPlans';
import { Alert } from '../../components/Alert';
import { Field } from '../../components/Field';
import './planPayments.css';
import { Campaigns } from './Campaigns';
import { MasterTransfers } from './Transfers';
import { BillingPanel } from './BillingPanel';
import { useMasterAccess } from '../../dashboard/useMasterAccess';

const NAME_MIN = 3;
const NAME_MAX = 80;
const LABEL_MIN = 3;
const LABEL_MAX = 160;

interface BenefitDraft {
  capability: string;
  label: string;
}

function emptyBenefit(): BenefitDraft {
  return { capability: '', label: '' };
}

function validateDraft(name: string, benefits: BenefitDraft[]): string | null {
  const trimmed = name.trim();
  if (trimmed.length < NAME_MIN || trimmed.length > NAME_MAX) {
    return 'El nombre debe tener entre 3 y 80 caracteres.';
  }
  if (benefits.length === 0) {
    return 'El plan debe incluir al menos un beneficio.';
  }

  const seen = new Set<string>();
  for (const benefit of benefits) {
    const label = benefit.label.trim();
    const capability = benefit.capability.trim();
    if (!capability) return 'Cada beneficio necesita una capacidad.';
    if (label.length < LABEL_MIN || label.length > LABEL_MAX) {
      return 'El texto del beneficio debe tener entre 3 y 160 caracteres.';
    }
    if (seen.has(capability)) {
      return 'No se admiten dos beneficios con la misma capacidad.';
    }
    seen.add(capability);
  }
  return null;
}

/**
 * Alta de planes del Maestro.
 *
 * Solo `plan:manage`. El identificador estable lo deriva la API del nombre.
 * El precio comercial no se configura aquí: el alta publica nombre y
 * beneficios, que es lo que el endpoint del Maestro acepta hoy.
 */
export function MasterPlansPage() {
  const { isMaster, checking, error, denied } = useMasterAccess();
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [benefits, setBenefits] = useState<BenefitDraft[]>([emptyBenefit()]);
  const [formError, setFormError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const plans = useQuery({
    queryKey: adminPlanKeys.list(),
    queryFn: fetchAdminPlans,
    enabled: isMaster,
    retry: (failureCount, queryError) => shouldRetry(failureCount, queryError),
  });

  const capabilities = useQuery({
    queryKey: adminPlanKeys.capabilities(),
    queryFn: fetchAdminPlanCapabilities,
    enabled: isMaster,
    retry: (failureCount, queryError) => shouldRetry(failureCount, queryError),
  });

  const detail = useQuery({
    queryKey: adminPlanKeys.detail(selectedId),
    queryFn: () => fetchAdminPlan(selectedId!),
    enabled: isMaster && Boolean(selectedId),
    retry: (failureCount, queryError) => shouldRetry(failureCount, queryError),
  });

  const create = useMutation({
    mutationFn: (input: { name: string; benefits: AdminPlanBenefit[] }) =>
      createAdminPlan(input),
    onSuccess: async (created) => {
      setDone(`Plan ${created.name} creado.`);
      setName('');
      setBenefits([emptyBenefit()]);
      setFormError(null);
      setSelectedId(created.id);
      await queryClient.invalidateQueries({ queryKey: adminPlanKeys.list() });
      queryClient.setQueryData(adminPlanKeys.detail(created.id), created);
    },
  });

  const capabilityOptions = capabilities.data ?? [];
  const selected = detail.data ?? plans.data?.find((plan) => plan.id === selectedId) ?? null;

  const unusedCapabilities = useMemo(() => {
    const used = new Set(benefits.map((benefit) => benefit.capability).filter(Boolean));
    return capabilityOptions.filter((item) => !used.has(item.code));
  }, [benefits, capabilityOptions]);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setDone(null);
    const message = validateDraft(name, benefits);
    if (message) {
      setFormError(message);
      return;
    }
    setFormError(null);
    try {
      await create.mutateAsync({
        name: name.trim(),
        benefits: benefits.map((benefit) => ({
          capability: benefit.capability.trim(),
          label: benefit.label.trim(),
        })),
      });
    } catch {
      // El aviso lee mutation.error.
    }
  };

  if (checking) {
    return <p className="dash-empty">Comprobando el acceso del maestro…</p>;
  }

  if (!isMaster) {
    return (
      <section className="dash-page">
        <header className="dash-page-head">
          <div>
            <h2>Planes</h2>
            <p>Solo el maestro puede crear planes y consultar sus beneficios.</p>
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

  return (
    <section className="dash-page">
      <header className="dash-page-head">
        <div>
          <h2>Planes</h2>
          <p>Gestiona el catálogo, los pagos de las sedes y las promociones.</p>
        </div>
      </header>

      <nav className="plan-links" aria-label="Administración de planes">
        <a href="#transferencias">Transferencias</a>
        <a href="#cartera">Facturación y cartera</a>
        <a href="#campanas">Campañas y cupones</a>
        <a href="#catalogo-planes">Catálogo</a>
      </nav>
      <MasterTransfers />
      <BillingPanel />
      <Campaigns/>
      <div className="dash-split">
        <div className="dash-card">
          <h3 id="catalogo-planes">Catálogo</h3>
          {plans.isPending && <p className="dash-empty">Cargando planes…</p>}
          {plans.error && <p className="dash-form-error">{apiMessage(plans.error)}</p>}
          {plans.data && plans.data.length === 0 && (
            <p className="dash-empty">Todavía no hay planes en el catálogo.</p>
          )}
          {plans.data && plans.data.length > 0 && (
            <ul className="dash-password-list">
              {plans.data.map((plan) => (
                <li key={plan.id}>
                  <button
                    type="button"
                    className={plan.id === selectedId ? 'dash-password-user is-on' : 'dash-password-user'}
                    onClick={() => setSelectedId(plan.id)}
                    aria-pressed={plan.id === selectedId}
                  >
                    <span>
                      <strong>{plan.name}</strong>
                      <small>{plan.id}</small>
                    </span>
                    <em>{plan.benefits.length} beneficios</em>
                  </button>
                </li>
              ))}
            </ul>
          )}

          {selectedId && (
            <div className="plan-current-detail">
              <h3>Detalle del plan</h3>
              {detail.isPending && <p className="dash-empty">Cargando el detalle…</p>}
              {detail.error && <p className="dash-form-error">{apiMessage(detail.error)}</p>}
              {selected && (
                <>
                  <p>
                    <strong>{selected.name}</strong> · {selected.id}
                  </p>
                  {selected.benefits.length === 0 ? (
                    <p className="plan-benefits-empty">Sin prestaciones adicionales.</p>
                  ) : (
                    <ul className="plan-benefits">
                      {selected.benefits.map((benefit) => (
                        <li key={benefit.capability}>
                          <span className="plan-benefit-mark" aria-hidden="true">
                            ✓
                          </span>
                          {benefit.label}
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        <form className="dash-card dash-settings" onSubmit={(event) => void onSubmit(event)}>
          <h2>Crear plan</h2>
          <p>El alta publica el nombre y los beneficios del plan.</p>
          <Field
            label="Nombre"
            name="plan-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Plan competencias"
            disabled={create.isPending}
          />

          <fieldset className="plan-benefit-fields">
            <legend>Beneficios</legend>
            {capabilities.isPending && <p className="dash-empty">Cargando capacidades…</p>}
            {capabilities.error && (
              <p className="dash-form-error">{apiMessage(capabilities.error)}</p>
            )}
            {benefits.map((benefit, index) => (
              <div key={`benefit-${index}`} className="plan-benefit-row">
                <label>
                  Capacidad
                  <select
                    value={benefit.capability}
                    disabled={create.isPending || capabilityOptions.length === 0}
                    onChange={(event) => {
                      const next = [...benefits];
                      next[index] = { ...benefit, capability: event.target.value };
                      setBenefits(next);
                    }}
                  >
                    <option value="">Elige una capacidad</option>
                    {capabilityOptions.map((item) => (
                      <option
                        key={item.code}
                        value={item.code}
                        disabled={
                          item.code !== benefit.capability &&
                          benefits.some((other) => other.capability === item.code)
                        }
                      >
                        {item.name}
                      </option>
                    ))}
                  </select>
                </label>
                <Field
                  label="Texto visible"
                  name={`benefit-label-${index}`}
                  value={benefit.label}
                  onChange={(event) => {
                    const next = [...benefits];
                    next[index] = { ...benefit, label: event.target.value };
                    setBenefits(next);
                  }}
                  placeholder="Crear competencias e inscripciones"
                  disabled={create.isPending}
                />
                {benefits.length > 1 && (
                  <button
                    type="button"
                    className="dash-payment-secondary"
                    disabled={create.isPending}
                    onClick={() => setBenefits(benefits.filter((_, itemIndex) => itemIndex !== index))}
                  >
                    Quitar
                  </button>
                )}
              </div>
            ))}
            <button
              type="button"
              className="dash-payment-secondary"
              disabled={create.isPending || unusedCapabilities.length === 0}
              onClick={() => setBenefits([...benefits, emptyBenefit()])}
            >
              Añadir beneficio
            </button>
          </fieldset>

          {formError && <p className="dash-form-error">{formError}</p>}
          <Alert error={create.error} />
          {done && (
            <p className="dash-password-done" role="status">
              {done}
            </p>
          )}
          <button className="dash-lime" type="submit" disabled={create.isPending}>
            {create.isPending ? 'Creando…' : 'Crear plan'}
          </button>
        </form>
      </div>
    </section>
  );
}
