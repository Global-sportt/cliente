import { useEffect } from 'react';
import { formatMoney, type ReservationItem } from '../../dashboard/model';

export function ReservationDetail({
  reservation,
  onClose,
}: {
  reservation: ReservationItem | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!reservation) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [reservation, onClose]);

  if (!reservation) return null;

  const confirmed = reservation.status === 'confirmed';

  return (
    <div className="dash-modal" role="presentation" onClick={onClose}>
      <div
        className="dash-modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="reservation-detail-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="dash-modal-stage" aria-hidden="true">
          <span className="dash-ball-shadow" />
          <span className="dash-ball">
            <svg viewBox="0 0 32 32">
              <circle cx="16" cy="16" r="15" fill="#b7f23a" />
              <circle cx="16" cy="16" r="15" fill="none" stroke="#76d900" strokeWidth="1" />
              <path d="M7 7.5c7 4.2 7 13 0 17.2" fill="none" stroke="#fff" strokeWidth="1.7" strokeLinecap="round" />
              <path d="M25 7.5c-7 4.2-7 13 0 17.2" fill="none" stroke="#fff" strokeWidth="1.7" strokeLinecap="round" />
            </svg>
          </span>
        </div>
        <div className="dash-modal-body">
          <header>
            <div>
              <p>Detalle de la reserva</p>
              <h2 id="reservation-detail-title">{reservation.court}</h2>
            </div>
            <button type="button" aria-label="Cerrar" onClick={onClose}>
              ×
            </button>
          </header>
          <span className={confirmed ? 'dash-pill dash-pill-ok' : 'dash-pill'}>
            {confirmed ? 'Confirmada' : 'Pendiente'}
          </span>
          <dl>
            <div>
              <dt>Horario</dt>
              <dd>{reservation.schedule}</dd>
            </div>
            <div>
              <dt>Precio</dt>
              <dd>{formatMoney(reservation.priceMinor)}</dd>
            </div>
            <div>
              <dt>Quién reservó</dt>
              <dd>{reservation.client}</dd>
            </div>
            <div>
              <dt>Administrador a cargo</dt>
              <dd>{reservation.administrator}</dd>
            </div>
          </dl>
        </div>
      </div>
    </div>
  );
}
