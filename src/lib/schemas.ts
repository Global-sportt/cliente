import { z } from 'zod';
import { PAYMENT_REMINDER_MESSAGE_MAX_LEN } from './paymentReminderMessage';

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

export const registerSchema = z
  .object({
    displayName: z
      .string()
      .trim()
      .max(80, 'El nombre no puede superar 80 caracteres.')
      .optional(),
    email: emailSchema,
    password: passwordSchema,
    confirmPassword: z.string().min(1, 'Repite la contraseña.'),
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
