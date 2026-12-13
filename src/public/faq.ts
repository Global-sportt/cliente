/**
 * Preguntas frecuentes del sitio público.
 *
 * Cada respuesta describe un comportamiento que existe en este repositorio
 * (recordatorios con enfriamiento de 4 h, enlace público de pago, estados de la
 * reserva, checkout de DaviPay). Lo que depende de una decisión de negocio se
 * remite al documento legal correspondiente en vez de afirmarlo aquí.
 */

export type FaqTopic =
  | 'llave'
  | 'tarjeta'
  | 'recordatorios'
  | 'cancelacion'
  | 'enlace-de-pago';

export interface FaqTopicInfo {
  id: FaqTopic;
  label: string;
  hint: string;
}

export interface FaqItem {
  id: string;
  topic: FaqTopic;
  question: string;
  answer: string[];
}

export const FAQ_TOPICS: FaqTopicInfo[] = [
  {
    id: 'llave',
    label: 'Llave de transferencias',
    hint: 'El dato bancario de la sede para recibir transferencias.',
  },
  {
    id: 'tarjeta',
    label: 'Pago con tarjeta',
    hint: 'Checkout del proveedor de pagos y datos de la tarjeta.',
  },
  {
    id: 'recordatorios',
    label: 'Recordatorios de pago',
    hint: 'Avisos al jugador cuando la reserva sigue pendiente.',
  },
  {
    id: 'cancelacion',
    label: 'Cancelación',
    hint: 'Qué pasa con una reserva cancelada.',
  },
  {
    id: 'enlace-de-pago',
    label: 'Enlace de pago',
    hint: 'El enlace público que recibe el jugador.',
  },
];

export const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'llave-que-es',
    topic: 'llave',
    question: '¿Qué es la llave de transferencias?',
    answer: [
      'Es el dato bancario o la referencia de la cuenta donde la sede recibe sus transferencias. Al registrar la sede se pide una llave de 4 a 120 caracteres.',
      'El alta de la sede no se envía sin ese dato, así que conviene tenerlo a mano antes de empezar el formulario.',
    ],
  },
  {
    id: 'llave-cambiar',
    topic: 'llave',
    question: '¿La llave la define la sede o la plataforma?',
    answer: [
      'La define la sede: es su cuenta de recaudo. La plataforma solo la guarda junto al resto de los datos de la sede para identificarla.',
    ],
  },
  {
    id: 'tarjeta-datos',
    topic: 'tarjeta',
    question: '¿La plataforma guarda los datos de mi tarjeta?',
    answer: [
      'No. El pago con tarjeta se completa en el checkout alojado del proveedor de pagos, que se abre desde la plataforma. El número de la tarjeta y el código de seguridad se digitan allí y no pasan por los servidores de Global Sport.',
    ],
  },
  {
    id: 'tarjeta-declive',
    topic: 'tarjeta',
    question: '¿Qué pasa si el pago con tarjeta no se aprueba?',
    answer: [
      'La reserva sigue en estado pendiente de pago y se puede reintentar el pago desde el mismo enlace. El cupo no se confirma hasta que el pago queda aprobado.',
    ],
  },
  {
    id: 'recordatorios-cuando',
    topic: 'recordatorios',
    question: '¿Cuándo se envía un recordatorio de pago?',
    answer: [
      'La sede puede enviar un recordatorio por WhatsApp a la reserva que sigue pendiente de pago. El mensaje usa una plantilla con el código de reserva, la cancha, la sede, la fecha y el monto.',
      'Para no saturar al jugador, cada reserva admite un recordatorio cada 4 horas: el siguiente envío se habilita cuando pasa ese tiempo.',
    ],
  },
  {
    id: 'recordatorios-contenido',
    topic: 'recordatorios',
    question: '¿Puedo cambiar el texto del recordatorio?',
    answer: [
      'Sí. La sede puede editar la plantilla y usar las variables de código, cancha, sede, fecha y monto. El mensaje no puede superar los 500 caracteres.',
    ],
  },
  {
    id: 'cancelacion-estado',
    topic: 'cancelacion',
    question: '¿Qué ocurre cuando se cancela una reserva?',
    answer: [
      'La reserva pasa al estado «cancelada» y deja de contar como franja ocupada. El cambio queda registrado y la reserva se puede consultar después con ese estado.',
    ],
  },
  {
    id: 'cancelacion-reembolso',
    topic: 'cancelacion',
    question: '¿Se devuelve el dinero de una reserva cancelada?',
    answer: [
      'La política de reembolso todavía no está publicada: depende de cada sede y está pendiente de revisión legal. El detalle quedará en el documento de cancelaciones y reembolsos.',
    ],
  },
  {
    id: 'enlace-que-es',
    topic: 'enlace-de-pago',
    question: '¿Qué es el enlace de pago?',
    answer: [
      'Es una dirección pública de la reserva que permite pagar con tarjeta sin iniciar sesión. Funciona para enviarla por WhatsApp o por correo al jugador.',
      'Desde el panel de la sede se puede compartir por WhatsApp o enviarla al correo del jugador, respetando el tiempo mínimo entre envíos.',
    ],
  },
  {
    id: 'enlace-seguridad',
    topic: 'enlace-de-pago',
    question: '¿El enlace de pago caduca?',
    answer: [
      'El enlace muestra el estado real de la reserva: si ya está pagada, informa el pago exitoso en vez de pedir la tarjeta otra vez.',
    ],
  },
];

/** Minúsculas y sin tildes, para que «cancelacion» encuentre «cancelación». */
export function normalizeFaqText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export interface FaqFilter {
  query?: string;
  topic?: FaqTopic | null;
}

export function filterFaqItems(
  items: FaqItem[],
  { query = '', topic = null }: FaqFilter = {},
): FaqItem[] {
  const needle = normalizeFaqText(query.trim());
  const topicLabels = new Map(FAQ_TOPICS.map((info) => [info.id, info.label]));

  return items.filter((item) => {
    if (topic && item.topic !== topic) return false;
    if (!needle) return true;

    const haystack = normalizeFaqText(
      [item.question, ...item.answer, topicLabels.get(item.topic) ?? ''].join(' '),
    );
    return haystack.includes(needle);
  });
}

export function faqTopic(id: string): FaqTopicInfo | undefined {
  return FAQ_TOPICS.find((topic) => topic.id === id);
}
