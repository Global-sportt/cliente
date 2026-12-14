import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { useDraftState } from '../../dashboard/useDraftState';
import { shouldRetry } from '../../api/client';
import {
  createDiscountCode,
  deactivateDiscountCode,
  discountCodeFormErrors,
  discountKeys,
  listDiscountCodes,
  listPromotions,
  type DiscountCode,
} from '../../api/discounts';
import { usePermissions } from '../../auth/usePermissions';
import { Alert } from '../../components/Alert';
import { useToast } from '../../components/ToastProvider';
import { VenueSwitch } from '../../components/dashboard/VenueSwitch';
import {
  CalendarGlyph,
  CopyGlyph,
  InfoGlyph,
  PercentGlyph,
  PlusGlyph,
  PowerGlyph,
  RefreshGlyph,
  ShieldGlyph,
  SparkGlyph,
  TagGlyph,
  TicketGlyph,
  UsersGlyph,
} from '../../components/dashboard/content/ContentIcons';
import {
  ContentField,
  StatusPill,
} from '../../components/dashboard/content/ContentUi';
import {
  discountCodeCreateInput,
  discountCodeState,
  discountCodeStateLabel,
  emptyDiscountCodeDraft,
  formatDayKey,
  validateDiscountCodeDraft,
  type DiscountCodeDraft,
  type DiscountCodeFieldErrors,
  type DiscountCodeStateName,
} from '../../dashboard/promotions';
import { useVenueContext } from '../../dashboard/useVenueContext';
import { dateInTimeZone, dayKeyFromInstant } from '../../dashboard/venueTime';
import { generatePromoCode } from '../../mocks/ownerContent';

const FALLBACK_TIME_ZONE = 'America/Bogota';

const STATE_TONE: Record<DiscountCodeStateName, 'ok' | 'off' | 'warn' | 'expired'> = {
  active: 'ok',
  scheduled: 'warn',
  used: 'off',
  expired: 'expired',
  inactive: 'off',
};

/**
 * Códigos de descuento de la sede contra `src/modules/discounts` de la API.
 *
 * El contrato es más simple que el mock anterior: porcentaje entero 1–100, una
 * vigencia y un solo canje. La API no asocia códigos a personas ni acepta valor
 * fijo, así que el formulario no los ofrece.
 */
export function CodigosPage() {
  const data = useVenueContext();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const { requirePermission } = usePermissions(data.establishmentId ?? undefined);

  const timeZone = data.timeZone ?? FALLBACK_TIME_ZONE;
  const today = data.today ?? dateInTimeZone(timeZone);
  const establishmentId = data.establishmentId;
  const canRead = requirePermission('price:read');
  const canManage = requirePermission('price:manage');
  const hasClientHint = Boolean(searchParams.get('clientId'));

  const codesQuery = useQuery({
    queryKey: discountKeys.codes(establishmentId ?? 'none'),
    queryFn: () => listDiscountCodes(establishmentId!),
    enabled: Boolean(establishmentId) && canRead,
    retry: shouldRetry,
  });

  const promotionsQuery = useQuery({
    queryKey: discountKeys.promotions(establishmentId ?? 'none'),
    queryFn: () => listPromotions(establishmentId!),
    enabled: Boolean(establishmentId) && canRead,
    retry: shouldRetry,
  });

  const codes = codesQuery.data ?? [];
  const promotions = promotionsQuery.data ?? [];

  const [draft, setDraft, revision] = useDraftState<DiscountCodeDraft>(() =>
    emptyDiscountCodeDraft(today),
  );
  const [errors, setErrors] = useState<DiscountCodeFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  const associationFor = (code: DiscountCode): string | null =>
    promotions.find((promotion) => promotion.discountCode?.id === code.id)?.name ??
    null;

  /**
   * Sede del último render. La respuesta de una mutación lanzada en A no debe
   * escribir en el borrador ni en los errores de la sede B.
   */
  const venueRef = useRef<string | null>(establishmentId);
  venueRef.current = establishmentId;

  /**
   * Invalida la sede donde se lanzó la mutación aunque ya no esté activa: su
   * listado sigue en caché y la API ya cambió.
   */
  const invalidate = async (venueId: string | null | undefined) => {
    if (!venueId) return;
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: discountKeys.codes(venueId) }),
      // El listado de promociones muestra el código asociado.
      queryClient.invalidateQueries({
        queryKey: discountKeys.promotions(venueId),
      }),
    ]);
  };

  type VenueContext = { venueId: string | null };

  const create = useMutation({
    mutationFn: async () => {
      if (!establishmentId) throw new Error('No hay una sede activa.');
      const nextErrors = validateDiscountCodeDraft(draft, today, codes);
      if (Object.keys(nextErrors).length > 0) {
        setErrors(nextErrors);
        throw Object.assign(new Error('datos-invalidos'), { handled: true });
      }
      return createDiscountCode(establishmentId, discountCodeCreateInput(draft, timeZone));
    },
    onMutate: () => ({ venueId: establishmentId, revision: revision.current }),
    onSuccess: async (created, _variables, context) => {
      const venueId = context?.venueId ?? null;
      await invalidate(venueId);
      toast.success({
        title: `Código ${created.code} creado`,
        message: `Descuento del ${created.percentage}% vigente hasta el ${formatDayKey(
          dayKeyFromInstant(created.validUntil, timeZone),
        )}.`,
      });
      // Si el dueño ya escribe en otra sede, ese borrador no se toca.
      if (venueId !== venueRef.current || context?.revision !== revision.current) return;
      setDraft(emptyDiscountCodeDraft(today));
      setErrors({});
      setFormError(null);
    },
    onError: (error: unknown, _variables, context) => {
      if (
        error &&
        typeof error === 'object' &&
        (error as { handled?: boolean }).handled
      ) {
        return;
      }
      if (context?.venueId !== venueRef.current) return;
      const mapped = discountCodeFormErrors(error);
      if (context?.revision !== revision.current) {
        toast.error({
          title: 'No se creó el código enviado',
          message: mapped.formError ?? 'Revisa los datos antes de volver a enviar.',
        });
        return;
      }
      setErrors(mapped.fields);
      // Lo escrito se conserva: el dueño corrige el código y reintenta.
      setFormError(mapped.formError);
    },
  });

  /**
   * El borrador del código pertenece a la sede donde se escribió: al cambiar
   * de sede se descarta para no crear el código en la sede equivocada.
   */
  const lastVenueRef = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (lastVenueRef.current === undefined) {
      lastVenueRef.current = establishmentId;
      return;
    }
    if (lastVenueRef.current === establishmentId) return;
    lastVenueRef.current = establishmentId;
    setDraft(emptyDiscountCodeDraft(today));
    setErrors({});
    setFormError(null);
    create.reset();
  }, [establishmentId, today, create]);

  const deactivate = useMutation({
    mutationFn: (code: DiscountCode) =>
      deactivateDiscountCode(establishmentId!, code.id),
    onMutate: (): VenueContext => ({ venueId: establishmentId }),
    onSuccess: async (saved, _code, context) => {
      await invalidate(context?.venueId ?? null);
      toast.success({
        title: 'Código desactivado',
        message: `${saved.code} ya no se puede canjear.`,
      });
    },
    onError: (error: unknown, _code, context) => {
      if ((context?.venueId ?? null) !== venueRef.current) return;
      setFormError(discountCodeFormErrors(error).formError);
    },
  });

  const set = <K extends keyof DiscountCodeDraft>(
    key: K,
    value: DiscountCodeDraft[K],
  ) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
    setFormError(null);
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canManage) return;
    setFormError(null);
    create.mutate();
  };

  const copy = async (code: DiscountCode) => {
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

  const now = new Date();

  return (
    <section className="dash-page content-page">
      <header className="dash-page-head content-page-head">
        <div>
          <h2>Códigos promocionales</h2>
          <p>
            Crea códigos de descuento para la sede. Cada código se canjea una
            sola vez al crear la reserva y el servidor valida su vigencia.
          </p>
        </div>
        <VenueSwitch />
      </header>

      {data.pendingEstablishments ? (
        <p className="dash-empty">Cargando tu sede…</p>
      ) : null}
      {!data.pendingEstablishments && !establishmentId ? (
        <p className="dash-empty">No administras una sede activa.</p>
      ) : null}

      {establishmentId && !canRead ? (
        <p className="dash-empty">
          Tu membresía no puede consultar los códigos de esta sede.
        </p>
      ) : null}

      {establishmentId && canRead ? (
        <>
          {hasClientHint ? (
            <p className="content-info">
              <InfoGlyph /> El código queda abierto a la sede: la API todavía no
              asocia códigos a un cliente específico.
            </p>
          ) : null}

          <div className="content-grid content-grid-codes">
            {canManage ? (
              <section className="dash-card content-card" aria-labelledby="code-form-title">
                <h3 id="code-form-title" className="content-card-title">
                  <TicketGlyph /> Crear código promocional
                </h3>

                {formError ? <Alert error={formError} /> : null}

                <form className="content-form" onSubmit={submit} noValidate>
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
                        maxLength={32}
                        placeholder="VERANO10"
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

                  <ContentField
                    id="code-discount"
                    label="Porcentaje de descuento"
                    required
                    error={errors.percentage}
                  >
                    <div className="content-input-suffix">
                      <input
                        id="code-discount"
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={100}
                        step={1}
                        value={draft.percentage}
                        aria-invalid={Boolean(errors.percentage) || undefined}
                        aria-describedby={
                          errors.percentage ? 'code-discount-error' : undefined
                        }
                        onChange={(event) => set('percentage', event.target.value)}
                      />
                      <span aria-hidden="true">%</span>
                    </div>
                  </ContentField>

                  <div className="content-field-row">
                    <ContentField
                      id="code-from"
                      label="Vigente desde"
                      required
                      error={errors.validFrom}
                    >
                      <input
                        id="code-from"
                        type="date"
                        min={today}
                        value={draft.validFrom}
                        aria-invalid={Boolean(errors.validFrom) || undefined}
                        aria-describedby={
                          errors.validFrom ? 'code-from-error' : undefined
                        }
                        onChange={(event) => set('validFrom', event.target.value)}
                      />
                    </ContentField>

                    <ContentField
                      id="code-until"
                      label="Vigente hasta"
                      required
                      error={errors.validUntil}
                    >
                      <input
                        id="code-until"
                        type="date"
                        min={draft.validFrom || today}
                        value={draft.validUntil}
                        aria-invalid={Boolean(errors.validUntil) || undefined}
                        aria-describedby={
                          errors.validUntil ? 'code-until-error' : undefined
                        }
                        onChange={(event) => set('validUntil', event.target.value)}
                      />
                    </ContentField>
                  </div>

                  <p className="content-info">
                    <InfoGlyph /> El código es de un solo uso: lo consume la
                    creación de la reserva. El porcentaje se aplica sobre la
                    tarifa que calcula el servidor.
                  </p>

                  <div className="content-actions">
                    <button
                      type="submit"
                      className="button button-primary"
                      disabled={create.isPending}
                    >
                      <PlusGlyph />{' '}
                      {create.isPending ? 'Creando…' : 'Crear código promocional'}
                    </button>
                    <button
                      type="button"
                      className="button button-ghost"
                      onClick={() => {
                        setDraft(emptyDiscountCodeDraft(today));
                        setErrors({});
                        setFormError(null);
                        create.reset();
                      }}
                    >
                      Limpiar
                    </button>
                  </div>
                </form>
              </section>
            ) : null}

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
                    <p>El código deja de funcionar al terminar su vigencia.</p>
                  </div>
                </li>
                <li>
                  <span className="content-rule-icon content-rule-green">
                    <PercentGlyph />
                  </span>
                  <div>
                    <strong>Porcentaje entero</strong>
                    <p>Entre 1 % y 100 %, sobre la tarifa del servidor.</p>
                  </div>
                </li>
                <li>
                  <span className="content-rule-icon content-rule-violet">
                    <UsersGlyph />
                  </span>
                  <div>
                    <strong>Un solo canje</strong>
                    <p>Una reserva consume el código; no se reutiliza.</p>
                  </div>
                </li>
              </ul>
              <p className="content-rules-note">
                <SparkGlyph /> Asocia un código a una promoción desde{' '}
                <a href="/panel/promociones">Promociones</a>.
              </p>
            </aside>
          </div>

          <section className="dash-card content-card" aria-labelledby="codes-list-title">
            <div className="content-list-head">
              <h3 id="codes-list-title" className="content-card-title">
                <TicketGlyph /> Códigos creados
              </h3>
              <span className="content-count">{codes.length} en total</span>
            </div>

            {codesQuery.isPending ? (
              <p className="content-empty">Cargando códigos…</p>
            ) : codesQuery.isError ? (
              <p className="content-empty">
                {discountCodeFormErrors(codesQuery.error).formError}
              </p>
            ) : codes.length === 0 ? (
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
                      <th scope="col">Estado</th>
                      <th scope="col">
                        <span className="content-visually-hidden">Acciones</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {codes.map((code) => {
                      const state = discountCodeState(code, now);
                      const association = associationFor(code);
                      return (
                        <tr key={code.id}>
                          <td>
                            <strong className="content-code">{code.code}</strong>
                          </td>
                          <td>{code.percentage}%</td>
                          <td>
                            <span className="content-association-value">
                              <TagGlyph size={14} />
                              {association ?? 'Abierto a la sede'}
                            </span>
                          </td>
                          <td className="content-date-range">
                            {formatDayKey(dayKeyFromInstant(code.validFrom, timeZone))} -{' '}
                            {formatDayKey(dayKeyFromInstant(code.validUntil, timeZone))}
                          </td>
                          <td>
                            <StatusPill tone={STATE_TONE[state]}>
                              {discountCodeStateLabel(state)}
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
                              {canManage && code.active && !code.usedAt ? (
                                <button
                                  type="button"
                                  className="content-icon-btn"
                                  aria-label={`Desactivar ${code.code}`}
                                  title="Desactivar"
                                  onClick={() => deactivate.mutate(code)}
                                >
                                  <PowerGlyph />
                                </button>
                              ) : null}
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
