# SonarQube Cloud — repo cliente

## Requisitos en GitHub (repo `Global-sportt/cliente`)

1. **Secrets and variables → Actions**
   - Secreto: `SONAR_TOKEN` (token de SonarCloud; puede ser el mismo que la API).
   - Variable: `SONAR_ENABLED` = `true` (sin comillas en la UI).

Mientras `SONAR_ENABLED` no sea `true`, el workflow **SonarCloud** se omite.

## Proyecto en SonarCloud

- **Organization:** `global-sportt`
- **Project key:** `Global-sportt_cliente` (debe coincidir con `sonar-project.properties`)

## Obligatorio: un solo método de análisis

El workflow usa **CI (GitHub Actions)**. No puede coexistir con **Automatic Analysis**.

Si el scan falla con:

```text
ERROR You are running CI analysis while Automatic Analysis is enabled.
```

1. Abre [SonarCloud](https://sonarcloud.io) → proyecto **Global Sport Cliente** (`Global-sportt_cliente`).
2. **Project Settings** → **Administration** → **Analysis Method**.
3. **Automatic Analysis → OFF** (análisis por CI).
4. Re-ejecuta el workflow **SonarCloud** en el PR.

> Hace falta ser **administrador del proyecto** en SonarCloud (no solo de la org).

## Checks en el PR

| Check | Origen |
|--------|--------|
| **SonarCloud / SonarCloud** | Workflow `.github/workflows/sonarcloud.yml` |
| **SonarCloud Code Analysis** | App de Sonar (decoración / antes: automático) |

Con CI activo y automático apagado, el análisis fiable es el del **workflow** (typecheck + Vitest + scanner).

## Cobertura

- Local: `npm run test:coverage` → `coverage/lcov.info`
- CI: mismo comando en `sonarcloud.yml` antes del scan.
- Sonar: `sonar.javascript.lcov.reportPaths=./coverage/lcov.info` en `sonar-project.properties`.

Sonar **no** ejecuta los tests; solo importa el LCOV generado en el job. El quality gate *Coverage on New Code* solo cubre líneas de `src/` presentes en ese informe (añade `*.test.ts` junto al código que muevas).

## Cobertura en GitHub vs SonarCloud

GitHub **no** muestra un porcentaje de cobertura propio (no hay reporte tipo Codecov en el diff). Lo que ves en el PR es el check **SonarCloud Code Analysis**, que resume el **quality gate** del último análisis enlazado al commit.

- **0 % Coverage on New Code** con el workflow verde suele significar: el LCOV llegó, pero las **líneas nuevas del PR** (p. ej. `client.ts`, módulos Axios) **no están ejecutadas** en Vitest.
- Si el job **SonarCloud / SonarCloud** falla o se omitió, el check de la app puede reflejar un análisis **sin** LCOV (o automático antiguo) → también 0 %.

Confirma en SonarCloud → el análisis del commit del PR → pestaña **Coverage** (debe haber % global > 0 tras `test:coverage`). El gate mide solo **código nuevo** respecto a `develop`.