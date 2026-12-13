import { z } from 'zod';
import {
  ESTABLISHMENT_SPORT_LABELS,
  ESTABLISHMENT_SPORT_VALUES,
} from '../lib/establishmentSport';
import { emailSchema } from '../lib/schemas';

/**
 * Formulario de sedes interesadas (`/unete`).
 *
 * Validación y envío viven aquí para poder probarlos sin montar la página. El
 * destino es configurable (`VITE_JOIN_LEADS_ENDPOINT`); si no está configurado
 * no se simula un envío exitoso: se devuelve `not-configured` y la página ofrece
 * los canales de contacto.
 */

export const joinLeadSchema = z.object({
  businessName: z
    .string()
    .trim()
    .min(2, 'Escribe el nombre del negocio.')
    .max(120, 'El nombre no puede superar 120 caracteres.'),
  city: z
    .string()
    .trim()
    .min(2, 'Escribe la ciudad de la sede.')
    .max(80, 'La ciudad no puede superar 80 caracteres.'),
  sports: z
    .array(z.enum(ESTABLISHMENT_SPORT_VALUES))
    .min(1, 'Elige al menos un deporte.'),
  contactName: z
    .string()
    .trim()
    .min(2, 'Escribe el nombre de la persona de contacto.')
    .max(120, 'El nombre no puede superar 120 caracteres.'),
  contactEmail: emailSchema,
  contactPhone: z
    .string()
    .trim()
    .min(7, 'Escribe un teléfono de contacto.')
    .max(40, 'El teléfono es demasiado largo.'),
  consent: z
    .boolean()
    .refine((value) => value === true, {
      message: 'Necesitamos tu autorización para tratar los datos.',
    }),
});

export type JoinLeadValues = z.infer<typeof joinLeadSchema>;

/** Versión del aviso de tratamiento que respalda la autorización. */
export const JOIN_CONSENT_VERSION = '0.1';

export interface JoinLeadPayload {
  businessName: string;
  city: string;
  sports: string[];
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  consent: true;
  consentVersion: string;
  source: string;
}

export function toJoinLeadPayload(values: JoinLeadValues): JoinLeadPayload {
  return {
    businessName: values.businessName.trim(),
    city: values.city.trim(),
    sports: [...values.sports],
    contactName: values.contactName.trim(),
    contactEmail: values.contactEmail.trim(),
    contactPhone: values.contactPhone.trim(),
    consent: true,
    consentVersion: JOIN_CONSENT_VERSION,
    source: 'web:/unete',
  };
}

export type JoinLeadResult = 'sent' | 'not-configured';

export interface JoinLeadTransport {
  endpoint: string | null;
  fetchImpl?: typeof fetch;
}

export async function submitJoinLead(
  values: JoinLeadValues,
  { endpoint, fetchImpl }: JoinLeadTransport,
): Promise<JoinLeadResult> {
  if (!endpoint) return 'not-configured';

  const fetchFn = fetchImpl ?? fetch;
  const response = await fetchFn(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(toJoinLeadPayload(values)),
  });

  if (!response.ok) {
    throw new Error(
      `No pudimos enviar la solicitud (HTTP ${response.status}). Inténtalo de nuevo.`,
    );
  }

  return 'sent';
}

/** Resumen en texto para el envío manual por correo o WhatsApp. */
export function joinLeadMessage(values: JoinLeadValues): string {
  const sports = values.sports
    .map((sport) => ESTABLISHMENT_SPORT_LABELS[sport] ?? sport)
    .join(', ');

  return [
    'Quiero sumar mi sede a Global Sport.',
    '',
    `Negocio: ${values.businessName.trim()}`,
    `Ciudad: ${values.city.trim()}`,
    `Deportes: ${sports}`,
    `Contacto: ${values.contactName.trim()}`,
    `Correo: ${values.contactEmail.trim()}`,
    `Teléfono: ${values.contactPhone.trim()}`,
  ].join('\n');
}
