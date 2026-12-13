import { Link } from 'react-router-dom';

interface EmptyCatalogProps {
  mode: 'catalog' | 'city' | 'sport';
  name: string;
  clearPath: string;
}

/** Resultado vacío de una página de ciudad/deporte: 404 sin indexar. */
export function EmptyCatalog({ mode, name, clearPath }: EmptyCatalogProps) {
  const heading =
    mode === 'city'
      ? `No encontramos sedes en ${name}`
      : mode === 'sport'
        ? `No encontramos canchas de ${name}`
        : 'No encontramos sedes con esos filtros';

  return (
    <section className="geo-empty" role="status">
      <p className="eyebrow">404 · Sin resultados</p>
      <h2>{heading}</h2>
      <p>
        Todavía no hay sedes activas que coincidan. Prueba con otra ciudad,
        otro deporte o consulta el catálogo completo.
      </p>
      <div className="geo-empty-actions">
        <Link className="button button-primary" to="/sedes">
          Ver todas las sedes
        </Link>
        {clearPath !== '/sedes' && (
          <Link className="button button-ghost" to={clearPath}>
            Quitar filtros
          </Link>
        )}
      </div>
    </section>
  );
}
