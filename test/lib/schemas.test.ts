import {
  sampleData,
  mockEmail,
  mockInvalidEmail,
  makeOversizedEmailName,
  mockMinimumPassword,
  mockShortPassword,
  makeOversizedPassword,
  makeLogin,
  makeLoginWithoutPassword,
  makeRegistration,
  mockConfirmPassword,
  makeLongInput3,
  makeSafeParse3,
  makeSafeParse4,
  makeSafeParse5,
  makeSafeParse6,
  makeSafeParse7,
  makeSafeParse8,
  makeVenue,
  makeVenue2,
  makeAccount,
  mockConfirmPassword2,
} from './mocks/schemas.mock';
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
} from '../../src/lib/schemas';
import { PAYMENT_REMINDER_MESSAGE_MAX_LEN } from '../../src/lib/paymentReminderMessage';

function firstError(result: { success: boolean; error?: { issues: Array<{ message: string }> } }) {
  return result.error?.issues[0]?.message;
}

describe('esquemas de formularios', () => {
  it('normaliza y valida correos', () => {
    const parsed = emailSchema.safeParse(mockEmail);
    expect(parsed.success).toBe(true);
    expect(parsed.data).toBe('ana@mock.test');
    expect(firstError(emailSchema.safeParse(''))).toBe('Ingresa tu correo.');
    expect(firstError(emailSchema.safeParse(mockInvalidEmail))).toBe(
      'Ingresa un correo válido.',
    );
    expect(firstError(emailSchema.safeParse(`${makeOversizedEmailName()}@mock.test`))).toBe(
      'El correo es demasiado largo.',
    );
  });

  it('exige contraseñas de 12 a 128 caracteres', () => {
    expect(passwordSchema.safeParse(mockMinimumPassword).success).toBe(true);
    expect(firstError(passwordSchema.safeParse(mockShortPassword))).toBe(
      'La contraseña debe tener al menos 12 caracteres.',
    );
    expect(firstError(passwordSchema.safeParse(makeOversizedPassword()))).toBe(
      'La contraseña no puede superar 128 caracteres.',
    );
  });

  it('valida el login con correo y contraseña', () => {
    expect(
      loginSchema.safeParse(makeLogin()).success,
    ).toBe(true);
    expect(firstError(loginSchema.safeParse(makeLoginWithoutPassword()))).toBe(
      'Ingresa tu contraseña.',
    );
  });

  it('valida el registro y que las contraseñas coincidan', () => {
    const registration = makeRegistration();
    const valid = registerSchema.safeParse(registration);
    expect(valid.success).toBe(true);
    expect(valid.data?.firstName).toBe('Ana');

    const mismatch = registerSchema.safeParse({
      ...registration,
      confirmPassword: mockConfirmPassword,
    });
    expect(mismatch.success).toBe(false);
    expect(firstError(mismatch)).toBe('Las contraseñas no coinciden.');

    expect(
      firstError(
        registerSchema.safeParse({
          ...registration,
          firstName: makeLongInput3(),
        }),
      ),
    ).toBe('No puede superar 80 caracteres.');
  });

  it('valida el correo de recuperación', () => {
    expect(forgotPasswordSchema.safeParse(makeSafeParse3()).success).toBe(true);
    expect(forgotPasswordSchema.safeParse(makeSafeParse4()).success).toBe(false);
  });

  it('valida la plantilla del recordatorio de pago', () => {
    const parsed = paymentReminderTemplateSchema.safeParse(makeSafeParse5());
    expect(parsed.success).toBe(true);
    expect(parsed.data?.template).toBe('Hola');
    expect(firstError(paymentReminderTemplateSchema.safeParse(makeSafeParse6()))).toBe(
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
      resetPasswordSchema.safeParse(makeSafeParse7()).success,
    ).toBe(true);
    expect(
      firstError(
        resetPasswordSchema.safeParse(makeSafeParse8()),
      ),
    ).toBe('Las contraseñas no coinciden.');
  });
});

describe('esquemas del alta de sede', () => {
  const venue = makeVenue();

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
      firstError(ownerEstablishmentSchema.safeParse({ ...venue, timezone: sampleData.timezone })),
    ).toBe('Usa una zona IANA válida (ej. America/Bogota).');
    expect(firstError(ownerEstablishmentSchema.safeParse({ ...venue, currency: sampleData.currency }))).toBe(
      'Usa el código ISO de 3 letras (ej. COP).',
    );
    expect(firstError(ownerEstablishmentSchema.safeParse({ ...venue, transferKey: 'abc' }))).toBe(
      'La llave debe tener al menos 4 caracteres.',
    );
  });

  it('el alta del panel acepta moneda vacía o de tres letras', () => {
    const venue = makeVenue2();

    expect(createEstablishmentSchema.safeParse(venue).success).toBe(true);
    expect(
      createEstablishmentSchema.safeParse({ ...venue, currency: sampleData.currency2 }).success,
    ).toBe(true);
    expect(
      firstError(createEstablishmentSchema.safeParse({ ...venue, currency: sampleData.currency })),
    ).toBe('Usa el código de 3 letras (ej. COP).');
  });

  it('la cuenta del dueño pide confirmación solo para cuentas nuevas', () => {
    const account = makeAccount();

    expect(ownerAccountSchema.safeParse(account).success).toBe(true);
    expect(
      firstError(ownerAccountSchema.safeParse({ ...account, confirmPassword: mockConfirmPassword2 })),
    ).toBe('Las contraseñas no coinciden.');
    expect(firstError(ownerAccountSchema.safeParse({ ...account, terms: false }))).toBe(
      'Debes aceptar los términos para continuar.',
    );
  });
});
