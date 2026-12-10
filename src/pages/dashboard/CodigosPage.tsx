import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { customerKeys, fetchEstablishmentCustomers } from '../../api/customers';
import { shouldRetry } from '../../api/client';
import type { PromoCodeAssignClient, PromoCodeNavigationState } from '../../dashboard/promoCodeNavigation';
import { useToast } from '../../components/ToastProvider';
import { VenueSwitch } from '../../components/dashboard/VenueSwitch';
import {
  CalendarGlyph,
  CopyGlyph,
  InfoGlyph,
  MoneyGlyph,
  PercentGlyph,
  PlusGlyph,
  PowerGlyph,
  RefreshGlyph,
  ShieldGlyph,
  SparkGlyph,
  TagGlyph,
  TicketGlyph,
  UserGlyph,
  UsersGlyph,
} from '../../components/dashboard/content/ContentIcons';
import {
  ContentField,
  DemoBadge,
  StatusPill,
} from '../../components/dashboard/content/ContentUi';
import { useOwnerContent } from '../../dashboard/useOwnerContent';
import { useVenueContext } from '../../dashboard/useVenueContext';
import {
  discountLabel,
  formatDate,
  generatePromoCode,
  MOCK_CITY,
  MOCK_CLIENTS,
  normalizeCode,
  promoCodeLabel,
  promoCodeState,
  shiftDay,
  todayKey,
  validatePromoCodeDraft,
  type CodeAssociation,
  type DiscountType,
  type FieldErrors,
  type PromoCode,
  type PromoCodeDraft,
} from '../../mocks/ownerContent';
import { allowsOwnerContentDemoClients } from '../../lib/apiMode';
import { createPromoCode, setPromoCodeStatus } from '../../mocks/ownerContentStore';

function emptyDraft(): PromoCodeDraft {
  return {
    code: '',
    discountType: 'percent',
    discountValue: 20,
    expiresAt: shiftDay(todayKey(), 15),
    maxRedemptions: 100,
    onePerUser: true,
    association: 'promotion',
    promotionId: '',
    clientId: '',
  };
}

export function CodigosPage() {
  const data = useVenueContext();
  const content = useOwnerContent(data.establishmentId);
  const toast = useToast();
  const today = data.today ?? todayKey();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navState = (location.state ?? null) as PromoCodeNavigationState | null;

  const customersQuery = useQuery({
    queryKey: customerKeys.list(data.establishmentId ?? 'none'),
    queryFn: () => fetchEstablishmentCustomers(data.establishmentId!, 100),
    enabled: Boolean(data.establishmentId),
    retry: shouldRetry,
  });

  const customersLoading =
    Boolean(data.establishmentId) &&
    (customersQuery.isPending || customersQuery.isFetching);

  const appliedUrlClientIdRef = useRef<string | null>(null);
  const userPickedClientRef = useRef(false);
  const userTouchedAssociationRef = useRef(false);
  const clientSnapshotRef = useRef<{
    id: string;
    name: string;
    email: string;
  } | null>(null);

  const clientOptions = useMemo(() => {
    const fromApi =
      customersQuery.data?.map((customer) => ({
        id: customer.id,
        name: customer.displayName?.trim() || customer.email,
        email: customer.email,
      })) ?? [];

    const pinned = clientSnapshotRef.current;
    if (customersLoading) {
      if (pinned && !fromApi.some((item) => item.id === pinned.id)) {
        return [...fromApi, pinned];
      }
      return fromApi;
    }

    const demoClientsAllowed =
      customersQuery.isSuccess &&
      allowsOwnerContentDemoClients() &&
      fromApi.length === 0;
    const base =
      fromApi.length > 0
        ? fromApi
        : demoClientsAllowed
          ? MOCK_CLIENTS.map((client) => ({
              id: client.id,
              name: client.name,
              email: client.email,
            }))
          : [];

    const clientId = searchParams.get('clientId')?.trim() ?? '';
    const assignClient = navState?.assignClient ?? null;
    if (clientId && !base.some((item) => item.id === clientId)) {
      const extra =
        assignClient?.id === clientId
          ? assignClient
          : {
              id: clientId,
              name:
                clientId.length > 12
                  ? `Cliente ${clientId.slice(0, 8)}…`
                  : `Cliente ${clientId}`,
              email: '',
            };
      return [...base, extra];
    }
    return base;
  }, [
    customersQuery.data,
    customersQuery.isSuccess,
    customersLoading,
    navState?.assignClient,
    searchParams,
  ]);

  const [draft, setDraft] = useState<PromoCodeDraft>(emptyDraft);
  const [errors, setErrors] = useState<FieldErrors>({});

  useEffect(() => {
    setDraft(emptyDraft());
    setErrors({});
    appliedUrlClientIdRef.current = null;
    userPickedClientRef.current = false;
    userTouchedAssociationRef.current = false;
    clientSnapshotRef.current = null;
  }, [data.establishmentId]);

  const urlClientId = searchParams.get('clientId')?.trim() ?? '';

  useEffect(() => {
    if (
      appliedUrlClientIdRef.current &&
      appliedUrlClientIdRef.current !== urlClientId
    ) {
      appliedUrlClientIdRef.current = null;
    }
  }, [urlClientId]);

  useEffect(() => {
    if (
      !urlClientId ||
      userPickedClientRef.current ||
      userTouchedAssociationRef.current ||
      customersLoading
    ) {
      return;
    }
    if (appliedUrlClientIdRef.current === urlClientId) return;

    const assignClient = navState?.assignClient ?? null;
    const preselected = resolvePreselectedClient(
      urlClientId,
      assignClient,
      clientOptions,
    );
    if (!preselected) return;

    appliedUrlClientIdRef.current = urlClientId;
    clientSnapshotRef.current = preselected;
    setDraft((current) => ({
      ...current,
      association: 'client',
      clientId: preselected.id,
      promotionId: '',
    }));
    setErrors({});
  }, [urlClientId, navState?.assignClient, clientOptions, customersLoading]);

  useEffect(() => {
    if (customersLoading || !customersQuery.isSuccess) return;
    setDraft((current) => {
      if (current.association !== 'client' || !current.clientId) return current;
      if (clientOptions.some((item) => item.id === current.clientId)) {
        return current;
      }
      return { ...current, clientId: '' };
    });
  }, [clientOptions, customersLoading, customersQuery.isSuccess]);

  useEffect(() => {
    if (draft.association !== 'client') return;
    if (customersLoading || !customersQuery.isSuccess) return;
    if (!draft.clientId) return;
    if (clientOptions.some((item) => item.id === draft.clientId)) {
      setErrors((current) => {
        if (!current.clientId) return current;
        const { clientId: _, ...rest } = current;
        return rest;
      });
      return;
    }
    setErrors((current) => ({
      ...current,
      clientId: 'Selecciona un cliente de la lista actual.',
    }));
  }, [
    clientOptions,
    customersLoading,
    customersQuery.isSuccess,
    draft.association,
    draft.clientId,
  ]);

  const set = <K extends keyof PromoCodeDraft>(key: K, value: PromoCodeDraft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!data.establishmentId) return;

    const nextErrors = validatePromoCodeDraft(draft, today, content.codes);
    if (draft.association === 'client') {
      if (customersLoading) {
        nextErrors.clientId =
          'Espera a que termine de cargar la lista de clientes.';
      } else {
        const match =
          clientOptions.find((item) => item.id === draft.clientId) ??
          (clientSnapshotRef.current?.id === draft.clientId
            ? clientSnapshotRef.current
            : null);
        if (draft.clientId && !match) {
          nextErrors.clientId =
            'Selecciona un cliente de la lista actual.';
        }
      }
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const client =
      draft.association === 'client'
        ? clientOptions.find((item) => item.id === draft.clientId) ??
          (clientSnapshotRef.current?.id === draft.clientId
            ? clientSnapshotRef.current
            : null)
        : null;

    const created = createPromoCode({
      establishmentId: data.establishmentId,
      code: normalizeCode(draft.code),
      discountType: draft.discountType,
      discountValue:
        draft.discountType === 'fixed'
          ? Math.round(Number(draft.discountValue) * 100)
          : Number(draft.discountValue),
      expiresAt: draft.expiresAt,
      maxRedemptions: Number(draft.maxRedemptions),
      onePerUser: draft.onePerUser,
      association: draft.association,
      promotionId: draft.promotionId,
      clientId: draft.clientId,
      clientName: client?.name,
      clientEmail: client?.email,
    });

    toast.success({
      title: `Código ${created.code} creado`,
      message: client
        ? `Se enviaría por correo y push a ${client.name} (${client.email}). Demo: no se envía nada real.`
        : `Disponible hasta el ${formatDate(created.expiresAt)}. Demo local.`,
    });
    setDraft(emptyDraft());
    setErrors({});
  };

  const copy = async (code: PromoCode) => {
    try {
      await navigator.clipboard.writeText(code.code);
      toast.success({ title: 'Código copiado', message: code.code });
    } catch {
      toast.error({
        title: 'No pudimos copiar',
        message: 'Copia el código manualmente.',
      });
    }
  };

  const toggleCode = (code: PromoCode) => {
    const status = code.status === 'active' ? 'inactive' : 'active';
    setPromoCodeStatus(code.id, status);
    toast.success({
      title: status === 'active' ? 'Código reactivado' : 'Código desactivado',
      message: code.code,
    });
  };

  const discountValueLabel =
    draft.discountType === 'percent' ? 'Porcentaje de descuento' : 'Valor del descuento (COP)';

  return (
    <section className="dash-page content-page">
      <header className="dash-page-head content-page-head">
        <div>
          <h2>
            Códigos promocionales <DemoBadge />
          </h2>
          <p>
            Crea códigos de descuento y define quién puede reclamarlos. Solo se
            mostrarán a jugadores de {MOCK_CITY}.
          </p>
        </div>
        <VenueSwitch />
      </header>

      {data.pendingEstablishments ? (
        <p className="dash-empty">Cargando tu sede…</p>
      ) : null}
      {!data.pendingEstablishments && !data.establishmentId ? (
        <p className="dash-empty">No administras una sede activa.</p>
      ) : null}

      {data.establishmentId ? (
        <>
          <div className="content-grid content-grid-codes">
            <section className="dash-card content-card" aria-labelledby="code-form-title">
              <h3 id="code-form-title" className="content-card-title">
                <TicketGlyph /> Crear código promocional
              </h3>

              <form className="content-form" onSubmit={submit} noValidate>
                <fieldset className="content-segment">
                  <legend className="content-label">Tipo de descuento *</legend>
                  <div className="content-segment-options">
                    <label
                      className={
                        draft.discountType === 'percent' ? 'is-active' : undefined
                      }
                    >
                      <input
                        type="radio"
                        name="discount-type"
                        value="percent"
                        checked={draft.discountType === 'percent'}
                        onChange={() => set('discountType', 'percent' as DiscountType)}
                      />
                      <PercentGlyph size={16} /> Porcentaje
                    </label>
                    <label
                      className={draft.discountType === 'fixed' ? 'is-active' : undefined}
                    >
                      <input
                        type="radio"
                        name="discount-type"
                        value="fixed"
                        checked={draft.discountType === 'fixed'}
                        onChange={() => set('discountType', 'fixed' as DiscountType)}
                      />
                      <MoneyGlyph size={16} /> Valor fijo
                    </label>
                  </div>
                </fieldset>

                <ContentField
                  id="code-discount"
                  label={discountValueLabel}
                  required
                  error={errors.discountValue}
                >
                  <div className="content-input-suffix">
                    <input
                      id="code-discount"
                      type="number"
                      inputMode="numeric"
                      min={draft.discountType === 'percent' ? 1 : 100}
                      max={draft.discountType === 'percent' ? 100 : undefined}
                      step={1}
                      value={draft.discountValue}
                      aria-invalid={Boolean(errors.discountValue) || undefined}
                      aria-describedby={
                        errors.discountValue ? 'code-discount-error' : undefined
                      }
                      onChange={(event) =>
                        set(
                          'discountValue',
                          event.target.value === '' ? '' : Number(event.target.value),
                        )
                      }
                    />
                    <span aria-hidden="true">
                      {draft.discountType === 'percent' ? '%' : '$'}
                    </span>
                  </div>
                </ContentField>

                <ContentField
                  id="code-value"
                  label="Código promocional"
                  required
                  error={errors.code}
                >
                  <div className="content-input-action">
                    <input
                      id="code-value"
                      value={draft.code}
                      maxLength={24}
                      placeholder="DIELUZ20"
                      autoComplete="off"
                      spellCheck={false}
                      aria-invalid={Boolean(errors.code) || undefined}
                      aria-describedby={errors.code ? 'code-value-error' : undefined}
                      onChange={(event) => set('code', event.target.value.toUpperCase())}
                    />
                    <button
                      type="button"
                      className="button button-ghost"
                      onClick={() => set('code', generatePromoCode())}
                    >
                      <RefreshGlyph /> Generar código
                    </button>
                  </div>
                </ContentField>

                <div className="content-field-row">
                  <ContentField
                    id="code-expires"
                    label="Fecha de vencimiento"
                    required
                    error={errors.expiresAt}
                  >
                    <input
                      id="code-expires"
                      type="date"
                      min={today}
                      value={draft.expiresAt}
                      aria-invalid={Boolean(errors.expiresAt) || undefined}
                      aria-describedby={
                        errors.expiresAt ? 'code-expires-error' : undefined
                      }
                      onChange={(event) => set('expiresAt', event.target.value)}
                    />
                  </ContentField>

                  <ContentField
                    id="code-max"
                    label="Número máximo de reclamos"
                    required
                    error={errors.maxRedemptions}
                  >
                    <input
                      id="code-max"
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={100000}
                      value={draft.maxRedemptions}
                      aria-invalid={Boolean(errors.maxRedemptions) || undefined}
                      aria-describedby={
                        errors.maxRedemptions ? 'code-max-error' : undefined
                      }
                      onChange={(event) =>
                        set(
                          'maxRedemptions',
                          event.target.value === '' ? '' : Number(event.target.value),
                        )
                      }
                    />
                  </ContentField>
                </div>

                <fieldset className="content-association">
                  <legend className="content-label">Asociar código a *</legend>
                  <div className="content-association-options">
                    <label>
                      <input
                        type="radio"
                        name="code-association"
                        value="promotion"
                        checked={draft.association === 'promotion'}
                        onChange={() => {
                          userTouchedAssociationRef.current = true;
                          set('association', 'promotion' as CodeAssociation);
                          set('clientId', '');
                        }}
                      />
                      Una promoción
                    </label>
                    <label>
                      <input
                        type="radio"
                        name="code-association"
                        value="client"
                        checked={draft.association === 'client'}
                        onChange={() => {
                          userTouchedAssociationRef.current = true;
                          set('association', 'client' as CodeAssociation);
                          set('promotionId', '');
                        }}
                      />
                      Un cliente específico
                    </label>
                    <label>
                      <input
                        type="radio"
                        name="code-association"
                        value="none"
                        checked={draft.association === 'none'}
                        onChange={() => {
                          userTouchedAssociationRef.current = true;
                          set('association', 'none' as CodeAssociation);
                          set('promotionId', '');
                          set('clientId', '');
                        }}
                      />
                      Sin asociación
                    </label>
                  </div>
                </fieldset>

                {draft.association === 'promotion' ? (
                  <ContentField
                    id="code-promotion"
                    label="Seleccionar promoción"
                    required
                    error={errors.promotionId}
                  >
                    <select
                      id="code-promotion"
                      value={draft.promotionId}
                      aria-invalid={Boolean(errors.promotionId) || undefined}
                      aria-describedby={
                        errors.promotionId ? 'code-promotion-error' : undefined
                      }
                      onChange={(event) => set('promotionId', event.target.value)}
                    >
                      <option value="">Selecciona una promoción</option>
                      {content.promotions.map((promotion) => (
                        <option key={promotion.id} value={promotion.id}>
                          {promotion.title}
                        </option>
                      ))}
                    </select>
                  </ContentField>
                ) : null}

                {draft.association === 'client' ? (
                  <ContentField
                    id="code-client"
                    label="Seleccionar cliente"
                    required
                    error={errors.clientId}
                  >
                    <select
                      id="code-client"
                      value={draft.clientId}
                      disabled={customersLoading}
                      aria-invalid={Boolean(errors.clientId) || undefined}
                      aria-describedby={
                        errors.clientId ? 'code-client-error' : undefined
                      }
                      onChange={(event) => {
                        userPickedClientRef.current = true;
                        const nextId = event.target.value;
                        set('clientId', nextId);
                        const picked = clientOptions.find((item) => item.id === nextId);
                        clientSnapshotRef.current = picked ?? null;
                      }}
                    >
                      <option value="">
                        {customersLoading
                          ? 'Cargando clientes…'
                          : 'Selecciona un cliente'}
                      </option>
                      {clientOptions.map((client) => (
                        <option key={client.id} value={client.id}>
                          {client.name} · {client.email}
                        </option>
                      ))}
                    </select>
                  </ContentField>
                ) : null}

                <p className="content-info">
                  <InfoGlyph /> Cada usuario podrá reclamar este código una sola
                  vez. Al alcanzar el máximo de reclamos, el código dejará de
                  estar disponible.
                </p>

                <label className="content-check">
                  <input type="checkbox" checked readOnly />
                  Un solo reclamo por usuario (obligatorio)
                </label>

                <div className="content-actions">
                  <button type="submit" className="button button-primary">
                    <PlusGlyph /> Crear código promocional
                  </button>
                  <button
                    type="button"
                    className="button button-ghost"
                    onClick={() => {
                      setDraft(emptyDraft());
                      setErrors({});
                    }}
                  >
                    Limpiar
                  </button>
                </div>
              </form>
            </section>

            <aside className="dash-card content-rules" aria-labelledby="code-rules-title">
              <h3 id="code-rules-title" className="content-card-title">
                <ShieldGlyph /> Reglas del código
              </h3>
              <ul>
                <li>
                  <span className="content-rule-icon content-rule-blue">
                    <CalendarGlyph />
                  </span>
                  <div>
                    <strong>Vigencia limitada</strong>
                    <p>El código deja de funcionar en la fecha de vencimiento.</p>
                  </div>
                </li>
                <li>
                  <span className="content-rule-icon content-rule-green">
                    <UsersGlyph />
                  </span>
                  <div>
                    <strong>Máximo de reclamos</strong>
                    <p>Al llegar al cupo, el código se agota automáticamente.</p>
                  </div>
                </li>
                <li>
                  <span className="content-rule-icon content-rule-violet">
                    <UserGlyph />
                  </span>
                  <div>
                    <strong>Un uso por usuario</strong>
                    <p>La misma persona no puede reclamarlo dos veces.</p>
                  </div>
                </li>
              </ul>
              {draft.association === 'client' ? (
                <p className="content-rules-note">
                  <SparkGlyph /> Al crear un código para un cliente, se envía por
                  correo y notificación push. Solo esa persona puede reclamarlo.
                </p>
              ) : null}
            </aside>
          </div>

          <section className="dash-card content-card" aria-labelledby="codes-list-title">
            <div className="content-list-head">
              <h3 id="codes-list-title" className="content-card-title">
                <TicketGlyph /> Códigos creados
              </h3>
              <span className="content-count">{content.codes.length} en total</span>
            </div>

            {!content.ready ? (
              <p className="content-empty">Cargando códigos…</p>
            ) : content.codes.length === 0 ? (
              <p className="content-empty">Todavía no has creado códigos.</p>
            ) : (
              <div className="content-table-wrap">
                <table className="content-table">
                  <thead>
                    <tr>
                      <th scope="col">Código</th>
                      <th scope="col">Descuento</th>
                      <th scope="col">Asociación</th>
                      <th scope="col">Vigencia</th>
                      <th scope="col">Reclamos</th>
                      <th scope="col">Estado</th>
                      <th scope="col">
                        <span className="content-visually-hidden">Acciones</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {content.codes.map((code) => {
                      const state = promoCodeState(code, today);
                      const association =
                        code.promotionId
                          ? content.promotions.find(
                              (promotion) => promotion.id === code.promotionId,
                            )?.title ?? 'Promoción'
                          : code.clientName ?? 'Abierto';
                      return (
                        <tr key={code.id}>
                          <td>
                            <strong className="content-code">{code.code}</strong>
                          </td>
                          <td>{discountLabel(code)}</td>
                          <td>
                            <span className="content-association-value">
                              {code.clientName ? <UserGlyph size={14} /> : <TagGlyph size={14} />}
                              {association}
                            </span>
                          </td>
                          <td>{formatDate(code.expiresAt)}</td>
                          <td>
                            {code.redeemedBy.length} / {code.maxRedemptions}
                          </td>
                          <td>
                            <StatusPill
                              tone={
                                state === 'active'
                                  ? 'ok'
                                  : state === 'exhausted'
                                    ? 'warn'
                                    : state === 'expired'
                                      ? 'expired'
                                      : 'off'
                              }
                            >
                              {promoCodeLabel(state)}
                            </StatusPill>
                          </td>
                          <td>
                            <div className="content-row-actions">
                              <button
                                type="button"
                                className="content-icon-btn"
                                aria-label={`Copiar ${code.code}`}
                                title="Copiar código"
                                onClick={() => void copy(code)}
                              >
                                <CopyGlyph />
                              </button>
                              <button
                                type="button"
                                className="content-icon-btn"
                                aria-label={
                                  code.status === 'active'
                                    ? `Desactivar ${code.code}`
                                    : `Reactivar ${code.code}`
                                }
                                title={
                                  code.status === 'active' ? 'Desactivar' : 'Reactivar'
                                }
                                onClick={() => toggleCode(code)}
                              >
                                <PowerGlyph />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : null}
    </section>
  );
}

function resolvePreselectedClient(
  clientId: string,
  assignClient: PromoCodeAssignClient | null,
  options: Array<{ id: string; name: string; email: string }>,
): PromoCodeAssignClient | null {
  if (clientId) {
    const known = options.find((item) => item.id === clientId);
    if (known) return known;
    if (assignClient?.id === clientId) return assignClient;
    return { id: clientId, name: clientId, email: '' };
  }
  return null;
}
