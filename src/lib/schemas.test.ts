import { describe, expect, it } from 'vitest';
import {
  emailSchema,
  forgotPasswordSchema,
  loginSchema,
  passwordSchema,
  paymentReminderTemplateSchema,
  registerSchema,
  resetPasswordSchema,
} from './schemas';
import { PAYMENT_REMINDER_MESSAGE_MAX_LEN } from './paymentReminderMessage';

function firstError(result: { success: boolean; error?: { issues: Array<{ message: string }> } }) {
  return result.error?.issues[0]?.message;
}

describe('esquemas de formularios', () => {
  it('normaliza y valida correos', () => {
    const parsed = emailSchema.safeParse('  ana@mock.test  ');
    expect(parsed.success).toBe(true);
    expect(parsed.data).toBe('ana@mock.test');
    expect(firstError(emailSchema.safeParse(''))).toBe('Ingresa tu correo.');
    expect(firstError(emailSchema.safeParse('sin-arroba'))).toBe(
      'Ingresa un correo válido.',
    );
    expect(firstError(emailSchema.safeParse(`${'a'.repeat(250)}@mock.test`))).toBe(
      'El correo es demasiado largo.',
    );
  });

  it('exige contraseñas de 12 a 128 caracteres', () => {
    expect(passwordSchema.safeParse('123456789012').success).toBe(true);
    expect(firstError(passwordSchema.safeParse('corta'))).toBe(
      'La contraseña debe tener al menos 12 caracteres.',
    );
    expect(firstError(passwordSchema.safeParse('x'.repeat(129)))).toBe(
      'La contraseña no puede superar 128 caracteres.',
    );
  });

  it('valida el login con correo y contraseña', () => {
    expect(
      loginSchema.safeParse({ email: 'ana@mock.test', password: 'secreta' }).success,
    ).toBe(true);
    expect(firstError(loginSchema.safeParse({ email: 'ana@mock.test', password: '' }))).toBe(
      'Ingresa tu contraseña.',
    );
  });

  it('valida el registro y que las contraseñas coincidan', () => {
    const registration = {
      firstName: '  Ana  ',
      lastName: 'Pérez',
      nationalId: '1234567890',
      email: 'ana@mock.test',
      residenceAddress: 'Calle 10',
      residenceCity: 'Bogotá',
      birthDate: '1990-05-17',
      sex: 'femenino',
      password: '123456789012',
      confirmPassword: '123456789012',
    };
    const valid = registerSchema.safeParse(registration);
    expect(valid.success).toBe(true);
    expect(valid.data?.firstName).toBe('Ana');

    const mismatch = registerSchema.safeParse({
      ...registration,
      confirmPassword: 'otra-cosa-123',
    });
    expect(mismatch.success).toBe(false);
    expect(firstError(mismatch)).toBe('Las contraseñas no coinciden.');

    expect(
      firstError(
        registerSchema.safeParse({
          ...registration,
          firstName: 'x'.repeat(81),
        }),
      ),
    ).toBe('No puede superar 80 caracteres.');
  });

  it('valida el correo de recuperación', () => {
    expect(forgotPasswordSchema.safeParse({ email: 'ana@mock.test' }).success).toBe(true);
    expect(forgotPasswordSchema.safeParse({ email: 'nope' }).success).toBe(false);
  });

  it('valida la plantilla del recordatorio de pago', () => {
    const parsed = paymentReminderTemplateSchema.safeParse({ template: '  Hola  ' });
    expect(parsed.success).toBe(true);
    expect(parsed.data?.template).toBe('Hola');
    expect(firstError(paymentReminderTemplateSchema.safeParse({ template: '  ' }))).toBe(
      'Escribe el mensaje del recordatorio.',
    );
    expect(
      firstError(
        paymentReminderTemplateSchema.safeParse({
          template: 'x'.repeat(PAYMENT_REMINDER_MESSAGE_MAX_LEN + 1),
        }),
      ),
    ).toBe(
      `El mensaje no puede superar ${PAYMENT_REMINDER_MESSAGE_MAX_LEN} caracteres.`,
    );
  });

  it('valida el cambio de contraseña con confirmación', () => {
    expect(
      resetPasswordSchema.safeParse({
        password: '123456789012',
        confirmPassword: '123456789012',
      }).success,
    ).toBe(true);
    expect(
      firstError(
        resetPasswordSchema.safeParse({
          password: '123456789012',
          confirmPassword: '123456789013',
        }),
      ),
    ).toBe('Las contraseñas no coinciden.');
  });
});
