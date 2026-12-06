import { Link } from 'react-router-dom';

function RecaudoCueScene() {
  return (
    <span className="dash-report-recaudo-cue-stage" aria-hidden="true">
      <svg className="dash-recaudo-scene" viewBox="0 0 52 44" aria-hidden="true">
        <rect x="6" y="8" width="30" height="28" rx="3" fill="#fff" stroke="#c5d6e8" strokeWidth="1" />
        <line x1="10" y1="14" x2="32" y2="14" stroke="#e8eef5" strokeWidth="1.2" strokeLinecap="round" />
        <line x1="10" y1="19" x2="28" y2="19" stroke="#e8eef5" strokeWidth="1.2" strokeLinecap="round" />
        <rect className="dash-recaudo-bar dash-recaudo-bar--1" x="11" y="26" width="4" height="6" rx="1" fill="#4a9ad4" />
        <rect className="dash-recaudo-bar dash-recaudo-bar--2" x="18" y="24" width="4" height="8" rx="1" fill="#082b55" />
        <rect className="dash-recaudo-bar dash-recaudo-bar--3" x="25" y="22" width="4" height="10" rx="1" fill="#217a0d" />
        <circle className="dash-recaudo-coin" cx="38" cy="14" r="5.5" fill="#ffe566" stroke="#e8a317" strokeWidth="0.8" />
        <path
          className="dash-recaudo-coin"
          d="M36.2 14h3.6M38 12.2v3.6"
          stroke="#c98b10"
          strokeWidth="1"
          strokeLinecap="round"
        />
        <path
          className="dash-recaudo-flow"
          d="M32 31h10"
          stroke="#4a9ad4"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeDasharray="3 4"
        />
      </svg>
    </span>
  );
}

/** Acceso a recaudo: mini arqueo (libro + barras + ingreso). */
export function ReportRecaudoCue({ establishmentId }: { establishmentId: string }) {
  return (
    <Link className="dash-report-recaudo-cue" to={`/panel/${establishmentId}/recaudo`}>
      <RecaudoCueScene />
      <span className="dash-report-recaudo-cue-text">
        <strong>Recaudo de la sede</strong>
        <small>Movimientos y exportación del periodo</small>
      </span>
    </Link>
  );
}

function ShiftCloseScene({ closed }: { closed: boolean }) {
  return (
    <div
      className={`dash-shift-close-stage${closed ? ' is-closed' : ''}`}
      aria-hidden="true"
    >
      <div className="dash-shift-close-sky">
        <span className="dash-shift-close-sun" />
        <span className="dash-shift-close-moon" />
      </div>
      <svg className="dash-shift-close-sheet" viewBox="0 0 56 60" aria-hidden="true">
        <rect x="10" y="8" width="32" height="6" rx="2" fill="#c5d6e8" />
        <rect x="8" y="12" width="36" height="42" rx="4" fill="#fff" stroke="#c5d6e8" strokeWidth="1.2" />
        <line x1="14" y1="24" x2="34" y2="24" stroke="#dde8f2" strokeWidth="1.5" strokeLinecap="round" />
        <line x1="14" y1="32" x2="34" y2="32" stroke="#dde8f2" strokeWidth="1.5" strokeLinecap="round" />
        <line x1="14" y1="40" x2="28" y2="40" stroke="#dde8f2" strokeWidth="1.5" strokeLinecap="round" />
        <path
          className="dash-shift-close-tick dash-shift-close-tick--1"
          d="M12 24.5l2.2 2.2 4.8-5.6"
          fill="none"
          stroke="#217a0d"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          className="dash-shift-close-tick dash-shift-close-tick--2"
          d="M12 32.5l2.2 2.2 4.8-5.6"
          fill="none"
          stroke="#217a0d"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          className="dash-shift-close-tick dash-shift-close-tick--3"
          d="M12 40.5l2.2 2.2 4.8-5.6"
          fill="none"
          stroke="#217a0d"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle className="dash-shift-close-seal" cx="40" cy="42" r="9" fill="none" stroke="#082b55" strokeWidth="1.2" opacity="0.35" />
        <path
          className="dash-shift-close-seal"
          d="M36 42.2l2.4 2.4 5.2-6"
          fill="none"
          stroke="#082b55"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </svg>
      <span className="dash-shift-close-desk" />
    </div>
  );
}

export function ShiftCloseHero({
  today,
  closed,
  pending,
  disabled,
  onToggle,
}: {
  today: string | null;
  closed: boolean;
  pending: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  const label = pending ? 'Guardando…' : closed ? 'Reabrir turno de hoy' : 'Cerrar turno de hoy';
  return (
    <div className="dash-shift-close-hero">
      <ShiftCloseScene closed={closed} />
      <div className="dash-shift-close-copy">
        <h2 id="closes-title">Cierre de turno</h2>
        <p>
          Arqueo del día en la sede{today ? ` (${today})` : ''}: fecha local YYYY-MM-DD. Abajo ves el historial del
          mes.
        </p>
      </div>
      <button
        type="button"
        className={`dash-shift-close-action${closed ? ' dash-shift-close-action--reopen' : ''}`}
        disabled={disabled || pending}
        onClick={onToggle}
      >
        <span className="dash-shift-close-action-icon" aria-hidden="true">
          {closed ? '↺' : '☾'}
        </span>
        {label}
      </button>
    </div>
  );
}

/** Cabecera MVP: medalla animada en lugar del botón ancho. */
export function MvpSectionHeader() {
  return (
    <div className="dash-mvp-head">
      <div className="dash-mvp-medal" aria-hidden="true">
        <span className="dash-mvp-medal-rays" />
        <svg viewBox="0 0 48 56" className="dash-mvp-medal-svg">
          <path
            d="M10 4h28l-4 14H14L10 4zm14 16a12 12 0 1 1 0 24 12 12 0 0 1 0-24z"
            fill="url(#mvp-gold)"
          />
          <text
            x="24"
            y="38"
            textAnchor="middle"
            fontSize="11"
            fontWeight="800"
            fill="#5c3d00"
            fontFamily="system-ui, sans-serif"
          >
            MVP
          </text>
          <defs>
            <linearGradient id="mvp-gold" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ffe566" />
              <stop offset="100%" stopColor="#e8a317" />
            </linearGradient>
          </defs>
        </svg>
      </div>
      <h2 id="customers-title">Tus clientes MVP</h2>
    </div>
  );
}