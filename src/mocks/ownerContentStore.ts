import {
  MOCK_CLIENTS,
  normalizeCode,
  redeemPromoCode,
  shiftDay,
  todayKey,
  type ContentStatus,
  type NewsCategory,
  type NewsItem,
  type NewsScope,
  type PromoCode,
  type PromoCodeDraft,
  type Promotion,
  type PromotionCategory,
  type RedeemResult,
} from './ownerContent';

/**
 * Persistencia local del contenido del dueño.
 *
 * MOCK: no hay endpoints de noticias, promociones ni códigos en la API. Este
 * store existe para validar la UX y las reglas; cuando exista el contrato,
 * cada función se reemplaza por su llamada HTTP y las páginas no cambian.
 */

const STORAGE_KEY = 'globalsport.owner-content.v1';

interface OwnerContentState {
  news: NewsItem[];
  promotions: Promotion[];
  codes: PromoCode[];
  seeded: string[];
}

let state: OwnerContentState = emptyState();
let loaded = false;
let version = 0;
const listeners = new Set<() => void>();

function emptyState(): OwnerContentState {
  return { news: [], promotions: [], codes: [], seeded: [] };
}

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    // El navegador puede bloquear el acceso al almacenamiento (modo privado).
    return null;
  }
}

function readStorage(): OwnerContentState | null {
  const store = storage();
  if (!store) return null;
  try {
    const raw = store.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<OwnerContentState>;
    return {
      news: Array.isArray(parsed.news) ? parsed.news : [],
      promotions: Array.isArray(parsed.promotions) ? parsed.promotions : [],
      codes: Array.isArray(parsed.codes) ? parsed.codes : [],
      seeded: Array.isArray(parsed.seeded) ? parsed.seeded : [],
    };
  } catch {
    return null;
  }
}

function load(): void {
  if (loaded) return;
  loaded = true;
  state = readStorage() ?? emptyState();
}

function commit(next: OwnerContentState): void {
  state = next;
  version += 1;
  const store = storage();
  if (store) {
    try {
      store.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Cuota llena o modo privado: la demo sigue en memoria.
    }
  }
  listeners.forEach((listener) => listener());
}

export function subscribeOwnerContent(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function ownerContentVersion(): number {
  load();
  return version;
}

/** Solo para pruebas: vuelve al estado vacío y limpia el almacenamiento. */
export function resetOwnerContent(): void {
  state = emptyState();
  loaded = true;
  version += 1;
  const store = storage();
  if (store) {
    try {
      store.removeItem(STORAGE_KEY);
    } catch {
      // Almacenamiento bloqueado: la demo vive solo en memoria.
    }
  }
  listeners.forEach((listener) => listener());
}

function nowIso(): string {
  return new Date().toISOString();
}

let idSequence = 0;

function newId(prefix: string): string {
  const uuid =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${(idSequence += 1).toString(36)}`;
  return `${prefix}:${uuid}`;
}

export function isOwnerContentSeeded(establishmentId: string): boolean {
  load();
  return state.seeded.includes(establishmentId);
}

/**
 * Siembra datos de demostración una sola vez por sede. Si el dueño borra todo,
 * no se vuelven a generar.
 */
export function ensureOwnerContent(establishmentId: string): void {
  load();
  if (state.seeded.includes(establishmentId)) return;

  const today = todayKey();
  const base = new Date();
  const at = (minutesAgo: number) =>
    new Date(base.getTime() - minutesAgo * 60_000).toISOString();

  const news: NewsItem[] = [
    {
      id: `${establishmentId}:news:1`,
      establishmentId,
      scope: 'venue',
      demo: true,
      title: '¡Nuevas canchas disponibles!',
      category: 'Promociones',
      body:
        'Disfruta de nuestras nuevas canchas con césped de última generación.\n\n¡Reserva ahora y juega como nunca! ⚽',
      imageUrl: null,
      endsAt: shiftDay(today, 26),
      status: 'active',
      createdAt: at(1),
      updatedAt: at(1),
    },
    {
      id: `${establishmentId}:news:2`,
      establishmentId,
      scope: 'venue',
      demo: true,
      title: 'Descuento Fin de Semana',
      category: 'Promociones',
      body:
        'Este fin de semana todas las reservas de la tarde tienen descuento especial.\n\nAprovecha antes de que se agoten los cupos.',
      imageUrl: null,
      endsAt: shiftDay(today, 4),
      status: 'active',
      createdAt: at(120),
      updatedAt: at(120),
    },
    {
      id: `${establishmentId}:news:3`,
      establishmentId,
      scope: 'venue',
      demo: true,
      title: 'Torneo Deportivo 2026',
      category: 'Eventos',
      body:
        'Inscripciones abiertas para el torneo de fútbol 5. Cupos limitados por categoría.',
      imageUrl: null,
      endsAt: shiftDay(today, 10),
      status: 'active',
      createdAt: at(180),
      updatedAt: at(180),
    },
    {
      id: `${establishmentId}:news:4`,
      establishmentId,
      scope: 'venue',
      demo: true,
      title: 'Horario Especial Festivo',
      category: 'Avisos',
      body:
        'El lunes festivo abrimos de 8:00 a. m. a 6:00 p. m. Las reservas de la noche quedan cerradas.',
      imageUrl: null,
      endsAt: shiftDay(today, 8),
      status: 'inactive',
      createdAt: at(1440),
      updatedAt: at(1440),
    },
    {
      id: `${establishmentId}:news:5`,
      establishmentId,
      scope: 'venue',
      demo: true,
      title: 'Mantenimiento programado',
      category: 'Avisos',
      body:
        'La cancha 3 estará en mantenimiento el próximo martes. Las reservas existentes se reubicarán sin costo.',
      imageUrl: null,
      endsAt: shiftDay(today, 7),
      status: 'active',
      createdAt: at(2880),
      updatedAt: at(2880),
    },
  ];

  const promotions: Promotion[] = [
    {
      id: `${establishmentId}:promo:1`,
      establishmentId,
      title: '20% de descuento en canchas',
      category: 'Descuentos',
      description:
        'Aprovecha nuestro 20% de descuento en todas las canchas este fin de semana. ⚽',
      imageUrl: null,
      startsAt: shiftDay(today, -1),
      endsAt: shiftDay(today, 2),
      status: 'active',
      createdAt: at(2),
      updatedAt: at(2),
    },
    {
      id: `${establishmentId}:promo:2`,
      establishmentId,
      title: 'Combo Deportivo',
      category: 'Promociones',
      description:
        'Reserva dos horas seguidas y llévate la hidratación del equipo sin costo.',
      imageUrl: null,
      startsAt: shiftDay(today, -3),
      endsAt: shiftDay(today, 20),
      status: 'active',
      createdAt: at(200),
      updatedAt: at(200),
    },
    {
      id: `${establishmentId}:promo:3`,
      establishmentId,
      title: 'Especial en tenis Nike',
      category: 'Productos',
      description:
        'Productos seleccionados de tenis con precio especial para jugadores de la sede.',
      imageUrl: null,
      startsAt: shiftDay(today, -5),
      endsAt: shiftDay(today, 15),
      status: 'inactive',
      createdAt: at(600),
      updatedAt: at(600),
    },
    {
      id: `${establishmentId}:promo:4`,
      establishmentId,
      title: 'Noche de pádel',
      category: 'Promociones',
      description:
        'Los miércoles después de las 7:00 p. m. la hora de pádel tiene tarifa preferencial.',
      imageUrl: null,
      startsAt: today,
      endsAt: shiftDay(today, 9),
      status: 'active',
      createdAt: at(900),
      updatedAt: at(900),
    },
    {
      id: `${establishmentId}:promo:5`,
      establishmentId,
      title: 'Black Friday deportivo',
      category: 'Descuentos',
      description:
        'Descuento por lanzamiento en la compra de horas para todo el mes.',
      imageUrl: null,
      startsAt: shiftDay(today, -30),
      endsAt: shiftDay(today, -10),
      status: 'inactive',
      createdAt: at(4000),
      updatedAt: at(4000),
    },
  ];

  const codes: PromoCode[] = [
    {
      id: `${establishmentId}:code:1`,
      establishmentId,
      code: 'DIELUZ20',
      discountType: 'percent',
      discountValue: 20,
      expiresAt: shiftDay(today, 15),
      maxRedemptions: 100,
      onePerUser: true,
      promotionId: `${establishmentId}:promo:1`,
      clientId: null,
      clientName: null,
      clientEmail: null,
      status: 'active',
      redeemedBy: Array.from({ length: 12 }, (_, index) => `seed-user-${index}`),
      deliveredAt: null,
      createdAt: at(30),
    },
    {
      id: `${establishmentId}:code:2`,
      establishmentId,
      code: 'BIENVENIDA10',
      discountType: 'percent',
      discountValue: 10,
      expiresAt: shiftDay(today, 30),
      maxRedemptions: 50,
      onePerUser: true,
      promotionId: null,
      clientId: null,
      clientName: null,
      clientEmail: null,
      status: 'active',
      redeemedBy: [],
      deliveredAt: null,
      createdAt: at(300),
    },
    {
      id: `${establishmentId}:code:3`,
      establishmentId,
      code: 'CLIENTE-VIP',
      discountType: 'fixed',
      discountValue: 2000000,
      expiresAt: shiftDay(today, 7),
      maxRedemptions: 1,
      onePerUser: true,
      promotionId: null,
      clientId: MOCK_CLIENTS[0].id,
      clientName: MOCK_CLIENTS[0].name,
      clientEmail: MOCK_CLIENTS[0].email,
      status: 'active',
      redeemedBy: [],
      deliveredAt: at(300),
      createdAt: at(600),
    },
    {
      id: `${establishmentId}:code:4`,
      establishmentId,
      code: 'PROMO2025',
      discountType: 'percent',
      discountValue: 15,
      expiresAt: shiftDay(today, -2),
      maxRedemptions: 100,
      onePerUser: true,
      promotionId: null,
      clientId: null,
      clientName: null,
      clientEmail: null,
      status: 'active',
      redeemedBy: Array.from({ length: 34 }, (_, index) => `old-user-${index}`),
      deliveredAt: null,
      createdAt: at(5000),
    },
    {
      id: `${establishmentId}:code:5`,
      establishmentId,
      code: 'AGOTADO5',
      discountType: 'percent',
      discountValue: 5,
      expiresAt: shiftDay(today, 10),
      maxRedemptions: 5,
      onePerUser: true,
      promotionId: null,
      clientId: null,
      clientName: null,
      clientEmail: null,
      status: 'active',
      redeemedBy: ['a', 'b', 'c', 'd', 'e'],
      deliveredAt: null,
      createdAt: at(2000),
    },
  ];

  commit({
    ...state,
    news: [...state.news, ...news],
    promotions: [...state.promotions, ...promotions],
    codes: [...state.codes, ...codes],
    seeded: [...state.seeded, establishmentId],
  });
}

function byNewest<T extends { createdAt: string }>(left: T, right: T): number {
  return right.createdAt.localeCompare(left.createdAt);
}

export function listNews(establishmentId: string): NewsItem[] {
  load();
  return state.news
    .filter(
      (item) =>
        item.scope === 'venue' && item.establishmentId === establishmentId,
    )
    .sort(byNewest);
}

export interface PublicNewsQuery {
  /**
   * Sede del visitante. Si viene, incluye sus noticias de sede y las
   * generales; sin sede se listan todas las sedes publicadas.
   */
  establishmentId?: string | null;
  today?: string;
  limit?: number;
}

/**
 * Noticias visibles en el portal: nunca las de demostración, nunca las
 * inactivas ni vencidas. Las generales (`establishmentId: null`) aplican a
 * cualquier sede.
 */
export function listPublicNews(query: PublicNewsQuery = {}): NewsItem[] {
  load();
  const today = query.today ?? todayKey();
  const items = state.news
    .filter((item) => !item.demo)
    .filter((item) => item.status === 'active' && item.endsAt >= today)
    .filter(
      (item) =>
        item.scope === 'general' ||
        !query.establishmentId ||
        item.establishmentId === query.establishmentId,
    )
    .sort(byNewest);

  return query.limit ? items.slice(0, query.limit) : items;
}

export function findPublicNews(
  newsId: string,
  today = todayKey(),
): NewsItem | null {
  load();
  return (
    state.news.find(
      (item) =>
        item.id === newsId &&
        !item.demo &&
        item.status === 'active' &&
        item.endsAt >= today,
    ) ?? null
  );
}

export function listPromotions(establishmentId: string): Promotion[] {
  load();
  return state.promotions
    .filter((item) => item.establishmentId === establishmentId)
    .sort(byNewest);
}

export function listPromoCodes(establishmentId: string): PromoCode[] {
  load();
  return state.codes
    .filter((item) => item.establishmentId === establishmentId)
    .sort(byNewest);
}

export interface NewsInput {
  /** `null` para noticias generales. */
  establishmentId: string | null;
  scope: NewsScope;
  title: string;
  category: NewsCategory;
  body: string;
  imageUrl: string | null;
  endsAt: string;
}

export function createNews(input: NewsInput): NewsItem {
  load();
  const now = nowIso();
  const item: NewsItem = {
    ...input,
    id: newId('news'),
    status: 'active',
    demo: false,
    createdAt: now,
    updatedAt: now,
  };
  commit({ ...state, news: [item, ...state.news] });
  return item;
}

export function updateNews(
  id: string,
  patch: Partial<NewsInput> & { status?: ContentStatus },
): void {
  load();
  commit({
    ...state,
    news: state.news.map((item) =>
      item.id === id ? { ...item, ...patch, updatedAt: nowIso() } : item,
    ),
  });
}

export function setNewsStatus(id: string, status: ContentStatus): void {
  updateNews(id, { status });
}

export interface PromotionInput {
  establishmentId: string;
  title: string;
  category: PromotionCategory;
  description: string;
  imageUrl: string | null;
  startsAt: string;
  endsAt: string;
}

export function createPromotion(input: PromotionInput): Promotion {
  load();
  const now = nowIso();
  const item: Promotion = {
    ...input,
    id: newId('promo'),
    status: 'active',
    createdAt: now,
    updatedAt: now,
  };
  commit({ ...state, promotions: [item, ...state.promotions] });
  return item;
}

export function updatePromotion(
  id: string,
  patch: Omit<Partial<PromotionInput>, 'establishmentId'> & {
    status?: ContentStatus;
  },
): void {
  load();
  commit({
    ...state,
    promotions: state.promotions.map((item) =>
      item.id === id ? { ...item, ...patch, updatedAt: nowIso() } : item,
    ),
  });
}

export function setPromotionStatus(id: string, status: ContentStatus): void {
  updatePromotion(id, { status });
}

export interface PromoCodeInput extends Omit<PromoCodeDraft, 'discountValue' | 'maxRedemptions'> {
  establishmentId: string;
  discountValue: number;
  maxRedemptions: number;
  association: 'promotion' | 'client' | 'none';
  /** Cliente de API u otro origen ajeno a MOCK_CLIENTS. */
  clientName?: string;
  clientEmail?: string;
}

export function createPromoCode(input: PromoCodeInput): PromoCode {
  load();
  const clientId =
    input.association === 'client' ? input.clientId?.trim() || null : null;
  const mockClient =
    clientId !== null
      ? MOCK_CLIENTS.find((item) => item.id === clientId) ?? null
      : null;
  const clientName =
    mockClient?.name ?? input.clientName?.trim() ?? null;
  const clientEmail =
    mockClient?.email ?? input.clientEmail?.trim() ?? null;

  const item: PromoCode = {
    id: `code:${crypto.randomUUID()}`,
    establishmentId: input.establishmentId,
    code: normalizeCode(input.code),
    discountType: input.discountType,
    discountValue: input.discountValue,
    expiresAt: input.expiresAt,
    maxRedemptions: input.maxRedemptions,
    onePerUser: input.onePerUser,
    promotionId:
      input.association === 'promotion' ? input.promotionId || null : null,
    clientId,
    clientName,
    clientEmail,
    status: 'active',
    redeemedBy: [],
    // Demo: se marca como entregado, pero no se envía correo ni push real.
    deliveredAt: clientId ? nowIso() : null,
    createdAt: nowIso(),
  };

  commit({ ...state, codes: [item, ...state.codes] });
  return item;
}

export function setPromoCodeStatus(id: string, status: ContentStatus): void {
  load();
  commit({
    ...state,
    codes: state.codes.map((item) =>
      item.id === id ? { ...item, status } : item,
    ),
  });
}

/** Reclamo de demostración: aplica las reglas que la API deberá imponer. */
export function redeemCode(
  establishmentId: string,
  codeValue: string,
  userId: string,
  today = todayKey(),
): RedeemResult {
  load();
  const normalized = normalizeCode(codeValue);
  const code = state.codes.find(
    (item) => item.establishmentId === establishmentId && item.code === normalized,
  );

  if (!code) {
    return { ok: false, error: 'NOT_FOUND' };
  }

  const result = redeemPromoCode(code, userId, today);
  if (!result.ok) return result;

  commit({
    ...state,
    codes: state.codes.map((item) =>
      item.id === code.id
        ? { ...item, redeemedBy: [...item.redeemedBy, userId] }
        : item,
    ),
  });
  return result;
}