import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '../../api/client';
import { sendBookingPaymentLinkEmail } from '../../api/bookingPaymentLinkEmail';
import { sendBookingPaymentReminder } from '../../api/bookingPaymentReminder';
import {
  apiMessage,
  establishmentKeys,
  updateEstablishment,
} from '../../api/establishments';
import { venueKeys, type Booking } from '../../api/venue';
import { PaymentReminderConfirmModal } from '../../components/dashboard/PaymentReminderConfirmModal';
import { PendingPaymentPanel } from '../../components/dashboard/PendingPaymentPanel';
import { useToast } from '../../components/ToastProvider';
import { VenueSwitch } from '../../components/dashboard/VenueSwitch';
import { PREVIEW_ESTABLISHMENT_ID } from '../../auth/routePreview';
import {
  MOCK_PLAYER_DOCUMENT,
  MOCK_PLAYER_ID,
  mockGetBooking,
  mockSendPaymentLinkEmail,
  mockSendPaymentReminder,
  mockTenantBookings,
  paymentFlowMockEnabled,
} from '../../mocks/paymentFlowMock';
import { dedupeBookingsById, upsertBookings } from '../../dashboard/bookingList';
import { toBookingView, type BookingView } from '../../dashboard/bookingView';
import { formatMinor } from '../../dashboard/model';
import { useVenueData } from '../../dashboard/useVenueData';
import { registerPlayerNationalId, resolvePlayerIdByNationalId } from '../../dashboard/playerIdentity';
import {
  formatReminderCooldownLabel,
  PAYMENT_REMINDER_COOLDOWN_MS,
} from '../../lib/paymentReminderCooldown';
import {
  readMockPaymentReminderTemplate,
  resolvedReminderTemplate,
  writeMockPaymentReminderTemplate,
} from '../../lib/paymentReminderMessage';

export function CreditsPage() {
  const data = useVenueData();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [cedula, setCedula] = useState('');
  const [reminderBookingId, setReminderBookingId] = useState<string | null>(null);
  const [pendingEmailIds, setPendingEmailIds] = useState<Set<string>>(() => new Set());
  const [modalTemplate, setModalTemplate] = useState('');
  const [confirmTarget, setConfirmTarget] = useState<{
    booking: Booking;
    view: BookingView;
    establishmentId: string | null;
  } | null>(null);
  const tenantId = data.establishmentId ?? PREVIEW_ESTABLISHMENT_ID;
  const flowMock = (import.meta.env.DEV && paymentFlowMockEnabled());
  const timeZone = data.timeZone ?? 'America/Bogota';
  const establishmentName = data.venue?.name ?? data.detail.data?.name ?? 'Tu sede';

  useEffect(() => {
    if (!flowMock) return;
    registerPlayerNationalId(MOCK_PLAYER_ID, MOCK_PLAYER_DOCUMENT);
    queryClient.setQueryData<Booking[]>(venueKeys.bookings(tenantId), (current) =>
      upsertBookings(current ?? [], mockTenantBookings(tenantId)),
    );
  }, [flowMock, tenantId, queryClient]);

  // El modal de confirmación pertenece a la sede donde se abrió.
  useEffect(() => {
    setConfirmTarget(null);
  }, [tenantId]);

  function loadReminderTemplate(): string {
    if (flowMock && data.establishmentId) {
      const mockSaved = readMockPaymentReminderTemplate(data.establishmentId);
      if (mockSaved !== null) return resolvedReminderTemplate(mockSaved);
    }
    return resolvedReminderTemplate(data.detail.data?.paymentReminderMessageTemplate);
  }

  const bookingsSnapshot = useMemo(
    () =>
      dedupeBookingsById([
        ...(data.bookings.data ?? []),
        ...(flowMock ? mockTenantBookings(tenantId) : []),
      ]),
    [data.bookings.data, flowMock, tenantId],
  );

  const views = useMemo(() => {
    const rows = bookingsSnapshot.filter(
      (booking) => booking.status === 'pending_payment' && booking.paymentMethod === 'card',
    );
    return [...rows]
      .sort((left, right) => left.startsAt.localeCompare(right.startsAt))
      .map((booking) =>
        toBookingView(
          booking,
          timeZone,
          data.courts,
          data.customers.data ?? [],
          data.memberships.data ?? [],
          formatMinor(booking.totalMinor),
        ),
      );
  }, [bookingsSnapshot, timeZone, data.courts, data.customers.data, data.memberships.data]);

  const rawById = useMemo(
    () =>
      new Map(
        bookingsSnapshot
          .filter((b) => b.status === 'pending_payment' && b.paymentMethod === 'card')
          .map((booking) => [booking.id, booking]),
      ),
    [bookingsSnapshot],
  );

  const filteredViews = useMemo(() => {
    const key = cedula.trim();
    if (!key) return views;
    const playerId = resolvePlayerIdByNationalId(key, data.customers.data ?? []);
    if (!playerId) return [];
    return views.filter((view) => rawById.get(view.id)?.playerId === playerId);
  }, [cedula, views, data.customers.data, rawById]);

  const saveTemplate = useMutation({
    mutationFn: async (template: string) => {
      const trimmed = template.trim();
      if (!data.establishmentId) throw new Error('No hay una sede activa.');
      if (flowMock) {
        writeMockPaymentReminderTemplate(data.establishmentId, trimmed);
        return { paymentReminderMessageTemplate: trimmed };
      }
      return updateEstablishment(data.establishmentId, {
        paymentReminderMessageTemplate: trimmed,
      });
    },
    onSuccess: async (result) => {
      if (data.establishmentId) {
        await queryClient.invalidateQueries({
          queryKey: establishmentKeys.detail(data.establishmentId),
        });
        queryClient.setQueryData(establishmentKeys.detail(data.establishmentId), (current) =>
          typeof current === 'object' && current
            ? { ...current, paymentReminderMessageTemplate: result.paymentReminderMessageTemplate }
            : result,
        );
      }
      setModalTemplate(resolvedReminderTemplate(result.paymentReminderMessageTemplate));
      toast.success({
        title: 'Mensaje guardado',
        message: 'Los próximos recordatorios abrirán con esta plantilla.',
      });
    },
    onError: (error) => {
      toast.error({ title: 'No se pudo guardar', message: apiMessage(error) });
    },
  });

  const paymentLinkEmail = useMutation({
    mutationFn: async (booking: Booking) => {
      if (flowMock && mockGetBooking(booking.id)) {
        return mockSendPaymentLinkEmail(booking.id);
      }
      if (!data.establishmentId) throw new Error('No hay una sede activa.');
      return sendBookingPaymentLinkEmail(data.establishmentId, booking.id);
    },
    onMutate: (booking) => {
      setPendingEmailIds((current) => new Set(current).add(booking.id));
    },
    onSuccess: async (result, booking) => {
      if (booking.establishmentId) {
        queryClient.setQueryData<Booking[]>(
          venueKeys.bookings(booking.establishmentId),
          (current) =>
            (current ?? []).map((item) =>
              item.id === result.bookingId
                ? { ...item, lastPaymentLinkEmailAt: result.sentAt }
                : item,
            ),
        );
        await queryClient.invalidateQueries({
          queryKey: venueKeys.bookings(booking.establishmentId),
        });
      }
      toast.success({
        title: 'Correo enviado',
        message: `Enlace enviado a ${result.sentToEmail}. Podrás reenviar en 4 horas.`,
      });
    },
    onError: (error) => {
      const details =
        error instanceof ApiError &&
        error.problem.details &&
        typeof error.problem.details === 'object'
          ? (error.problem.details as { nextAllowedAt?: string })
          : undefined;
      if (
        error instanceof ApiError &&
        error.code === 'PAYMENT_LINK_EMAIL_COOLDOWN' &&
        details?.nextAllowedAt
      ) {
        const at = new Date(details.nextAllowedAt);
        toast.error({
          title: 'Espera un poco',
          message: `Ya enviaste el correo. Podrás reenviar a las ${formatReminderCooldownLabel(at, timeZone)}.`,
        });
        return;
      }
      toast.error({ title: 'No se pudo enviar', message: apiMessage(error) });
    },
    onSettled: (_result, _error, booking) => {
      setPendingEmailIds((current) => {
        const next = new Set(current);
        next.delete(booking.id);
        return next;
      });
    },
  });

  const paymentReminder = useMutation({
    mutationFn: async (input: {
      booking: Booking;
      message: string;
      establishmentId: string | null;
    }) => {
      setReminderBookingId(input.booking.id);
      if (flowMock && mockGetBooking(input.booking.id)) {
        return mockSendPaymentReminder(input.booking.id, input.message);
      }
      if (!input.establishmentId) throw new Error('No hay una sede activa.');
      return sendBookingPaymentReminder(input.establishmentId, input.booking.id, {
        message: input.message,
      });
    },
    onSuccess: async (result, input) => {
      setConfirmTarget(null);
      const establishmentId = input.establishmentId;
      if (establishmentId) {
        queryClient.setQueryData<Booking[]>(
          venueKeys.bookings(establishmentId),
          (current) =>
            (current ?? []).map((item) =>
              item.id === result.bookingId
                ? { ...item, lastPaymentReminderAt: result.sentAt }
                : item,
            ),
        );
        await queryClient.invalidateQueries({ queryKey: venueKeys.bookings(establishmentId) });
      }
      if (flowMock && establishmentId) {
        queryClient.setQueryData<Booking[]>(
          venueKeys.bookings(establishmentId),
          (current) => upsertBookings(current ?? [], mockTenantBookings(establishmentId)),
        );
      }
      toast.success({
        title: 'Recordatorio enviado',
        message: `Se notificó al cliente sobre la reserva ${result.publicCode}. Podrás reenviar en 4 horas.`,
      });
    },
    onError: async (error) => {
      const details =
        error instanceof ApiError &&
        error.problem.details &&
        typeof error.problem.details === 'object'
          ? (error.problem.details as { nextAllowedAt?: string })
          : undefined;
      if (
        error instanceof ApiError &&
        error.code === 'PAYMENT_REMINDER_COOLDOWN' &&
        details?.nextAllowedAt
      ) {
        const at = new Date(details.nextAllowedAt);
        const lastSentAt = new Date(at.getTime() - PAYMENT_REMINDER_COOLDOWN_MS).toISOString();
        const bookingId = confirmTarget?.booking.id;
        setConfirmTarget(null);
        if (bookingId && data.establishmentId) {
          queryClient.setQueryData<Booking[]>(
            venueKeys.bookings(data.establishmentId),
            (current) =>
              (current ?? []).map((item) =>
                item.id === bookingId ? { ...item, lastPaymentReminderAt: lastSentAt } : item,
              ),
          );
          await queryClient.invalidateQueries({
            queryKey: venueKeys.bookings(data.establishmentId),
          });
        }
        toast.error({
          title: 'Espera un poco',
          message: `Ya enviaste un recordatorio. Podrás reenviar a las ${formatReminderCooldownLabel(at, timeZone)}.`,
        });
        return;
      }
      toast.error({ title: 'No se pudo enviar', message: apiMessage(error) });
    },
    onSettled: () => setReminderBookingId(null),
  });

  const listReady = data.bookings.isSuccess || flowMock;

  return (
    <section className="dash-page dash-credits-page">
      <header className="dash-page-head">
        <div>
          <h2>Créditos</h2>
          <p>
            Reservas pendientes de pago con tarjeta. Reenvía el enlace por correo o recordatorio push;
            el cobro lo completa el jugador.
          </p>
        </div>
        <VenueSwitch />
      </header>

      {data.bookings.isPending && data.establishmentId && !flowMock && (
        <p className="dash-empty">Cargando reservas por cobrar…</p>
      )}
      {data.bookings.isError && !flowMock && (
        <p className="dash-empty">{apiMessage(data.bookings.error)}</p>
      )}

      {listReady && (
        <>
          {views.length === 0 ? (
            <p className="dash-empty dash-credits-empty">
              No hay reservas por cobrar en esta sede. Aparecerán aquí las reservas con tarjeta en
              pendiente de pago.
            </p>
          ) : (
            <PendingPaymentPanel
              cedula={cedula}
              onCedulaChange={setCedula}
              results={filteredViews}
              rawById={rawById}
              onRequestSendReminder={(booking, view) => {
                setModalTemplate(loadReminderTemplate());
                setConfirmTarget({ booking, view, establishmentId: data.establishmentId });
              }}
              onRequestSendPaymentLinkEmail={(booking) => paymentLinkEmail.mutate(booking)}
              sendingBookingId={reminderBookingId}
              sendingEmailBookingIds={pendingEmailIds}
              timeZone={timeZone}
            />
          )}
        </>
      )}

      {confirmTarget && (
        <PaymentReminderConfirmModal
          reservation={confirmTarget.view}
          establishmentName={establishmentName}
          messageTemplate={modalTemplate}
          onTemplateChange={setModalTemplate}
          pending={paymentReminder.isPending}
          saveDefaultPending={saveTemplate.isPending}
          onClose={() => {
            if (!paymentReminder.isPending && !saveTemplate.isPending) setConfirmTarget(null);
          }}
          onSaveDefault={() => saveTemplate.mutate(resolvedReminderTemplate(modalTemplate))}
          onConfirm={() => {
            if (!confirmTarget || confirmTarget.establishmentId !== data.establishmentId) {
              setConfirmTarget(null);
              toast.error({
                title: 'Cambió la sede',
                message: 'Vuelve a abrir el recordatorio para la sede activa.',
              });
              return;
            }
            paymentReminder.mutate({
              booking: confirmTarget.booking,
              establishmentId: confirmTarget.establishmentId,
              message: resolvedReminderTemplate(modalTemplate),
            });
          }}
        />
      )}
    </section>
  );
}