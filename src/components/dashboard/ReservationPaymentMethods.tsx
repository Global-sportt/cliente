import type { PaymentMethod } from '../../api/venue';

/** En el portal del administrador solo se elige cobro en sede al crear; el pago con tarjeta lo completa el jugador. */
const METHODS: {
  id: PaymentMethod;
  label: string;
  hint: string;
  icon: 'cash' | 'transfer';
}[] = [
  { id: 'cash', label: 'Efectivo', hint: 'Cobro en sede', icon: 'cash' },
  { id: 'transfer', label: 'Transferencia', hint: 'Comprobante manual', icon: 'transfer' },
];

export function ReservationPaymentMethods({
  value,
  onChange,
}: {
  value: PaymentMethod;
  onChange: (method: PaymentMethod) => void;
}) {
  return (
    <div className="dash-payment-pick-wrap">
      <p className="dash-payment-pick-label">Forma de pago</p>
      <div className="dash-payment-pick" role="radiogroup" aria-label="Método de pago">
        {METHODS.map((method) => {
          const on = value === method.id;
          return (
            <button
              key={method.id}
              type="button"
              role="radio"
              aria-checked={on}
              className={['dash-payment-pick-classic', on ? 'is-on' : ''].filter(Boolean).join(' ')}
              onClick={() => onChange(method.id)}
            >
              <span className="dash-payment-pick-icon" aria-hidden="true">
                <PaymentGlyph kind={method.icon} />
              </span>
              <span className="dash-payment-pick-copy">
                <strong>{method.label}</strong>
                <small>{method.hint}</small>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function PaymentGlyph({ kind }: { kind: 'cash' | 'transfer' }) {
  if (kind === 'transfer') {
    return (
      <svg viewBox="0 0 24 24" width="22" height="22">
        <path
          d="M5 8h14M5 16h14M9 4v16M15 4v16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" width="22" height="22">
      <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M12 8v8M9 11h6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}