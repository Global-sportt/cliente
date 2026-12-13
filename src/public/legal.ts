/**
 * Documentos legales del sitio público.
 *
 * Aviso de alcance: estos textos son **borradores**. No fijan condiciones
 * contractuales, plazos de reembolso, bases legales ni cláusulas de
 * responsabilidad, porque esa redacción debe validarla el equipo legal. Cada
 * documento declara su versión, su fecha y los puntos que quedan pendientes de
 * revisión. Los datos que sí aparecen describen el comportamiento observable
 * del producto en este repositorio.
 */

export type LegalStatus = 'borrador-pendiente-revision-legal';

export interface LegalSection {
  id: string;
  heading: string;
  paragraphs: string[];
  /** Puntos que el equipo legal debe definir antes de publicar. */
  pending?: string[];
}

export interface LegalRevision {
  version: string;
  date: string;
  note: string;
}

export interface LegalDocument {
  slug: string;
  path: string;
  title: string;
  summary: string;
  version: string;
  updatedAt: string;
  status: LegalStatus;
  sections: LegalSection[];
  history: LegalRevision[];
}

const DRAFT_STATUS: LegalStatus = 'borrador-pendiente-revision-legal';

const DRAFT_NOTICE = [
  'Este documento es un borrador de trabajo (versión 0.1) y está pendiente de revisión legal. No constituye todavía la versión definitiva ni genera obligaciones para las partes.',
  'Antes del lanzamiento, el texto definitivo se publicará con su número de versión y fecha, y reemplazará a este borrador en la misma dirección.',
];

const baseHistory = (note: string): LegalRevision[] => [
  { version: '0.1', date: '2026-12-13', note },
];

export const LEGAL_DOCUMENTS: LegalDocument[] = [
  {
    slug: 'terminos',
    path: '/terminos',
    title: 'Términos y condiciones',
    summary:
      'Borrador de las reglas de uso de Global Sport. La redacción definitiva está pendiente de revisión legal.',
    version: '0.1',
    updatedAt: '2026-12-13',
    status: DRAFT_STATUS,
    history: baseHistory('Primer borrador con el alcance del producto y los puntos abiertos.'),
    sections: [
      { id: 'estado', heading: 'Estado del documento', paragraphs: DRAFT_NOTICE },
      {
        id: 'alcance',
        heading: 'Qué ofrece la plataforma',
        paragraphs: [
          'Global Sport permite a un jugador encontrar sedes deportivas, reservar franjas de cancha y pagar su reserva. A un dueño o administrador de sede le permite crear su sede, publicar espacios y horarios, recibir reservas y gestionar el recaudo.',
          'La reserva y el cobro ocurren entre el jugador y la sede. La plataforma provee el registro y los medios de pago; no organiza los eventos deportivos ni administra las instalaciones.',
        ],
      },
      {
        id: 'cuenta',
        heading: 'Cuenta y acceso',
        paragraphs: [
          'Para reservar o administrar una sede se necesita una cuenta con correo verificado. El acceso puede hacerse con contraseña o con una cuenta de Google.',
          'La sesión se mantiene con cookies httpOnly y un token de acceso de corta duración; la plataforma no guarda tokens en el almacenamiento del navegador.',
        ],
      },
      {
        id: 'uso',
        heading: 'Uso aceptable',
        paragraphs: ['Las reglas de conducta, las prohibiciones y las consecuencias de su incumplimiento se publicarán en la versión revisada.'],
        pending: [
          'Conductas prohibidas y uso indebido de la plataforma.',
          'Medidas aplicables: advertencia, suspensión o cierre de cuenta.',
          'Procedimiento de reclamación y contacto para reportes.',
        ],
      },
      {
        id: 'responsabilidad',
        heading: 'Responsabilidad',
        paragraphs: ['El reparto de responsabilidades entre plataforma, sede y jugador está pendiente de redacción legal.'],
        pending: [
          'Alcance de la responsabilidad por cancelaciones, lesiones o daños en la sede.',
          'Límites de responsabilidad y garantías ofrecidas.',
          'Manejo de fuerza mayor y suspensiones del servicio.',
        ],
      },
      {
        id: 'cambios',
        heading: 'Cambios y versiones',
        paragraphs: [
          'Cada documento legal se publica con número de versión y fecha. Cuando cambie el texto se publicará una nueva versión en la misma dirección y quedará registrada en el historial de esta página.',
        ],
      },
    ],
  },
  {
    slug: 'privacidad',
    path: '/privacidad',
    title: 'Política de privacidad',
    summary:
      'Borrador que describe qué datos trata Global Sport y para qué. La política definitiva está pendiente de revisión legal.',
    version: '0.1',
    updatedAt: '2026-12-13',
    status: DRAFT_STATUS,
    history: baseHistory('Primer borrador con el inventario de datos observable en el producto.'),
    sections: [
      { id: 'estado', heading: 'Estado del documento', paragraphs: DRAFT_NOTICE },
      {
        id: 'datos',
        heading: 'Datos que trata la plataforma',
        paragraphs: [
          'De la cuenta: nombre, correo electrónico, estado de verificación, idioma y, si se usa Google para entrar, el nombre y la foto de perfil que ese proveedor comparte.',
          'Del perfil: cédula, fecha de nacimiento, sexo, dirección y ciudad de residencia, cuando la persona los completa.',
          'De la operación: sedes, espacios, horarios, reservas, montos, medio de pago y el estado de cada reserva. Los datos completos de la tarjeta se ingresan en el proveedor de pagos y no se almacenan en la plataforma.',
        ],
      },
      {
        id: 'finalidades',
        heading: 'Para qué se usan',
        paragraphs: [
          'Crear y proteger la cuenta, verificar el correo y mantener la sesión.',
          'Registrar reservas, calcular montos y conciliar pagos y recaudo de la sede.',
          'Enviar avisos operativos de la reserva, como recordatorios de pago y confirmaciones.',
        ],
        pending: [
          'Base legal de cada finalidad y tiempos de conservación.',
          'Uso de datos para analítica, mercadeo o mejora del producto, si llega a existir.',
        ],
      },
      {
        id: 'terceros',
        heading: 'Proveedores',
        paragraphs: [
          'La plataforma se apoya en proveedores externos para iniciar sesión (Google), procesar pagos y entregar correos transaccionales. Cada proveedor trata los datos necesarios para prestar ese servicio.',
        ],
        pending: [
          'Listado definitivo de encargados del tratamiento y su ubicación.',
          'Cláusulas de transmisión y contratos de tratamiento de datos.',
        ],
      },
      {
        id: 'derechos',
        heading: 'Derechos de las personas',
        paragraphs: [
          'El canal para consultar, actualizar, rectificar o solicitar la supresión de datos será el que se publique en la página de contacto y quedará registrado en la versión definitiva.',
        ],
        pending: [
          'Procedimiento y plazos de respuesta a solicitudes.',
          'Responsable del tratamiento y canal formal de atención.',
        ],
      },
    ],
  },
  {
    slug: 'tratamiento-de-datos',
    path: '/tratamiento-de-datos',
    title: 'Tratamiento de datos personales',
    summary:
      'Borrador del aviso de tratamiento y de la autorización que se pide al enviar el formulario de sedes interesadas.',
    version: '0.1',
    updatedAt: '2026-12-13',
    status: DRAFT_STATUS,
    history: baseHistory('Primer borrador del aviso y del texto de autorización del formulario.'),
    sections: [
      { id: 'estado', heading: 'Estado del documento', paragraphs: DRAFT_NOTICE },
      {
        id: 'autorizacion',
        heading: 'Autorización del titular',
        paragraphs: [
          'Al enviar el formulario de la página «Únete», la persona autoriza de forma previa, expresa e informada el tratamiento de los datos que allí consigna: nombre del negocio, ciudad, deportes ofrecidos y datos de contacto del responsable.',
          'La autorización se otorga para contactar a la persona y evaluar la apertura de su sede en la plataforma. El envío no se completa sin marcar esa casilla.',
        ],
      },
      {
        id: 'finalidad',
        heading: 'Finalidad y alcance',
        paragraphs: [
          'Los datos del formulario se usan para responder la solicitud, validar la información del negocio y coordinar el alta de la sede. La plataforma no los usa para finalidades distintas sin una nueva autorización.',
        ],
        pending: [
          'Tiempo de conservación de las solicitudes que no terminan en alta.',
          'Responsable y encargados del tratamiento con datos de contacto formales.',
        ],
      },
      {
        id: 'marco',
        heading: 'Marco normativo previsto',
        paragraphs: [
          'La versión definitiva debe redactarse conforme a la normativa colombiana de protección de datos personales (Ley 1581 de 2012 y normas que la reglamentan). Esa redacción, el aviso de privacidad y el procedimiento de consultas y reclamos están pendientes de revisión legal.',
        ],
        pending: [
          'Redacción conforme a la Ley 1581 de 2012 y su reglamentación.',
          'Procedimiento de consultas y reclamos.',
          'Registro de la base de datos ante la autoridad competente, si aplica.',
        ],
      },
      {
        id: 'canales',
        heading: 'Canales para ejercer los derechos',
        paragraphs: [
          'El titular puede pedir el acceso, la actualización, la rectificación o la supresión de sus datos por los canales publicados en la página de contacto. La dirección definitiva se fijará con la revisión legal.',
        ],
      },
    ],
  },
  {
    slug: 'pagos',
    path: '/pagos',
    title: 'Pagos',
    summary:
      'Borrador que explica cómo se cobra una reserva y qué queda por definir en materia de pagos.',
    version: '0.1',
    updatedAt: '2026-12-13',
    status: DRAFT_STATUS,
    history: baseHistory('Primer borrador del flujo de pagos observable en el producto.'),
    sections: [
      { id: 'estado', heading: 'Estado del documento', paragraphs: DRAFT_NOTICE },
      {
        id: 'medios',
        heading: 'Medios de pago disponibles',
        paragraphs: [
          'La reserva registra uno de tres medios: tarjeta, transferencia o efectivo. Cuando la sede lo permite, el jugador puede pagar en efectivo en la sede.',
          'Para el pago con tarjeta, la plataforma entrega un enlace público de pago o abre el checkout alojado del proveedor. Los datos de la tarjeta se digitan en ese proveedor; la plataforma no los recibe ni los almacena.',
        ],
      },
      {
        id: 'montos',
        heading: 'Montos y moneda',
        paragraphs: [
          'Los montos se registran en la moneda de la sede, con pesos colombianos (COP) como valor habitual, y se muestran con el formato local.',
        ],
        pending: [
          'Comisiones de la plataforma y del proveedor de pagos.',
          'Emisión de comprobantes o facturación.',
          'Manejo de contracargos y reversos.',
        ],
      },
      {
        id: 'conciliacion',
        heading: 'Conciliación del recaudo',
        paragraphs: [
          'La sede consulta su recaudo por medio de pago y por periodo, y puede marcar una reserva como pagada cuando el cobro ocurre fuera de la plataforma.',
        ],
      },
    ],
  },
  {
    slug: 'cancelaciones',
    path: '/cancelaciones',
    title: 'Cancelaciones y reembolsos',
    summary:
      'Borrador que describe el estado de una reserva cancelada y deja explícita la política de reembolso pendiente.',
    version: '0.1',
    updatedAt: '2026-12-13',
    status: DRAFT_STATUS,
    history: baseHistory('Primer borrador del comportamiento del sistema frente a una cancelación.'),
    sections: [
      { id: 'estado', heading: 'Estado del documento', paragraphs: DRAFT_NOTICE },
      {
        id: 'cancelar',
        heading: 'Cómo se cancela una reserva',
        paragraphs: [
          'Una reserva puede pasar al estado «cancelada» desde el panel de la sede. El cambio queda registrado con su fecha y hora, y la franja deja de contarse como ocupada.',
        ],
      },
      {
        id: 'reembolsos',
        heading: 'Reembolsos',
        paragraphs: [
          'Este borrador no establece plazos, porcentajes ni condiciones de reembolso. Esa política depende de cada sede y debe quedar aprobada por el equipo legal antes de publicarse.',
        ],
        pending: [
          'Plazos de cancelación con y sin cargo.',
          'Condiciones y tiempos de reembolso por medio de pago.',
          'Qué ocurre con las reservas pagadas en efectivo en la sede.',
        ],
      },
      {
        id: 'soporte',
        heading: 'Cómo resolver un caso',
        paragraphs: [
          'Mientras la política definitiva no esté publicada, los casos se atienden por los canales de la página de contacto.',
        ],
      },
    ],
  },
];

export function legalDocument(slug: string): LegalDocument | undefined {
  return LEGAL_DOCUMENTS.find((document) => document.slug === slug);
}

/** Enlaces legales del pie de página, en el orden en que se muestran. */
export const LEGAL_FOOTER_LINKS = LEGAL_DOCUMENTS.map((document) => ({
  to: document.path,
  label: document.title,
  version: document.version,
}));

export function legalStatusLabel(status: LegalStatus): string {
  return status === 'borrador-pendiente-revision-legal'
    ? 'Borrador · pendiente de revisión legal'
    : status;
}
