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

export function DavipayCheckoutFields({
  methodId,
  draft,
  onChange,
  formId,
  onSubmit,
  error,
}: {
  methodId: string;
  draft: DavipayCheckoutDraft;
  onChange: (patch: Partial<DavipayCheckoutDraft>) => void;
  /** Id para que el botón «Pagar ahora» fuera del form active el mismo submit. */
  formId?: string;
  onSubmit?: () => void;
  /** Error de validación mostrado junto a los campos. */
  error?: string | null;
}) {
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit?.();
  };
  const errorNode = error ? (
    <p className="field-error" role="alert">
      {error}
    </p>
  ) : null;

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
        {errorNode}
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
            />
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
            />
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
              />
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
              />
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
        {errorNode}
        <p className="dash-payment-checkout-fields-note">
          Elige banco y datos del titular. En producción redirige al portal de tu entidad.
        </p>
        <div className="dash-payment-pse-fields">
        <label className="dash-payment-input">
          <span>Banco</span>
          <select
            value={draft.pseBank ?? ''}
            onChange={(event) => onChange({ pseBank: event.target.value })}
          >
            <option value="">Selecciona un banco</option>
            {PSE_BANKS.map((bank) => (
              <option key={bank} value={bank}>
                {bank}
              </option>
            ))}
          </select>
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
          />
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
          />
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
        {errorNode}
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
          />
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

export function validateMockCheckout(methodId: string, draft: DavipayCheckoutDraft): string | null {
  if (methodId === 'tdc') {
    if (!draft.cardHolder?.trim()) return 'Ingresa el nombre del titular de la tarjeta.';
    if ((draft.cardNumber?.length ?? 0) < 13) return 'Ingresa un número de tarjeta válido.';
    const expiryError = validateCardExpiry(draft.cardExpiry ?? '');
    if (expiryError) return expiryError;
    if ((draft.cardCvv?.length ?? 0) < 3) return 'Ingresa el CVC.';
    return null;
  }
  if (methodId === 'pse') {
    if (!draft.pseBank) return 'Selecciona un banco para PSE.';
    const docError = validateNationalDocument(draft.pseDocType ?? 'CC', draft.pseDocNumber ?? '');
    if (docError) return docError;
    if (!draft.pseEmail?.trim() || !isValidEmail(draft.pseEmail)) {
      return 'Ingresa un correo electrónico válido (ej. nombre@correo.com).';
    }
    return null;
  }
  if (methodId === 'dp' || methodId === 'bbc') {
    if (digitsOnly(draft.walletPhone ?? '').length !== 10) {
      return 'Ingresa un celular colombiano de 10 dígitos.';
    }
    return null;
  }
  return null;
}