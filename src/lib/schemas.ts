import { z } from 'zod';
import { PAYMENT_REMINDER_MESSAGE_MAX_LEN } from './paymentReminderMessage';
import { ESTABLISHMENT_SPORT_VALUES } from './establishmentSport';
import { PROFILE_SEX_VALUES } from './profileSex';

export const VENUE_REVIEW_STARS = [1, 2, 3, 4, 5] as const;
export const VENUE_REVIEW_MAX_COMMENT = 1000;
export const venueReviewSchema = z.object({
  rating: z.number().refine(
    (rating) => VENUE_REVIEW_STARS.some((star) => star === rating),
    'Selecciona una calificación válida.',
  ),
  comment: z.string().max(
    VENUE_REVIEW_MAX_COMMENT,
    `El comentario no puede superar los ${VENUE_REVIEW_MAX_COMMENT} caracteres.`,
  ),
});
export type ReviewFields = z.infer<typeof venueReviewSchema>;

export const emailSchema = z
  .string()
  .trim()
  .min(1, 'Ingresa tu correo.')
  .email('Ingresa un correo válido.')
  .max(254, 'El correo es demasiado largo.');

export const passwordSchema = z
  .string()
  .min(12, 'La contraseña debe tener al menos 12 caracteres.')
  .max(128, 'La contraseña no puede superar 128 caracteres.');

export const loginSchema = z.object({
  email: emailSchema,
  password: z
    .string()
    .min(1, 'Ingresa tu contraseña.')
    .max(128, 'La contraseña no puede superar 128 caracteres.'),
});

const namePartSchema = z
  .string()
  .trim()
  .min(1, 'Este campo es obligatorio.')
  .max(80, 'No puede superar 80 caracteres.');

const nationalIdSchema = z
  .string()
  .trim()
  .transform((value) => value.replace(/\D/g, ''))
  .refine((value) => /^[0-9]{6,10}$/.test(value), {
    message: 'Ingresa una cédula de 6 a 10 dígitos.',
  });

const birthDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Elige una fecha válida.')
  .refine((value) => {
    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    return (
      date.getUTCFullYear() === year &&
      date.getUTCMonth() === month - 1 &&
      date.getUTCDate() === day
    );
  }, 'Elige una fecha válida.')
  .refine((value) => {
    const [year, month, day] = value.split('-').map(Number);
    const birth = new Date(Date.UTC(year, month - 1, day));
    const today = new Date();
    const todayUtc = Date.UTC(
      today.getUTCFullYear(),
      today.getUTCMonth(),
      today.getUTCDate(),
    );
    return birth.getTime() < todayUtc;
  }, 'La fecha debe ser anterior a hoy.')
  .refine((value) => {
    const [year, month, day] = value.split('-').map(Number);
    const today = new Date();
    let age = today.getUTCFullYear() - year;
    const monthDiff = today.getUTCMonth() - (month - 1);
    const dayDiff = today.getUTCDate() - day;
    if (monthDiff < 0 || (monthDiff === 0 && dayDiff < 0)) age -= 1;
    return age >= 13;
  }, 'Debes tener al menos 13 años.');

export const registerSchema = z
  .object({
    firstName: namePartSchema,
    lastName: namePartSchema,
    nationalId: nationalIdSchema,
    email: emailSchema,
    residenceAddress: z
      .string()
      .trim()
      .min(1, 'Ingresa la dirección.')
      .max(300, 'La dirección es demasiado larga.'),
    residenceCountry: z.literal('CO', { message: 'Selecciona Colombia.' }),
    residenceCityCode: z.string().regex(/^\d{5}$/, 'Selecciona una ciudad de la lista.'),
    birthDate: birthDateSchema,
    sex: z.enum(PROFILE_SEX_VALUES, {
      message: 'Selecciona una opción.',
    }),
    password: passwordSchema,
    confirmPassword: z.string().min(1, 'Confirma la contraseña.'),
  })
  .refine((values) => values.password === values.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Las contraseñas no coinciden.',
  });

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export const paymentReminderTemplateSchema = z.object({
  template: z
    .string()
    .trim()
    .min(1, 'Escribe el mensaje del recordatorio.')
    .max(
      PAYMENT_REMINDER_MESSAGE_MAX_LEN,
      `El mensaje no puede superar ${PAYMENT_REMINDER_MESSAGE_MAX_LEN} caracteres.`,
    ),
});

export type PaymentReminderTemplateValues = z.infer<typeof paymentReminderTemplateSchema>;

export const resetPasswordSchema = z
  .object({
    password: passwordSchema,
    confirmPassword: z.string().min(1, 'Repite la contraseña.'),
  })
  .refine((values) => values.password === values.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Las contraseñas no coinciden.',
  });

export type LoginValues = z.infer<typeof loginSchema>;
export type RegisterValues = z.infer<typeof registerSchema>;

const establishmentSlugSchema = z
  .string()
  .trim()
  .min(1, 'Ingresa un identificador para la URL.')
  .max(80, 'El identificador es demasiado largo.')
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: 'Solo minúsculas, números y guiones entre palabras.',
  });

export const createEstablishmentSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'El nombre de la sede es obligatorio.')
    .max(120, 'El nombre no puede superar 120 caracteres.'),
  slug: establishmentSlugSchema,
  address: z
    .string()
    .trim()
    .min(1, 'La dirección es obligatoria.')
    .max(300, 'La dirección es demasiado larga.'),
  city: z
    .string()
    .trim()
    .min(1, 'La ciudad es obligatoria.')
    .max(120, 'La ciudad es demasiado larga.'),
  contactEmail: emailSchema,
  contactPhone: z
    .string()
    .trim()
    .min(1, 'El teléfono de contacto es obligatorio.')
    .max(40, 'El teléfono es demasiado largo.'),
  sport: z.enum(ESTABLISHMENT_SPORT_VALUES, {
    message: 'Elige el deporte principal de la sede.',
  }),
  transferKey: z
    .string()
    .trim()
    .min(4, 'La llave debe tener al menos 4 caracteres.')
    .max(120, 'La llave no puede superar 120 caracteres.'),
  timezone: z.string().trim().max(64).optional(),
  currency: z
    .string()
    .trim()
    .refine((value) => value === '' || /^[A-Za-z]{3}$/.test(value), {
      message: 'Usa el código de 3 letras (ej. COP).',
    }),
});

export type CreateEstablishmentValues = z.infer<typeof createEstablishmentSchema>;

/**
 * Datos de contacto de una sede ya creada (checklist de primer acceso).
 *
 * Mismos límites que `UpdateEstablishmentDto` del API: dirección 300, ciudad
 * 120 y teléfono 40. Viajan sueltos en `PATCH /establishments/:id`, así que
 * guardarlos no toca nombre, zona horaria ni el resto del perfil.
 */
export const venueContactSchema = z.object({
  address: z
    .string()
    .trim()
    .min(1, 'La dirección es obligatoria.')
    .max(300, 'La dirección es demasiado larga.'),
  city: z
    .string()
    .trim()
    .min(1, 'La ciudad es obligatoria.')
    .max(120, 'La ciudad es demasiado larga.'),
  contactPhone: z
    .string()
    .trim()
    .min(1, 'El teléfono de contacto es obligatorio.')
    .max(40, 'El teléfono es demasiado largo.'),
});

export type VenueContactValues = z.infer<typeof venueContactSchema>;

/**
 * Llave de transferencias en `PUT /establishments/:id/transfer-key`: vacía la
 * limpia y, si se escribe, el API exige entre 4 y 120 caracteres.
 */
export const transferKeyUpdateSchema = z
  .string()
  .trim()
  .max(120, 'La llave no puede superar 120 caracteres.')
  .refine((value) => value === '' || value.length >= 4, {
    message: 'La llave debe tener entre 4 y 120 caracteres.',
  });

/**
 * Paso 1 del alta de sede del portal: lo mínimo que exige la API para crear
 * una sede con dueño activo. La llave de transferencias es obligatoria porque
 * la sede nace operativa.
 */
export const ownerEstablishmentSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'El nombre de la sede es obligatorio.')
    .max(120, 'El nombre no puede superar 120 caracteres.'),
  slug: establishmentSlugSchema,
  timezone: z
    .string()
    .trim()
    .min(1, 'La zona horaria es obligatoria.')
    .max(64, 'La zona horaria es demasiado larga.')
    .refine((value) => {
      try {
        new Intl.DateTimeFormat('en-US', { timeZone: value });
        return true;
      } catch {
        return false;
      }
    }, 'Usa una zona IANA válida (ej. America/Bogota).'),
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .refine((value) => /^[A-Z]{3}$/.test(value), {
      message: 'Usa el código ISO de 3 letras (ej. COP).',
    }),
  transferKey: z
    .string()
    .trim()
    .min(4, 'La llave debe tener al menos 4 caracteres.')
    .max(120, 'La llave no puede superar 120 caracteres.'),
});

/** Paso 2: la cuenta del dueño. La confirmación solo existe para cuentas nuevas. */
export const ownerAccountSchema = z
  .object({
    nationalId: nationalIdSchema,
    email: emailSchema,
    displayName: z
      .string()
      .trim()
      .min(1, 'Escribe el nombre que verán tus clientes.')
      .max(120, 'El nombre no puede superar 120 caracteres.'),
    password: passwordSchema,
    confirmPassword: z.string().min(1, 'Confirma tu contraseña.'),
    terms: z
      .boolean()
      .refine((accepted) => accepted, 'Debes aceptar los términos para continuar.'),
  })
  .refine((values) => values.password === values.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Las contraseñas no coinciden.',
  });

export type OwnerEstablishmentValues = z.infer<typeof ownerEstablishmentSchema>;
export type OwnerAccountValues = z.infer<typeof ownerAccountSchema>;
export type ForgotPasswordValues = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordValues = z.infer<typeof resetPasswordSchema>;

const dateKeySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Elige una fecha válida.')
  .refine((value) => {
    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    return (
      date.getUTCFullYear() === year &&
      date.getUTCMonth() === month - 1 &&
      date.getUTCDate() === day
    );
  }, 'Elige una fecha válida.');

const eventTimeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Escribe una hora válida.');

export const ownerEventSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(3, 'Escribe un título de 3 a 70 caracteres.')
      .max(70, 'Escribe un título de 3 a 70 caracteres.'),
    date: dateKeySchema,
    spaceId: z.string(),
    startsAt: eventTimeSchema,
    endsAt: eventTimeSchema,
    notes: z.string().trim().max(160, 'Máximo 160 caracteres.'),
    kind: z.enum(['event', 'block']),
  })
  .refine((values) => values.endsAt > values.startsAt, {
    path: ['endsAt'],
    message: 'La hora de fin debe ser posterior al inicio.',
  });

export type OwnerEventValues = z.infer<typeof ownerEventSchema>;
