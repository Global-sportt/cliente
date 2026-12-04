import type { FormEvent } from 'react';
import {
  digitsOnly,
  formatCardExpiry,
  formatPhoneDisplay,
  isValidEmail,
  validateCardExpiry,
  validateNationalDocument,
} from '../../lib/checkoutFieldValidation';

const PSE_BANKS = [
  'Bancolombia',
  'Davivienda',
  'BBVA Colombia',
  'Banco de Bogotá',
  'Nequi',
  'Otros',
] as const;

const formatCardNumber = (digits: string): string =>
  digits
    .replace(/\D/g, '')
    .slice(0, 19)
    .replace(/(\d{4})(?=\d)/g, '$1 ')
    .trim();

export type DavipayCheckoutDraft = {
  cardHolder?: string;
  cardNumber?: string;
  cardExpiry?: string;
  cardCvv?: string;
  pseBank?: string;
  pseDocType?: string;
  pseDocNumber?: string;
  pseEmail?: string;
  walletPhone?: string;
};

export type DavipayFieldErrors = Partial<Record<keyof DavipayCheckoutDraft, string>>;

export function DavipayCheckoutFields({
  methodId,
  draft,
  onChange,
  formId,
  onSubmit,
  errors = {},
}: {
  methodId: string;
  draft: DavipayCheckoutDraft;
  onChange: (patch: Partial<DavipayCheckoutDraft>) => void;
  /** Id para que el botón «Pagar ahora» fuera del form active el mismo submit. */
  formId?: string;
  onSubmit?: () => void;
  /** Errores asociados a cada campo. */
  errors?: DavipayFieldErrors;
}) {
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit?.();
  };

  if (methodId === 'tdc') {
    const displayNumber = formatCardNumber(draft.cardNumber ?? '');

    return (
      <form
        id={formId}
        className="dash-payment-checkout-fields dash-payment-card-form"
        onSubmit={submit}
        noValidate
        aria-label="Datos de tarjeta"
      >
        <div className="dash-payment-card-preview" aria-hidden="true">
          <span className="dash-payment-card-brand">DaviPay</span>
          <span className="dash-payment-card-chip" />
          <span className="dash-payment-card-digits">
            {displayNumber || '···· ···· ···· ····'}
          </span>
          <span className="dash-payment-card-meta">
            <span className="dash-payment-card-name">
              {(draft.cardHolder ?? '').trim().toUpperCase() || 'TITULAR'}
            </span>
            <span className="dash-payment-card-exp">
              {(draft.cardExpiry ?? '').trim() || 'MM/AA'}
            </span>
          </span>
        </div>

        <p className="dash-payment-checkout-fields-title">Datos de la tarjeta</p>
        <p className="dash-payment-checkout-fields-note">
          Simulación local: en producción estos campos los captura el checkout seguro de DaviPay.
        </p>

        <div className="dash-payment-card-fields">
          <label className="dash-payment-input">
            <span>Nombre del titular</span>
            <input
              value={draft.cardHolder ?? ''}
              onChange={(event) => onChange({ cardHolder: event.target.value })}
              placeholder="Como aparece en la tarjeta"
              autoComplete="cc-name"
              aria-invalid={Boolean(errors.cardHolder)}
              aria-describedby={errors.cardHolder ? 'checkout-cardHolder-error' : undefined}
            />
            {errors.cardHolder ? (
              <small id="checkout-cardHolder-error" className="field-error">
                {errors.cardHolder}
              </small>
            ) : null}
          </label>
          <label className="dash-payment-input">
            <span>Número de tarjeta</span>
            <input
              className="dash-payment-input-cardnum"
              value={displayNumber}
              onChange={(event) => onChange({ cardNumber: event.target.value.replace(/\D/g, '') })}
              placeholder="4242 4242 4242 4242"
              inputMode="numeric"
              maxLength={23}
              autoComplete="cc-number"
              aria-invalid={Boolean(errors.cardNumber)}
              aria-describedby={errors.cardNumber ? 'checkout-cardNumber-error' : undefined}
            />
            {errors.cardNumber ? (
              <small id="checkout-cardNumber-error" className="field-error">
                {errors.cardNumber}
              </small>
            ) : null}
          </label>
          <div className="dash-payment-checkout-row">
            <label className="dash-payment-input">
              <span>Vencimiento</span>
              <input
                value={draft.cardExpiry ?? ''}
                onChange={(event) => onChange({ cardExpiry: formatCardExpiry(event.target.value) })}
                placeholder="MM/AA"
                inputMode="numeric"
                maxLength={5}
                autoComplete="cc-exp"
                aria-invalid={Boolean(errors.cardExpiry)}
                aria-describedby={errors.cardExpiry ? 'checkout-cardExpiry-error' : undefined}
              />
              {errors.cardExpiry ? (
                <small id="checkout-cardExpiry-error" className="field-error">
                  {errors.cardExpiry}
                </small>
              ) : null}
            </label>
            <label className="dash-payment-input">
              <span>CVC</span>
              <input
                className="dash-payment-input-cvv"
                value={draft.cardCvv ?? ''}
                onChange={(event) => onChange({ cardCvv: event.target.value.replace(/\D/g, '') })}
                placeholder="•••"
                inputMode="numeric"
                maxLength={4}
                autoComplete="cc-csc"
                aria-invalid={Boolean(errors.cardCvv)}
                aria-describedby={errors.cardCvv ? 'checkout-cardCvv-error' : undefined}
              />
              {errors.cardCvv ? (
                <small id="checkout-cardCvv-error" className="field-error">
                  {errors.cardCvv}
                </small>
              ) : null}
            </label>
          </div>
        </div>
      </form>
    );
  }

  if (methodId === 'pse') {
    return (
      <form
        id={formId}
        className="dash-payment-checkout-fields dash-payment-pse-form"
        onSubmit={submit}
        noValidate
        aria-label="Datos PSE"
      >
        <p className="dash-payment-checkout-fields-title">Pago PSE</p>
        <p className="dash-payment-checkout-fields-note">
          Elige banco y datos del titular. En producción redirige al portal de tu entidad.
        </p>
        <div className="dash-payment-pse-fields">
        <label className="dash-payment-input">
          <span>Banco</span>
          <select
            value={draft.pseBank ?? ''}
            onChange={(event) => onChange({ pseBank: event.target.value })}
            aria-invalid={Boolean(errors.pseBank)}
            aria-describedby={errors.pseBank ? 'checkout-pseBank-error' : undefined}
          >
            <option value="">Selecciona un banco</option>
            {PSE_BANKS.map((bank) => (
              <option key={bank} value={bank}>
                {bank}
              </option>
            ))}
          </select>
          {errors.pseBank ? (
            <small id="checkout-pseBank-error" className="field-error">
              {errors.pseBank}
            </small>
          ) : null}
        </label>
        <label className="dash-payment-input">
          <span>Tipo de documento</span>
          <select
            value={draft.pseDocType ?? 'CC'}
            onChange={(event) => onChange({ pseDocType: event.target.value })}
          >
            <option value="CC">Cédula de ciudadanía</option>
            <option value="CE">Cédula de extranjería</option>
            <option value="NIT">NIT</option>
          </select>
        </label>
        <label className="dash-payment-input">
          <span>Número de documento</span>
          <input
            value={draft.pseDocNumber ?? ''}
            onChange={(event) => onChange({ pseDocNumber: digitsOnly(event.target.value, 15) })}
            inputMode="numeric"
            pattern="[0-9]*"
            placeholder="Solo números"
            autoComplete="off"
            aria-invalid={Boolean(errors.pseDocNumber)}
            aria-describedby={errors.pseDocNumber ? 'checkout-pseDocNumber-error' : undefined}
          />
          {errors.pseDocNumber ? (
            <small id="checkout-pseDocNumber-error" className="field-error">
              {errors.pseDocNumber}
            </small>
          ) : null}
        </label>
        <label className="dash-payment-input">
          <span>Correo electrónico</span>
          <input
            type="email"
            value={draft.pseEmail ?? ''}
            onChange={(event) => onChange({ pseEmail: event.target.value.trimStart() })}
            placeholder="correo@ejemplo.com"
            inputMode="email"
            autoComplete="email"
            spellCheck={false}
            aria-invalid={Boolean(errors.pseEmail)}
            aria-describedby={errors.pseEmail ? 'checkout-pseEmail-error' : undefined}
          />
          {errors.pseEmail ? (
            <small id="checkout-pseEmail-error" className="field-error">
              {errors.pseEmail}
            </small>
          ) : null}
        </label>
        </div>
      </form>
    );
  }

  if (methodId === 'dp' || methodId === 'bbc') {
    return (
      <form
        id={formId}
        className="dash-payment-checkout-fields"
        onSubmit={submit}
        noValidate
        aria-label="Billetera o banco"
      >
        <p className="dash-payment-checkout-fields-title">
          {methodId === 'dp' ? 'Daviplata' : 'Botón Bancolombia'}
        </p>
        <p className="dash-payment-checkout-fields-note">
          Simulación: en producción confirmarías en la app o en la ventana del banco.
        </p>
        <label className="dash-payment-input">
          <span>Celular registrado</span>
          <input
            value={formatPhoneDisplay(draft.walletPhone ?? '')}
            onChange={(event) => onChange({ walletPhone: digitsOnly(event.target.value, 10) })}
            placeholder="300 123 4567"
            inputMode="tel"
            autoComplete="tel"
            aria-invalid={Boolean(errors.walletPhone)}
            aria-describedby={errors.walletPhone ? 'checkout-walletPhone-error' : undefined}
          />
          {errors.walletPhone ? (
            <small id="checkout-walletPhone-error" className="field-error">
              {errors.walletPhone}
            </small>
          ) : null}
        </label>
      </form>
    );
  }

  return (
    <div className="dash-payment-checkout-fields dash-payment-checkout-fields--info">
      <p className="dash-payment-checkout-fields-title">Medio seleccionado</p>
      <p className="dash-payment-checkout-fields-note">
        En producción DaviPay abre la pantalla del medio (efectivo, QR, puntos, etc.). Aquí solo
        simulas el resultado con el botón de pagar.
      </p>
    </div>
  );
}

export function validateMockCheckoutFields(
  methodId: string,
  draft: DavipayCheckoutDraft,
): DavipayFieldErrors {
  const errors: DavipayFieldErrors = {};
  if (methodId === 'tdc') {
    if (!draft.cardHolder?.trim()) {
      errors.cardHolder = 'Ingresa el nombre del titular de la tarjeta.';
    }
    if ((draft.cardNumber?.length ?? 0) < 13) {
      errors.cardNumber = 'Ingresa un número de tarjeta válido.';
    }
    const expiryError = validateCardExpiry(draft.cardExpiry ?? '');
    if (expiryError) errors.cardExpiry = expiryError;
    if ((draft.cardCvv?.length ?? 0) < 3) {
      errors.cardCvv = 'Ingresa el CVC.';
    }
    return errors;
  }
  if (methodId === 'pse') {
    if (!draft.pseBank) errors.pseBank = 'Selecciona un banco para PSE.';
    const docError = validateNationalDocument(draft.pseDocType ?? 'CC', draft.pseDocNumber ?? '');
    if (docError) errors.pseDocNumber = docError;
    if (!draft.pseEmail?.trim()) {
      errors.pseEmail = 'Ingresa el correo electrónico.';
    } else if (!isValidEmail(draft.pseEmail)) {
      errors.pseEmail = 'Ingresa un correo electrónico válido (ej. nombre@correo.com).';
    }
    return errors;
  }
  if (methodId === 'dp' || methodId === 'bbc') {
    if (digitsOnly(draft.walletPhone ?? '').length !== 10) {
      errors.walletPhone = 'Ingresa un celular colombiano de 10 dígitos.';
    }
    return errors;
  }
  return errors;
}

export function validateMockCheckout(methodId: string, draft: DavipayCheckoutDraft): string | null {
  return Object.values(validateMockCheckoutFields(methodId, draft))[0] ?? null;
}