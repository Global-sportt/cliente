import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { sendBookingPaymentLinkEmail } from '../../api/bookingPaymentLinkEmail';
import { ApiError, shouldRetry } from '../../api/client';
import { assertSessionOwner, sessionOwner, type SessionOwner } from '../../api/sessionScope';
import { useOptionalAuth } from '../../auth/AuthProvider';
import { apiMessage } from '../../api/establishments';
import { establishmentKeys, fetchSpaceAvailability } from '../../api/establishments';
import {
  bookingKeys,
  fetchEstablishmentBookings,
} from '../../api/bookings';
import { createCreditFromBooking, creditKeys } from '../../api/credits';
import {
  createTenantBooking,
  updateBookingStatus,
  venueKeys,
  type Booking,
  type BookingStatus,
  type EstablishmentCustomer,
  type PaymentMethod,
} from '../../api/venue';
import { ReservationPaymentMethods } from '../../components/dashboard/ReservationPaymentMethods';
import { usePermissions } from '../../auth/usePermissions';
import { creditErrorMessage } from '../../credits/creditErrors';
import { bookingCreateErrorMessage } from '../../lib/bookingCreateErrors';
import { isBookingCreditable, newIdempotencyKey } from '../../credits/creditModel';
import { PREVIEW_ESTABLISHMENT_ID } from '../../auth/routePreview';
import { paymentFlowMock } from '../../mocks/paymentFlow';
import { CreatedBookingPaymentLinksDialog } from '../../components/dashboard/CreatedBookingPaymentLinksDialog';
import { ReservationDetail } from '../../components/dashboard/ReservationDetail';
import { useToast } from '../../components/ToastProvider';
import { VenueSwitch } from '../../components/dashboard/VenueSwitch';
import { resolveEstablishmentBooking } from '../../api/resolveBooking';
import {
  bookingsForOperationsPanel,
  dedupeBookingsById,
  findPlayerPendingBooking,
  removeBookingById,
  upsertBookings,
} from '../../dashboard/bookingList';
import { paginate } from '../../dashboard/pagination';
import { toBookingView, type BookingView } from '../../dashboard/bookingView';
import { formatMinor, type SportKind } from '../../dashboard/model';
import { useVenueData } from '../../dashboard/useVenueData';
import {
  registerPlayerNationalId,
  resolvePlayerIdByNationalId,
} from '../../dashboard/playerIdentity';
import { dateInTimeZone, formatClock } from '../../dashboard/venueTime';
import {
  formatDuration,
  selectSlots,
  slotsCovering,
  slotTakenAlternatives,
  toggleSlotChoice,
} from '../../dashboard/slotRange';
import {
  canSendPaymentLinkEmail,
  paymentLinkEmailNextAllowedAt,
} from '../../lib/paymentLinkEmailCooldown';
import { formatReminderCooldownLabel } from '../../lib/paymentReminderCooldown';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PAGE_SIZE = 8;

export function ReservationsPage() {
  const data = useVenueData();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [courtId, setCourtId] = useState('');
  const [date, setDate] = useState('');
  const [playerDraft, setPlayerDraft] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [discountCode, setDiscountCode] = useState('');
  const [chosen, setChosen] = useState<string[]>([]);
  // 409 SLOT_TAKEN: el servidor propone otras franjas y el formulario se
  // conserva tal cual; el dueño solo ajusta el horario.
  const [slotConflict, setSlotConflict] = useState<
    Array<{ startsAt: string; endsAt: string; priceMinor: string }>
  >([]);
  const [createdCardBookings, setCreatedCardBookings] = useState<Booking[]>([]);
  const [createdCardPlayerEmail, setCreatedCardPlayerEmail] = useState<string | null>(null);
  const [createdCardServerEmail, setCreatedCardServerEmail] = useState(true);
  const [selected, setSelected] = useState<BookingView | null>(null);
  const [listPage, setListPage] = useState(1);
  const [listCursorsByPage, setListCursorsByPage] = useState<(string | null)[]>([null]);
  const [mockListRevision, setMockListRevision] = useState(0);
  const tenantId = data.establishmentId ?? PREVIEW_ESTABLISHMENT_ID;
  const flowMock = paymentFlowMock();
  const permissions = usePermissions(data.establishmentId ?? undefined);
  const canOpenCredit = permissions.requirePermission('credit:manage', {
    scope: 'tenant',
  });
  const auth = useOptionalAuth();
  // Espejo en vivo de la sesión dueña del alta: el bucle de reservas corre
  // después de varias respuestas y no puede leer la identidad del render.
  const ownerRef = useRef<SessionOwner>(sessionOwner(auth?.user?.id));
  ownerRef.current = sessionOwner(auth?.user?.id);

  // Abrir la cuenta por cobrar desde la reserva: la API toma el total de la
  // reserva y el portal sólo envía `bookingId` con clave de idempotencia.
  const openCredit = useMutation({
    mutationFn: (bookingId: string) =>
      createCreditFromBooking(tenantId, bookingId, newIdempotencyKey()),
    onSuccess: (credit) => {
      void queryClient.invalidateQueries({
        queryKey: creditKeys.listPrefix(tenantId),
      });
      queryClient.setQueryData(creditKeys.detail(tenantId, credit.id), credit);
      toast.success({
        title: 'Crédito abierto',
        message: `Cuenta por cobrar por ${formatMinor(credit.balanceMinor)}. Ya está en Cartera.`,
      });
    },
    onError: (error) => {
      toast.error({
        title: 'No se pudo abrir el crédito',
        message: creditErrorMessage(error),
      });
    },
  });
  const activeListCursor = listCursorsByPage[listPage - 1] ?? undefined;

  useEffect(() => {
    if (date) return;
    if (data.today) {
      setDate(data.today);
      return;
    }
    if (flowMock) setDate(dateInTimeZone(data.timeZone ?? 'America/Bogota'));
  }, [data.today, data.timeZone, date, flowMock]);

  useEffect(() => {
    if (!flowMock) return;
    registerPlayerNationalId(flowMock.MOCK_PLAYER_ID, flowMock.MOCK_PLAYER_DOCUMENT);
    queryClient.setQueryData<Booking[]>(venueKeys.bookings(tenantId), (current) =>
      upsertBookings(current ?? [], flowMock.mockTenantBookings(tenantId)),
    );
  }, [flowMock, tenantId, queryClient]);

  useEffect(() => {
    if (flowMock && !courtId && data.courts[0]) {
      setCourtId(data.courts[0].id);
    }
  }, [flowMock, courtId, data.courts]);

  const availability = useQuery({
    queryKey: establishmentKeys.availability(data.establishmentId ?? 'none', courtId, date),
    queryFn: () => fetchSpaceAvailability(data.establishmentId!, courtId, date),
    enabled: Boolean(data.establishmentId && courtId && date),
    retry: shouldRetry,
  });

  const freeSlots = (availability.data?.slots ?? []).filter((slot) => slot.available);
  const slotGrid = availability.data?.slots ?? [];
  const selection = selectSlots(slotGrid, chosen);
  const timeZone = availability.data?.timezone ?? data.timeZone ?? 'America/Bogota';

  // Un aviso de la bandeja enlaza a `/panel/reservas?reserva=<id>`. Se resuelve
  // la reserva aunque no esté en la página actual del listado; la API sigue
  // siendo la autoridad y el detalle es el mismo de la pantalla de reservas.
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedBookingId = searchParams.get('reserva');
  const requestedBooking = useQuery({
    queryKey: ['establishment-booking', data.establishmentId, requestedBookingId],
    queryFn: () =>
      resolveEstablishmentBooking(data.establishmentId!, requestedBookingId!),
    enabled: Boolean(data.establishmentId && requestedBookingId),
    retry: shouldRetry,
  });

  useEffect(() => {
    const booking = requestedBooking.data;
    if (!booking) return;
    setSelected((current) => {
      if (current?.id === booking.id) return current;
      return toBookingView(
        booking,
        timeZone,
        data.courts,
        data.customers.data ?? [],
        data.memberships.data ?? [],
        formatMinor(booking.totalMinor),
      );
    });
  }, [
    requestedBooking.data,
    timeZone,
    data.courts,
    data.customers.data,
    data.memberships.data,
  ]);

  const closeDetail = () => {
    setSelected(null);
    if (!requestedBookingId) return;
    const next = new URLSearchParams(searchParams);
    next.delete('reserva');
    setSearchParams(next, { replace: true });
  };

  useEffect(() => {
    if (!availability.isError) return;
    toast.error({ title: 'Disponibilidad', message: apiMessage(availability.error) });
  }, [availability.isError, availability.error, toast]);

  const bookingsPageQuery = useQuery({
    queryKey: bookingKeys.listPage(data.establishmentId ?? 'none', {
      cursor: activeListCursor ?? null,
      limit: PAGE_SIZE,
    }),
    queryFn: () =>
      fetchEstablishmentBookings(data.establishmentId!, {
        cursor: activeListCursor,
        limit: PAGE_SIZE,
      }),
    enabled: Boolean(data.establishmentId) && !flowMock,
    retry: shouldRetry,
    placeholderData: (previous, previousQuery) => {
      const previousEstablishmentId = previousQuery?.queryKey[1];
      const currentEstablishmentId = data.establishmentId ?? 'none';
      if (previousEstablishmentId !== currentEstablishmentId) return undefined;
      return previous;
    },
  });

  useEffect(() => {
    const next = bookingsPageQuery.data?.nextCursor ?? null;
    if (!bookingsPageQuery.data?.hasMore || !next) return;
    setListCursorsByPage((current) => {
      if (current[listPage] === next) return current;
      const copy = [...current];
      copy[listPage] = next;
      return copy;
    });
  }, [bookingsPageQuery.data, listPage]);

  const mockBookingsForList = useMemo(
    () => (flowMock ? bookingsForOperationsPanel(flowMock.mockTenantBookings(tenantId)) : []),
    [flowMock, tenantId, mockListRevision],
  );

  const mockPaged = useMemo(
    () => paginate(mockBookingsForList, listPage, PAGE_SIZE),
    [mockBookingsForList, listPage],
  );

  const pageBookings = useMemo(() => {
    const rows = flowMock
      ? mockPaged.items
      : (bookingsPageQuery.data?.items ?? []);
    return bookingsForOperationsPanel(rows);
  }, [flowMock, mockPaged.items, bookingsPageQuery.data?.items]);

  const listHasMore = flowMock
    ? mockPaged.page < mockPaged.pageCount
    : (bookingsPageQuery.data?.hasMore ?? false);

  const bookingsSnapshot = useMemo(
    () =>
      dedupeBookingsById([
        ...pageBookings,
        ...(flowMock ? flowMock.mockTenantBookings(tenantId) : []),
      ]),
    [pageBookings, flowMock, tenantId],
  );

  /**
   * La reserva enlazada por un aviso (`?reserva=`) puede no estar en la página
   * del listado. Se conserva el objeto completo que resolvió la API —no solo el
   * id— para que el detalle siga teniendo método de pago, notas y cooldown de
   * correo aunque la reserva no viaje en la página actual.
   */
  const selectedRaw = useMemo(() => {
    if (!selected) return undefined;
    const inPage = bookingsSnapshot.find((booking) => booking.id === selected.id);
    if (inPage) return inPage;
    const linked = requestedBooking.data;
    return linked && linked.id === selected.id ? linked : undefined;
  }, [selected, bookingsSnapshot, requestedBooking.data]);
  const selectedEmailNextAt = paymentLinkEmailNextAllowedAt(
    selectedRaw?.lastPaymentLinkEmailAt ?? null,
  );
  const selectedEmailNextAtMs = selectedEmailNextAt?.getTime() ?? null;
  const [emailCooldownNow, setEmailCooldownNow] = useState(() => Date.now());
  const canSendSelectedEmail = canSendPaymentLinkEmail(
    selectedRaw?.lastPaymentLinkEmailAt,
    emailCooldownNow,
  );

  // Despierta al vencer el cooldown del detalle abierto.
  useEffect(() => {
    if (!selectedEmailNextAtMs) return;
    const delay = selectedEmailNextAtMs - Date.now();
    if (delay <= 0) return;
    const timer = window.setTimeout(() => setEmailCooldownNow(Date.now()), delay + 50);
    return () => window.clearTimeout(timer);
  }, [selected?.id, selectedEmailNextAtMs]);

  const views = useMemo(() => {
    if (!pageBookings.length) return [];
    return [...pageBookings]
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
  }, [
    pageBookings,
    data.courts,
    data.customers.data,
    data.memberships.data,
    timeZone,
  ]);

  useEffect(() => {
    setListPage(1);
    setListCursorsByPage([null]);
    setSelected(null);
  }, [data.establishmentId]);

  const pageOnlyCancelled =
    !flowMock &&
    bookingsPageQuery.isSuccess &&
    (bookingsPageQuery.data?.items.length ?? 0) > 0 &&
    views.length === 0;

  const showListPager = views.length > 0 || listHasMore || listPage > 1;

  const rangeStart = views.length ? (listPage - 1) * PAGE_SIZE + 1 : 0;
  const rangeEnd = (listPage - 1) * PAGE_SIZE + views.length;
  const listFetching = !flowMock && bookingsPageQuery.isFetching;

  const customers = data.customers.data ?? [];

  const create = useMutation({
    mutationFn: async (input: {
      ranges: Array<{ startsAt: string; endsAt: string }>;
      discountCode: string;
      /** Sesión que inició el alta: cada reserva se ata a ella. */
      startedBy: SessionOwner;
    }) => {
      const { ranges, discountCode: code, startedBy } = input;
      const playerId =
        resolvePlayer(playerDraft, customerId, customers) ?? flowMock?.MOCK_PLAYER_ID ?? null;
      const spaceId = courtId || data.courts[0]?.id || flowMock?.MOCK_COURT_ID || '';
      if (!data.establishmentId || !playerId) {
        throw new Error('Elige un jugador activo.');
      }
      if (!flowMock) {
        const pendingPage = await fetchEstablishmentBookings(data.establishmentId, {
          playerId,
          status: 'pending_payment',
          limit: 1,
        });
        // La comprobación de pendientes también es un paso tardío: si la
        // sesión cambió al resolverla, no se crea ninguna reserva.
        assertSessionOwner(startedBy, ownerRef.current);
        const openPending = pendingPage.items[0];
        if (openPending) {
          throw new Error(
            `Este jugador ya tiene la reserva ${openPending.publicCode} pendiente de pago. Cancélala o complétala antes de crear otra.`,
          );
        }
      } else {
        const openPending = findPlayerPendingBooking(bookingsSnapshot, playerId);
        if (openPending) {
          throw new Error(
            `Este jugador ya tiene la reserva ${openPending.publicCode} pendiente de pago. Cancélala o complétala antes de crear otra.`,
          );
        }
      }
      const bookings: Booking[] = [];
      const useMock = Boolean(flowMock);
      for (const range of ranges) {
        // Un 401 tardío del alta anterior no puede reenviar la siguiente
        // reserva bajo otra sesión: se aborta antes de escribir.
        assertSessionOwner(startedBy, ownerRef.current);
        if (flowMock) {
          bookings.push(
            flowMock.mockCreateBooking({
              establishmentId: data.establishmentId,
              spaceId,
              playerId,
              paymentMethod,
              startsAt: range.startsAt,
              endsAt: range.endsAt,
            }),
          );
        } else {
          // Una reserva por rango: el servidor suma las franjas cubiertas y
          // guarda exactamente el inicio y el fin elegidos.
          const booking = await createTenantBooking(
            data.establishmentId,
            {
            spaceId,
            playerId,
            paymentMethod,
            startsAt: range.startsAt,
            endsAt: range.endsAt,
            // El código lo valida y consume el servidor dentro de la tx de
            // esta reserva; por eso solo se envía cuando hay una sola.
            ...(code ? { discountCode: code } : {}),
          },
          crypto.randomUUID(),
        );
          // La respuesta llegó con la sesión ya cambiada: la reserva no se
          // da por buena ni se encadena la siguiente.
          assertSessionOwner(startedBy, ownerRef.current);
          bookings.push(booking);
        }
      }
      return { count: bookings.length, bookings, paymentMethod, useMock };
    },
    onSuccess: (result) => {
      if (result.useMock && data.establishmentId) {
        queryClient.setQueryData<Booking[]>(
          venueKeys.bookings(data.establishmentId),
          (current) => upsertBookings(current ?? [], result.bookings),
        );
        setMockListRevision((revision) => revision + 1);
      }
      const bookedPlayer =
        result.bookings[0]?.playerId ??
        resolvePlayer(playerDraft, customerId, customers) ?? flowMock?.MOCK_PLAYER_ID ?? null;
      if (bookedPlayer && playerDraft.trim() && !UUID_PATTERN.test(playerDraft.trim())) {
        registerPlayerNationalId(bookedPlayer, playerDraft.trim());
      }
      const cardPending =
        result.paymentMethod === 'card'
          ? result.bookings.filter((b) => b.status === 'pending_payment')
          : [];
      const emailForPlayer =
        cardPending[0]?.playerId != null
          ? customers.find((c) => c.id === cardPending[0]!.playerId)?.email ?? null
          : null;
      if (cardPending.length > 0) {
        setSelected(null);
        setCreatedCardBookings(cardPending);
        setCreatedCardServerEmail(!result.useMock);
        setCreatedCardPlayerEmail(emailForPlayer);
      }
      toast.success({
        title: 'Reserva creada',
        message:
          result.paymentMethod === 'card'
            ? !result.useMock && emailForPlayer
              ? `Pendiente de pago. Enviamos el enlace a ${emailForPlayer} (WhatsApp próximamente).`
              : cardPending.length === 1
                ? 'Pendiente de pago. Copia el enlace si el jugador no tiene correo en la sede.'
                : `${cardPending.length} reservas creadas. Revisa los enlaces y el correo del jugador.`
            : result.count === 1
              ? 'La reserva fue agendada correctamente.'
              : `${result.count} reservas agendadas correctamente.`,
      });
      setChosen([]);
      // El código queda consumido por el servidor: no se reutiliza en la
      // siguiente reserva del formulario.
      setDiscountCode('');
    },
    onSettled: async () => {
      if (!data.establishmentId) return;
      await queryClient.invalidateQueries({ queryKey: venueKeys.bookings(data.establishmentId) });
      await queryClient.invalidateQueries({
        queryKey: ['bookings', data.establishmentId, 'page'],
      });
      await queryClient.invalidateQueries({ queryKey: venueKeys.customers(data.establishmentId) });
      await queryClient.invalidateQueries({
        queryKey: establishmentKeys.availability(data.establishmentId, courtId, date),
      });
    },
    onError: (error) => {
      const alternatives = slotTakenAlternatives(error);
      if (alternatives) {
        // El cruce lo detecta el servidor: el formulario (cancha, fecha,
        // jugador, pago, código) sigue intacto y solo se ajusta el horario.
        setSlotConflict(alternatives);
        toast.error({
          title: 'La franja se ocupó',
          message:
            alternatives.length > 0
              ? 'Otra reserva tomó esa franja. Tu formulario sigue igual: elige una alternativa o cambia el horario.'
              : 'Otra reserva tomó esa franja. Tu formulario sigue igual: cambia el horario.',
        });
        return;
      }
      toast.error({ title: 'No se pudo crear', message: bookingCreateErrorMessage(error) });
    },
  });

  const paymentLinkEmail = useMutation({
    mutationFn: async (bookingId: string) => {
      if (flowMock?.mockGetBooking(bookingId)) {
        return flowMock.mockSendPaymentLinkEmail(bookingId);
      }
      if (!data.establishmentId) throw new Error('No hay una sede activa.');
      return sendBookingPaymentLinkEmail(data.establishmentId, bookingId);
    },
    onSuccess: async (result) => {
      if (data.establishmentId) {
        queryClient.setQueryData<Booking[]>(
          venueKeys.bookings(data.establishmentId),
          (current) =>
            (current ?? []).map((item) =>
              item.id === result.bookingId
                ? { ...item, lastPaymentLinkEmailAt: result.sentAt }
                : item,
            ),
        );
        await queryClient.invalidateQueries({ queryKey: venueKeys.bookings(data.establishmentId) });
      await queryClient.invalidateQueries({
        queryKey: ['bookings', data.establishmentId, 'page'],
      });
      }
      toast.success({
        title: 'Correo enviado',
        message: `Enlace de pago enviado a ${result.sentToEmail}. Podrás reenviar en 4 horas.`,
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
  });

  const statusChange = useMutation({
    mutationFn: (input: { id: string; status: BookingStatus }) => {
      if (flowMock) {
        return Promise.resolve(flowMock.mockSetBookingStatus(input.id, input.status));
      }
      return updateBookingStatus(data.establishmentId!, input.id, input.status);
    },
    onSuccess: async (booking) => {
      if (!data.establishmentId || !data.timeZone) return;
      if (flowMock) {
        setMockListRevision((revision) => revision + 1);
      }
      if (booking.status === 'cancelled') {
        queryClient.setQueryData<Booking[]>(venueKeys.bookings(data.establishmentId), (current) =>
          removeBookingById(current ?? [], booking.id),
        );
        setSelected((current) => (current?.id === booking.id ? null : current));
        if (!flowMock) {
          await queryClient.invalidateQueries({ queryKey: venueKeys.bookings(data.establishmentId) });
      await queryClient.invalidateQueries({
        queryKey: ['bookings', data.establishmentId, 'page'],
      });
        }
        await queryClient.invalidateQueries({
          queryKey: establishmentKeys.availability(data.establishmentId, courtId, date),
        });
        toast.success({
          title: 'Reserva cancelada',
          message: `${booking.publicCode} se eliminó del listado.`,
        });
        return;
      }
      await queryClient.invalidateQueries({ queryKey: venueKeys.bookings(data.establishmentId) });
      await queryClient.invalidateQueries({
        queryKey: ['bookings', data.establishmentId, 'page'],
      });
      setSelected(
        toBookingView(
          booking,
          data.timeZone,
          data.courts,
          data.customers.data ?? [],
          data.memberships.data ?? [],
          formatMinor(booking.totalMinor),
        ),
      );
      toast.success({
        title: 'Estado actualizado',
        message: `La reserva ${booking.publicCode} cambió de estado.`,
      });
    },
    onError: (error) => {
      toast.error({ title: 'Error', message: apiMessage(error) });
    },
  });

  function submit() {
    const playerId = resolvePlayer(playerDraft, customerId, customers);
    if (!data.establishmentId) {
      toast.error({ title: 'Error', message: 'No hay una sede activa.' });
      return;
    }
    if (!courtId && !flowMock) {
      toast.error({ title: 'Error', message: 'Selecciona una cancha.' });
      return;
    }
    if (!playerId && !flowMock) {
      toast.error({
        title: 'Error',
        message: playerDraft.trim()
          ? 'No encontramos jugador con esa cédula o UUID.'
          : 'Selecciona un cliente o escribe la cédula del jugador.',
      });
      return;
    }
    // Un tramo consecutivo es UNA reserva con sus bordes; con huecos se
    // mantiene una reserva por franja.
    let ranges: Array<{ startsAt: string; endsAt: string }> = [];
    let bookingsToCreate = 0;
    if (selection.kind === 'range') {
      ranges = [
        { startsAt: selection.range.startsAt, endsAt: selection.range.endsAt },
      ];
      bookingsToCreate = 1;
    } else if (selection.kind === 'separate') {
      ranges = selection.slots.map((slot) => ({
        startsAt: slot.startsAt,
        endsAt: slot.endsAt,
      }));
      bookingsToCreate = ranges.length;
    } else if (selection.kind === 'blocked') {
      toast.error({
        title: 'Franja no disponible',
        message: 'La franja elegida ya no está libre. Elige otra para continuar.',
      });
      return;
    } else if (selection.kind === 'mixed-currency') {
      toast.error({
        title: 'Monedas distintas',
        message: 'Las franjas elegidas no comparten moneda. Reserva por separado.',
      });
      return;
    }

    if (ranges.length === 0 && flowMock) {
      const mock = flowMock.mockSlot();
      ranges = [{ startsAt: mock.startsAt, endsAt: mock.endsAt }];
      bookingsToCreate = 1;
    }
    if (ranges.length === 0) {
      toast.error({ title: 'Error', message: 'Selecciona al menos una franja libre.' });
      return;
    }
    const resolvedPlayer = playerId ?? flowMock?.MOCK_PLAYER_ID ?? null;
    if (resolvedPlayer) {
      const openPending = findPlayerPendingBooking(bookingsSnapshot, resolvedPlayer);
      if (openPending) {
        toast.error({
          title: 'Reserva pendiente',
          message: `Este jugador ya tiene la reserva ${openPending.publicCode} pendiente de pago. Cancélala o complétala antes de crear otra.`,
        });
        return;
      }
    }
    const code = discountCode.trim();
    // El código se consume una sola vez: solo viaja cuando el envío crea una
    // reserva (un rango o una franja suelta).
    if (code && bookingsToCreate > 1) {
      toast.error({
        title: 'Un código por reserva',
        message: 'El código se consume una sola vez: selecciona franjas consecutivas.',
      });
      return;
    }
    setSlotConflict([]);
    create.mutate({ ranges, discountCode: code, startedBy: ownerRef.current });
  }

  return (
    <section className="dash-page">
      <header className="dash-page-head">
        <div>
          <h2>Reservas</h2>
          <p>La sede, la cancha y el jugador van en la petición. El precio lo calcula el servidor.</p>
        </div>
        <VenueSwitch />
      </header>
      <div className="dash-split">
        <div className="dash-card">
          <div className="dash-card-head">
            <h2>Agendadas</h2>
          </div>
          {bookingsPageQuery.isPending && data.establishmentId && !flowMock && (
            <p className="dash-empty">Cargando reservas…</p>
          )}
          {bookingsPageQuery.isError && !flowMock && (
            <p className="dash-empty">{apiMessage(bookingsPageQuery.error)}</p>
          )}
          {pageOnlyCancelled && (
            <p className="dash-empty">
              Esta página solo tiene reservas canceladas. Avanza con Siguiente para ver el resto.
            </p>
          )}
          {views.length === 0 &&
            !pageOnlyCancelled &&
            (bookingsPageQuery.isSuccess || flowMock) && (
            <p className="dash-empty">Todavía no hay reservas en esta sede.</p>
          )}
          <ul className="dash-bookings dash-bookings-page">
            {views.map((reservation) => (
              <li key={reservation.id}>
                <button
                  type="button"
                  className="dash-booking"
                  onClick={() => {
                    statusChange.reset();
                    setSelected(reservation);
                  }}
                >
                  <span className={`dash-sport dash-sport-${reservation.sport as SportKind}`} aria-hidden="true" />
                  <span>
                    <strong>{reservation.court}</strong>
                    <small className="dash-booking-when">{reservation.when}</small>
                    <small className="dash-booking-code">{reservation.publicCode}</small>
                  </span>
                  <em className={reservation.status === 'confirmed' ? 'is-ok' : 'is-pending'}>
                    {reservation.statusLabel}
                  </em>
                </button>
              </li>
            ))}
          </ul>
          {showListPager && (
            <div className="dash-pager">
              <span>
                Mostrando {rangeStart}–{rangeEnd}
                {listHasMore ? '+' : ''}
              </span>
              <div className="dash-pager-actions">
                <button
                  type="button"
                  onClick={() => setListPage(listPage - 1)}
                  disabled={listPage <= 1 || listFetching}
                >
                  Anterior
                </button>
                <span>Página {listPage}</span>
                <button
                  type="button"
                  onClick={() => setListPage(listPage + 1)}
                  disabled={!listHasMore || listFetching}
                >
                  Siguiente
                </button>
              </div>
            </div>
          )}
        </div>
        <section className="dash-card dash-create" aria-labelledby="create-title">
          <div className="dash-create-art" aria-hidden="true" />
          <h2 id="create-title">Crear Reserva</h2>
          <p>Elige cancha, fecha y una franja que la API marque como libre.</p>
          <label>
            <CourtGlyph />
            <select
              value={courtId}
              onChange={(event) => {
                setCourtId(event.target.value);
                setChosen([]);
              }}
              disabled={data.courtsStatus !== 'ready' || data.courts.length === 0}
            >
              <option value="">
                {data.courtsStatus === 'loading'
                  ? 'Cargando canchas…'
                  : data.courts.length === 0
                    ? 'No hay canchas registradas'
                    : 'Selecciona una cancha'}
              </option>
              {data.courts.map((court) => (
                <option key={court.id} value={court.id}>
                  {court.name}
                </option>
              ))}
            </select>
          </label>
          <label className="dash-field">
            Fecha local de la sede
            <input type="date" value={date} onChange={(event) => {
              setDate(event.target.value);
              setChosen([]);
            }} />
          </label>
          <label>
            <CourtGlyph />
            <select value={customerId} onChange={(event) => setCustomerId(event.target.value)}>
              <option value="">
                {data.customers.isPending ? 'Cargando clientes…' : 'Cliente con reservas'}
              </option>
              {(data.customers.data ?? []).map((customer) => (
                <option key={customer.id} value={customer.id}>
                  {customer.displayName?.trim() || customer.email}
                </option>
              ))}
            </select>
          </label>
          <label className="dash-field">
            Cédula o id del jugador
            <input
              value={playerDraft}
              onChange={(event) => setPlayerDraft(event.target.value)}
              placeholder="Cédula de quien reserva (o UUID)"
              autoComplete="off"
            />
          </label>
          <ReservationPaymentMethods value={paymentMethod} onChange={setPaymentMethod} />
          <label className="dash-field">
            Código de descuento (opcional)
            <input
              value={discountCode}
              onChange={(event) => setDiscountCode(event.target.value)}
              placeholder="VERANO10"
              autoComplete="off"
              maxLength={32}
            />
            <span className="field-hint">
              Con un rango o una franja; el servidor valida vigencia y aplica
              el porcentaje.
            </span>
          </label>
          <div className="dash-slots">
            {!courtId || !date ? <p className="dash-empty">Selecciona cancha y fecha para ver franjas.</p> : null}
            {availability.isPending && courtId && date && <p className="dash-empty">Cargando disponibilidad…</p>}
            {availability.isSuccess && freeSlots.length === 0 && (
              <p className="dash-empty">No hay franjas libres ese día.</p>
            )}
            {/* Se pinta la grilla completa: una franja ocupada sigue visible y
                la selección no desaparece si otra reserva se la lleva. */}
            {slotGrid.map((slot) => {
              const on = chosen.includes(slot.startsAt);
              // Una franja ocupada se pinta, pero solo se puede desmarcar si ya
              // estaba elegida: nunca se suma una ocupada.
              const selectable = slot.available || on;
              return (
                <button
                  key={slot.startsAt}
                  type="button"
                  className={`${on ? 'is-on' : ''}${slot.available ? '' : ' is-taken'}`.trim() || undefined}
                  aria-pressed={on}
                  aria-disabled={selectable ? undefined : true}
                  disabled={!selectable}
                  onClick={() => {
                    setSlotConflict([]);
                    setChosen((current) => toggleSlotChoice(current, slot));
                  }}
                >
                  <span>
                    {formatClock(slot.startsAt, timeZone)} – {formatClock(slot.endsAt, timeZone)}
                  </span>
                  <small>
                    {slot.available ? 'Libre' : 'Ocupada'} · {formatMinor(slot.priceMinor)}
                  </small>
                </button>
              );
            })}
          </div>
          {selection.kind === 'range' && selection.range.durationMinutes > 0 ? (
            <p className="dash-range" role="status">
              <strong>Una sola reserva</strong> ·{' '}
              {formatClock(selection.range.startsAt, timeZone)} –{' '}
              {formatClock(selection.range.endsAt, timeZone)} ·{' '}
              {formatDuration(selection.range.durationMinutes)} ·{' '}
              {formatMinor(selection.range.priceMinor)}
            </p>
          ) : null}
          {selection.kind === 'separate' ? (
            <p className="dash-range is-split" role="status">
              Franjas no consecutivas: se crearán {selection.slots.length} reservas
              independientes.
            </p>
          ) : null}
          {selection.kind === 'blocked' ? (
            <p className="field-error" role="alert">
              Una franja elegida ya no está libre. Elige otra para continuar.
            </p>
          ) : null}
          {slotConflict.length > 0 ? (
            <div className="dash-range is-conflict" role="alert">
              <p>
                Otra reserva tomó esa franja. Tu formulario sigue igual: elige una
                de estas alternativas o cambia el horario.
              </p>
              <div className="dash-slots">
                {slotConflict.slice(0, 4).map((alternative) => (
                  <button
                    key={`${alternative.startsAt}-${alternative.endsAt}`}
                    type="button"
                    onClick={() => {
                      setSlotConflict([]);
                      setChosen(
                        slotsCovering(
                          slotGrid,
                          alternative.startsAt,
                          alternative.endsAt,
                        ).map((item) => item.startsAt),
                      );
                    }}
                  >
                    <span>
                      {formatClock(alternative.startsAt, timeZone)} –{' '}
                      {formatClock(alternative.endsAt, timeZone)}
                    </span>
                    <small>
                      {alternative.priceMinor
                        ? formatMinor(alternative.priceMinor)
                        : 'Sugerida'}
                    </small>
                  </button>
                ))}
              </div>
            </div>
          ) : null}
          <button className="dash-lime" type="button" disabled={create.isPending} onClick={submit}>
            {create.isPending ? 'Creando…' : 'Crear Reserva'}
          </button>
        </section>
      </div>
      {createdCardBookings.length > 0 ? (
        <CreatedBookingPaymentLinksDialog
          bookings={createdCardBookings}
          playerEmail={createdCardPlayerEmail}
          serverSendsEmail={createdCardServerEmail}
          customers={customers}
          onClose={() => {
            const first = createdCardBookings[0];
            setCreatedCardBookings([]);
            setCreatedCardPlayerEmail(null);
            setCreatedCardServerEmail(true);
            if (first) {
              setSelected(
                toBookingView(
                  first,
                  timeZone,
                  data.courts,
                  data.customers.data ?? [],
                  data.memberships.data ?? [],
                  formatMinor(first.totalMinor),
                ),
              );
            }
          }}
        />
      ) : null}
      <ReservationDetail
        reservation={selected}
        onClose={closeDetail}
        paymentLinkEmail={
          selected &&
          data.establishmentId &&
          selectedRaw?.paymentMethod === 'card' &&
          selected.status === 'pending_payment'
            ? {
                onSend: () => paymentLinkEmail.mutate(selected.id),
                pending: paymentLinkEmail.isPending,
                disabled: !canSendSelectedEmail,
                disabledHint:
                  !canSendSelectedEmail && selectedEmailNextAt
                    ? `Podrás reenviar el correo a las ${formatReminderCooldownLabel(selectedEmailNextAt, timeZone)}`
                    : undefined,
              }
            : undefined
        }
        onStatus={
          data.establishmentId && selected
            ? (status) => statusChange.mutate({ id: selected.id, status })
            : undefined
        }
        paymentMethod={selectedRaw?.paymentMethod}
        booking={selectedRaw}
        customers={customers}
        establishmentId={data.establishmentId}
        statusPending={statusChange.isPending}
        creditAction={
          data.establishmentId && selected && canOpenCredit
            ? isBookingCreditable(selected.status)
              ? {
                  onOpen: () => openCredit.mutate(selected.id),
                  pending: openCredit.isPending,
                }
              : { disabled: true }
            : undefined
        }
      />
    </section>
  );
}

function resolvePlayer(
  draft: string,
  customerId: string,
  customers: EstablishmentCustomer[],
): string | null {
  const typed = draft.trim();
  if (typed) {
    if (UUID_PATTERN.test(typed)) return typed;
    return resolvePlayerIdByNationalId(typed, customers);
  }
  return customerId || null;
}

function CourtGlyph() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <rect x="3" y="4" width="18" height="16" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M12 4v16M3 12h18" fill="none" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}
