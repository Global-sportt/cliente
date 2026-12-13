/**
 * Comprobación reproducible del bundle: el flujo de pago simulado no puede
 * viajar en producción.
 *
 * `src/mocks/paymentFlowMock.ts` es el único módulo con el store en memoria, la
 * reserva demo (`MOCK-DEMO`), sus UUIDs fijos y los seeds. El código de
 * producción solo lo alcanza por `import()` dentro de `import.meta.env.DEV`
 * (ver `src/mocks/paymentFlow.ts` y `src/main.tsx`), así que tras compilar no
 * debe quedar ni una huella. Este script falla el build si alguna aparece.
 *
 * Uso: `npm run check:dist` (lo invoca `npm run build` después de `vite build`).
 * No relaja ningún umbral: añade uno nuevo, y sale con código 1 ante la primera
 * huella encontrada.
 */
import { readdir, readFile } from 'node:fs/promises';
import { extname, join, relative, resolve } from 'node:path';

const DIST_DIR = resolve(process.cwd(), 'dist');
const TEXT_EXTENSIONS = new Set(['.js', '.mjs', '.css', '.html', '.json', '.xml', '.txt', '.map']);

/**
 * Literales que solo existen en `src/mocks/paymentFlowMock.ts` (store, seeds y
 * datos demo). `$` los marca como huella del módulo, no como texto genérico.
 *
 * Nota: los UUIDs `…0002` (sede) y `…0010` (cancha) pertenecen a
 * `src/auth/routePreview.ts` y ya viajaban antes de aislar el mock; por eso la
 * comprobación usa los UUIDs exclusivos del flujo simulado (`…0020`, `…0088`).
 */
const FORBIDDEN = [
  { needle: 'MOCK-DEMO', why: 'código público de la reserva sembrada' },
  { needle: 'mock-demo-', why: 'id estable de la reserva demo por sede' },
  { needle: '00000000-0000-4000-8000-000000000088', why: 'id de la reserva demo' },
  { needle: '00000000-0000-4000-8000-000000000020', why: 'id del jugador demo' },
  { needle: 'jugador.demo@example.test', why: 'correo del jugador demo' },
  { needle: 'MOCK-REF-', why: 'referencia de cobro simulada' },
  { needle: 'DEMO-LLAVE-0001', why: 'llave de transferencia simulada' },
  { needle: 'mock_session', why: 'sesión de checkout simulada' },
  { needle: '[mock]', why: 'traza de consola del mock' },
  { needle: 'Sede demo', why: 'texto del recordatorio simulado' },
];

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await walk(full)));
      continue;
    }
    if (TEXT_EXTENSIONS.has(extname(entry.name))) files.push(full);
  }
  return files.sort();
}

function lineOf(text, index) {
  return text.slice(0, index).split('\n').length;
}

const files = await walk(DIST_DIR);
if (files.length === 0) {
  console.error('[check-dist] dist/ está vacío: ejecuta `npm run build` antes.');
  process.exit(1);
}

const hits = [];
for (const file of files) {
  const text = await readFile(file, 'utf8');
  for (const { needle, why } of FORBIDDEN) {
    const index = text.indexOf(needle);
    if (index === -1) continue;
    hits.push({ file: relative(process.cwd(), file), line: lineOf(text, index), needle, why });
  }
}

if (hits.length > 0) {
  console.error('[check-dist] el flujo de pago simulado llegó al bundle de producción:');
  for (const hit of hits) {
    console.error(`  - ${hit.file}:${hit.line} contiene «${hit.needle}» (${hit.why})`);
  }
  console.error(
    '[check-dist] importa `paymentFlowMock` solo por `import()` dentro de `import.meta.env.DEV`.',
  );
  process.exit(1);
}

console.log(
  `[check-dist] ${files.length} archivos revisados: sin huellas del flujo de pago simulado (${FORBIDDEN.length} literales).`,
);
