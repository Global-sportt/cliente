import { describe, expect, it } from 'vitest';
import {
  createEstablishmentSchema,
  emailSchema,
  forgotPasswordSchema,
  loginSchema,
  ownerAccountSchema,
  ownerEstablishmentSchema,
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
      residenceCountry: 'CO',
      residenceCityCode: '11001',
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

describe('esquemas del alta de sede', () => {
  const venue = {
    name: '  Cancha Norte  ',
    slug: 'cancha-norte',
    timezone: 'America/Bogota',
    currency: 'cop',
    transferKey: '  llave-segura-2026  ',
  };

  it('normaliza la sede y exige zona IANA y moneda ISO', () => {
    const parsed = ownerEstablishmentSchema.safeParse(venue);

    expect(parsed.success).toBe(true);
    expect(parsed.data).toEqual({
      name: 'Cancha Norte',
      slug: 'cancha-norte',
      timezone: 'America/Bogota',
      currency: 'COP',
      transferKey: 'llave-segura-2026',
    });
    expect(
      firstError(ownerEstablishmentSchema.safeParse({ ...venue, timezone: 'Marte/Olympus' })),
    ).toBe('Usa una zona IANA válida (ej. America/Bogota).');
    expect(firstError(ownerEstablishmentSchema.safeParse({ ...venue, currency: 'PESOS' }))).toBe(
      'Usa el código ISO de 3 letras (ej. COP).',
    );
    expect(firstError(ownerEstablishmentSchema.safeParse({ ...venue, transferKey: 'abc' }))).toBe(
      'La llave debe tener al menos 4 caracteres.',
    );
  });

  it('el alta del panel acepta moneda vacía o de tres letras', () => {
    const venue = {
      name: 'Cancha Norte',
      slug: 'cancha-norte',
      address: 'Calle 1 #2-3',
      city: 'Bogotá',
      contactEmail: 'ana@mock.test',
      contactPhone: '3001112233',
      sport: 'futbol',
      transferKey: 'llave-segura-2026',
      currency: 'COP',
    };

    expect(createEstablishmentSchema.safeParse(venue).success).toBe(true);
    expect(
      createEstablishmentSchema.safeParse({ ...venue, currency: '' }).success,
    ).toBe(true);
    expect(
      firstError(createEstablishmentSchema.safeParse({ ...venue, currency: 'PESOS' })),
    ).toBe('Usa el código de 3 letras (ej. COP).');
  });

  it('la cuenta del dueño pide confirmación solo para cuentas nuevas', () => {
    const account = {
      nationalId: '1012345678',
      email: 'camila@mock.test',
      displayName: 'Camila Ríos',
      password: 'frase-larga-2026',
      confirmPassword: 'frase-larga-2026',
      terms: true,
    };

    expect(ownerAccountSchema.safeParse(account).success).toBe(true);
    expect(
      firstError(ownerAccountSchema.safeParse({ ...account, confirmPassword: 'otra-frase-2026' })),
    ).toBe('Las contraseñas no coinciden.');
    expect(firstError(ownerAccountSchema.safeParse({ ...account, terms: false }))).toBe(
      'Debes aceptar los términos para continuar.',
    );
  });
});
