# Cobertura

## Dónde vive cada gate

| Gate | Dónde | Qué mide |
| --- | --- | --- |
| Umbral global y por carpeta | `vite.config.ts` (`test.coverage.thresholds`) | Cobertura de **todo** `src` en cada `npm run coverage:sonar` |
| Código nuevo ≥ 80% | SonarCloud (quality gate de organización) | Solo líneas nuevas/modificadas del PR |
| Cobertura global | Vitest (local y en el job existente de Sonar) | Umbral absoluto; el ratchet es manual |

No hay workflow de CI nuevo. `npm run coverage:sonar` corre dentro del job que
ya existe (`.github/workflows/sonarcloud.yml`): Vitest aplica los umbrales y
falla el step si no se cumplen. Sonar **no** tiene condición de cobertura
global; su quality gate es de organización y no se versiona en el repo. Poner
una condición global ahora (con la cobertura histórica de ~42.8%) bloquearía
todos los PRs. Cuando la cobertura global llegue a 80%, se agrega esa condición
en Sonar a nivel de organización, sin tocar el CI.

## Política de ratchet

La cobertura global solo sube; nunca se baja. Escalones acordados:

| Escalón | Estado |
| --- | --- |
| 60% | superado |
| 65% | superado |
| 70% | superado |
| 75% | superado |
| 80–85% | superado (88.2% al cierre de este cambio) |

Al cerrar este cambio la cobertura global es **88.2%** y los umbrales quedan en
Vitest al nivel alcanzado (global 88 líneas / 81 ramas / 79 funciones). El
ratchet es manual: cuando una mejora eleve la cobertura, se suben los números
de `vite.config.ts` en el mismo PR; nunca se bajan para destrabar un cambio.
El siguiente paso es acercar los umbrales a 90% global a medida que se cierren
huecos de markup, sin perseguir 100% en iconos, tipos ni mocks.

## Módulos críticos

| Carpeta | Meta | Umbral actual |
| --- | --- | --- |
| `src/api` | 90–95% | 90% líneas, 89% ramas |
| `src/dashboard` | 90–95% | 95% líneas, 90% ramas |
| `src/lib` | 85%+ | 94% líneas, 86% ramas |
| `src/auth` | 70%+ | 87% líneas, 93% ramas |
| `src/pages` | 55%+ | 87% líneas, 74% ramas |
| `src/components` | 55%+ | 87% líneas, 85% ramas |

Los invariantes de dinero, reservas y permisos se prueban al 100% de **casos de
comportamiento**, no de líneas: centavos (`10050` → `100,50`), canceladas que no
suman, filtros combinados, solapes de eventos y permisos por rol.

## Cómo se sube el ratchet

1. `npm run coverage:sonar` mide, aplica los umbrales y muestra el porcentaje.
2. Si la cobertura subió, subir los números de `test.coverage.thresholds` en
   `vite.config.ts` en el mismo PR.
3. Nunca bajar un umbral para destrabar un cambio: si un test nuevo no alcanza,
   se completa o se justifica el hueco en la revisión.

## Qué se excluye y por qué

- Tests y archivos `*.test.*` / `*.spec.*`.
- `src/main.tsx` (bootstrap de React) y `src/vite-env.d.ts` (tipos).
- CSS y assets.

No se excluyen páginas, componentes ni `src/mocks/ownerEventsStore.ts`: ese
store ejecuta lógica real de la app (eventos de agenda) y se mide.
