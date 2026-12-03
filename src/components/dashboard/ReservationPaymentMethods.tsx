import type { PaymentMethod } from '../../api/venue';

const METHODS: {
  id: PaymentMethod;
  label: string;
  hint: string;
  icon: 'cash' | 'transfer' | 'card';
  digital?: boolean;
}[] = [
  { id: 'cash', label: 'Efectivo', hint: 'Cobro en sede', icon: 'cash' },
  { id: 'transfer', label: 'Transferencia', hint: 'Comprobante manual', icon: 'transfer' },
  {
    id: 'card',
    label: 'Tarjeta',
    hint: 'Genera enlace de pago para el cliente',
    icon: 'card',
    digital: true,
  },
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
          const digital = Boolean(method.digital);
          return (
            <button
              key={method.id}
              type="button"
              role="radio"
              aria-checked={on}
              className={[
                'dash-payment-pick-classic',
                digital ? 'dash-payment-pick-digital' : '',
                on ? 'is-on' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              onClick={() => onChange(method.id)}
            >
              <span className="dash-payment-pick-icon" aria-hidden="true">
                <PaymentGlyph kind={method.icon} />
              </span>
              <span className="dash-payment-pick-copy">
                <strong>{method.label}</strong>
                <small>{method.hint}</small>
                {digital ? <span className="dash-payment-pick-badge">Enlace cliente</span> : null}
              </span>
              {digital ? (
                <span className="dash-payment-pick-secure" aria-hidden="true">
                  Pasarela externa
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function PaymentGlyph({ kind }: { kind: 'cash' | 'transfer' | 'card' }) {
  if (kind === 'card') {
    return (
      <svg viewBox="0 0 24 24" width="22" height="22">
        <rect x="3" y="6" width="18" height="12" rx="2" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <path d="M3 10h18" stroke="currentColor" strokeWidth="1.6" />
        <path d="M7 15h4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    );
  }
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