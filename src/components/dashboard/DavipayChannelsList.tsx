import { DAVIPAY_METHOD_OPTIONS } from '../../lib/davipayMethods';

const SHORT: Record<string, string> = {
  tdc: 'TC',
  pse: 'PSE',
  bbc: 'BB',
  dp: 'DP',
  cash: '$',
  pbr: '+',
  mi: 'INT',
  breb: 'QR',
};

function ChannelBody({ method }: { method: (typeof DAVIPAY_METHOD_OPTIONS)[number] }) {
  return (
    <>
      <span className="dash-payment-channel-icon" aria-hidden="true">
        {SHORT[method.id] ?? '•'}
      </span>
      <span className="dash-payment-channel-copy">
        <strong>{method.label}</strong>
        <small>{method.detail}</small>
        <em>{method.category}</em>
      </span>
    </>
  );
}

export function DavipayChannelsList({
  selectedId,
  onSelect,
}: {
  /** Si se pasa, cada medio es un botón para elegir tarjeta, PSE, etc. */
  selectedId?: string;
  onSelect?: (id: string) => void;
}) {
  const interactive = Boolean(onSelect);
  const title = interactive ? 'Elige cómo pagar' : 'Medios en el checkout DaviPay';

  return (
    <div className="dash-payment-channels-block">
      <p className="dash-payment-channels-title">{title}</p>
      <ul
        className="dash-payment-channels"
        aria-label="Medios de pago disponibles en DaviPay"
        role={interactive ? 'listbox' : undefined}
      >
        {DAVIPAY_METHOD_OPTIONS.map((method) => {
          const on = selectedId === method.id;
          return (
            <li key={method.id} role={interactive ? 'presentation' : undefined}>
              {interactive ? (
                <button
                  type="button"
                  role="option"
                  aria-selected={on}
                  className={['dash-payment-channel', 'dash-payment-channel-btn', on ? 'is-on' : '']
                    .filter(Boolean)
                    .join(' ')}
                  onClick={() => onSelect?.(method.id)}
                >
                  <ChannelBody method={method} />
                </button>
              ) : (
                <span className="dash-payment-channel">
                  <ChannelBody method={method} />
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}