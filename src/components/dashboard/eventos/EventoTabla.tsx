import { useQuery } from '@tanstack/react-query';
import { shouldRetry } from '../../../api/client';
import {
  eventosKeys,
  fetchStandings,
  type Sport,
} from '../../../api/eventos';
import { Alert } from '../../Alert';
import { sportPreset } from '../../../eventos/model';

/**
 * Tabla de posiciones en vivo.
 *
 * La API calcula el orden (puntos → a favor → menos en contra → tarjetas) y
 * rellena solo las columnas del deporte: goles y tarjetas en fútbol, sets y
 * games en pádel/tenis.
 */
export function EventoTabla({
  establishmentId,
  competitionId,
  sport,
  canRead,
}: {
  establishmentId: string;
  competitionId: string;
  sport: Sport;
  canRead: boolean;
}) {
  const preset = sportPreset(sport.code);
  const query = useQuery({
    queryKey: eventosKeys.standings(establishmentId, competitionId),
    queryFn: () => fetchStandings(establishmentId, competitionId),
    enabled: canRead,
    retry: shouldRetry,
  });

  if (!canRead) {
    return (
      <p className="content-empty">
        Necesitas el permiso de eventos de la sede para ver la tabla de esta
        competencia. Los jugadores pueden consultarla en la vitrina pública.
      </p>
    );
  }

  if (query.isPending) return <p className="content-empty">Calculando la tabla…</p>;
  if (query.isError) return <Alert error={query.error} />;

  const rows = query.data?.rows ?? [];

  if (rows.length === 0) {
    return <p className="content-empty">La tabla se llena cuando haya resultados.</p>;
  }

  return (
    <div>
      <div className="content-actions evento-table-actions">
        <button
          type="button"
          className="button button-ghost button-compact"
          onClick={() => void query.refetch()}
          disabled={query.isFetching}
        >
          {query.isFetching ? 'Actualizando…' : 'Refrescar tabla'}
        </button>
      </div>
      <div className="content-table-wrap">
      <table className="content-table" aria-label="Tabla de posiciones">
        <thead>
          <tr>
            <th scope="col">#</th>
            <th scope="col">Competidor</th>
            <th scope="col">PJ</th>
            <th scope="col">G</th>
            <th scope="col">E</th>
            <th scope="col">P</th>
            <th scope="col">Pts</th>
            {preset.score === 'goals' ? (
              <>
                <th scope="col">GF</th>
                <th scope="col">GC</th>
                <th scope="col">DG</th>
                <th scope="col">TA</th>
                <th scope="col">TR</th>
              </>
            ) : (
              <>
                <th scope="col">SF</th>
                <th scope="col">SC</th>
                <th scope="col">DS</th>
                <th scope="col">GF</th>
                <th scope="col">GC</th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.registrationId}>
              <td>{row.position}</td>
              <td>
                <strong>{row.competitorName}</strong>
              </td>
              <td>{row.played}</td>
              <td>{row.won}</td>
              <td>{row.drawn}</td>
              <td>{row.lost}</td>
              <td>{row.points ?? '—'}</td>
              {preset.score === 'goals' ? (
                <>
                  <td>{row.goalsFor ?? '—'}</td>
                  <td>{row.goalsAgainst ?? '—'}</td>
                  <td>{row.goalDifference ?? '—'}</td>
                  <td>{row.yellowCards ?? '—'}</td>
                  <td>{row.redCards ?? '—'}</td>
                </>
              ) : (
                <>
                  <td>{row.setsFor ?? '—'}</td>
                  <td>{row.setsAgainst ?? '—'}</td>
                  <td>{row.setDifference ?? '—'}</td>
                  <td>{row.gamesFor ?? '—'}</td>
                  <td>{row.gamesAgainst ?? '—'}</td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </div>
  );
}
