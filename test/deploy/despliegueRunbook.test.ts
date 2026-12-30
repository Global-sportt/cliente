// @ts-nocheck -- prueba de Node sin @types/node en el tsconfig del cliente.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const repoRoot = process.cwd();
const docsPath = path.join(repoRoot, 'docs/despliegue-dev-portal.md');
const runbook = fs.readFileSync(docsPath, 'utf8');
const tempDirs: string[] = [];

const oldSha = '1'.repeat(40);
const oldImage = `sha256:${'a'.repeat(64)}`;
const wrongImage = `sha256:${'b'.repeat(64)}`;
const oldHtml = `<!doctype html><html><head><meta name="deploy-sha" content="${oldSha}"></head><body><div id="root"></div></body></html>`;

function extractBashBlock(marker: string) {
  const markerIndex = runbook.indexOf(marker);
  if (markerIndex === -1) {
    throw new Error(`No se encontró el marcador del runbook: ${marker}`);
  }
  const match = runbook.slice(markerIndex).match(/```bash\n([\s\S]*?)\n```/);
  if (!match) {
    throw new Error(`No se encontró el bloque bash tras: ${marker}`);
  }
  return match[1];
}

const finalCheckBlock = extractBashBlock('**5. Salud con el lock aún abierto.**');

const fakeDockerSource = `import fs from 'node:fs';

const config = JSON.parse(fs.readFileSync(process.env.FAKE_RUNBOOK_CONFIG, 'utf8'));
const counterPath = process.env.FAKE_RUNBOOK_COUNTER;
const counter = fs.existsSync(counterPath)
  ? JSON.parse(fs.readFileSync(counterPath, 'utf8'))
  : {};
const nextEntry = (kind, sequence, fallback) => {
  const index = counter[kind] ?? 0;
  counter[kind] = index + 1;
  fs.writeFileSync(counterPath, JSON.stringify(counter));
  if (!Array.isArray(sequence) || sequence.length === 0) return fallback;
  return sequence[Math.min(index, sequence.length - 1)];
};
const emit = (entry) => {
  if (!entry) return 1;
  if (entry.output) process.stdout.write(entry.output);
  return entry.status ?? 0;
};

const args = process.argv.slice(2);
if (args[0] === 'compose' && args.includes('ps')) {
  process.exit(emit(nextEntry('ps', config.ps, config.psDefault)));
}
if (args[0] === 'image' && args[1] === 'inspect') {
  process.exit(
    emit(nextEntry('canonical', config.canonical, config.canonicalDefault)),
  );
}
if (args[0] === 'inspect') {
  const format = args[2];
  const id = args[3];
  const container = (config.containers ?? {})[id];
  if (!container || container.inspect_error) process.exit(1);
  if (format.includes('State.Running')) {
    process.stdout.write(container.running ?? 'false');
  } else if (format.includes('.Image')) {
    process.stdout.write(container.image ?? '');
  } else if (format.includes('State.Health')) {
    if (container.health !== undefined) process.stdout.write(container.health);
  } else {
    process.exit(1);
  }
  process.exit(0);
}
process.exit(1);
`;

const fakeCurlSource = `import fs from 'node:fs';

const config = JSON.parse(fs.readFileSync(process.env.FAKE_RUNBOOK_CONFIG, 'utf8'));
const counterPath = process.env.FAKE_RUNBOOK_COUNTER;
const counter = fs.existsSync(counterPath)
  ? JSON.parse(fs.readFileSync(counterPath, 'utf8'))
  : {};
const index = counter.curl ?? 0;
counter.curl = index + 1;
fs.writeFileSync(counterPath, JSON.stringify(counter));
const sequence = Array.isArray(config.curl) && config.curl.length > 0
  ? config.curl
  : null;
const entry = sequence
  ? sequence[Math.min(index, sequence.length - 1)]
  : config.curlDefault ?? { status: 1 };
if (entry.output) process.stdout.write(entry.output);
process.exit(entry.status ?? 0);
`;

function runFinalCheck(config: Record<string, unknown>) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cliente-runbook-'));
  tempDirs.push(root);
  const binDir = path.join(root, 'bin');
  const workDir = path.join(root, 'deploy');
  fs.mkdirSync(binDir, { recursive: true });
  fs.mkdirSync(workDir, { recursive: true });

  const quotedNode = `"${process.execPath.replaceAll('"', '\\"')}"`;
  const fakeDocker = path.join(root, 'fake-docker.mjs');
  const fakeCurl = path.join(root, 'fake-curl.mjs');
  fs.writeFileSync(fakeDocker, fakeDockerSource);
  fs.writeFileSync(fakeCurl, fakeCurlSource);
  fs.writeFileSync(
    path.join(binDir, 'docker'),
    `#!/bin/sh\nexec ${quotedNode} "${fakeDocker}" "$@"\n`,
    { mode: 0o755 },
  );
  fs.writeFileSync(
    path.join(binDir, 'curl'),
    `#!/bin/sh\nexec ${quotedNode} "${fakeCurl}" "$@"\n`,
    { mode: 0o755 },
  );
  fs.writeFileSync(path.join(binDir, 'sleep'), '#!/bin/sh\nexit 0\n', {
    mode: 0o755,
  });

  const configPath = path.join(root, 'config.json');
  const counterPath = path.join(root, 'counter.json');
  fs.writeFileSync(configPath, JSON.stringify(config, null, 2));

  const scriptPath = path.join(root, 'final-check.sh');
  fs.writeFileSync(
    scriptPath,
    `set -euo pipefail
cd "${workDir}"
exec 9>>.deploy-dev.lock
flock -n 9
OLD_IMAGE="${oldImage}"
SITE_IMAGE="portalproj-site:local"
OLD_SHA="${oldSha}"
SITE_URL="https://portal.example.test"
coincide_portal() {
  local html=$1
  if [ -n "$OLD_SHA" ]; then
    [[ "$html" == *"name=\\"deploy-sha\\" content=\\"$OLD_SHA\\""* ]]
  else
    [[ "$html" == *'id="root"'* && "$html" != *'deploy-sha'* ]]
  fi
}
${finalCheckBlock}
echo "AFTER_BLOCK"
if [ -e /proc/self/fd/9 ]; then
  echo "FD9_OPEN"
else
  echo "FD9_CLOSED"
fi
`,
    { mode: 0o755 },
  );

  const result = spawnSync('bash', [scriptPath], {
    encoding: 'utf8',
    env: {
      ...process.env,
      PATH: `${binDir}:${process.env.PATH ?? ''}`,
      HOME: root,
      FAKE_RUNBOOK_CONFIG: configPath,
      FAKE_RUNBOOK_COUNTER: counterPath,
    },
  });
  const counter = fs.existsSync(counterPath)
    ? JSON.parse(fs.readFileSync(counterPath, 'utf8'))
    : {};
  return { result, counter };
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('runbook de reversión manual: verificación final', () => {
  it('reintenta hasta que site existe, está sano y tiene la imagen esperada', () => {
    const { result, counter } = runFinalCheck({
      ps: [
        { status: 1 },
        { status: 0, output: '' },
        { status: 0, output: 'aaaaaaaaaaaa\n' },
        { status: 0, output: 'bbbbbbbbbbbb\n' },
        { status: 0, output: 'cccccccccccc\n' },
      ],
      containers: {
        aaaaaaaaaaaa: { running: 'false', image: oldImage, health: 'healthy' },
        bbbbbbbbbbbb: { running: 'true', image: wrongImage, health: 'healthy' },
        cccccccccccc: { running: 'true', image: oldImage, health: 'healthy' },
      },
      canonicalDefault: { status: 0, output: oldImage },
      curlDefault: { status: 0, output: oldHtml },
    });

    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain('Verificación final correcta');
    expect(result.stdout).toContain('AFTER_BLOCK');
    expect(result.stdout).toContain('FD9_OPEN');
    expect(counter.ps).toBe(5);
  });

  it('si la verificación final falla, no cierra la shell ni libera el lock', () => {
    const scenarios = [
      {
        label: 'docker compose ps falla siempre',
        config: {
          psDefault: { status: 1 },
          canonicalDefault: { status: 0, output: oldImage },
          curlDefault: { status: 0, output: oldHtml },
        },
        expectedStderr: 'Verificación final fallida',
        expectedPsCalls: 20,
      },
      {
        label: 'site nunca aparece',
        config: {
          psDefault: { status: 0, output: '' },
          canonicalDefault: { status: 0, output: oldImage },
          curlDefault: { status: 0, output: oldHtml },
        },
        expectedStderr: 'Verificación final fallida',
        expectedPsCalls: 20,
      },
      {
        label: 'la etiqueta canónica no coincide',
        config: {
          psDefault: { status: 0, output: 'cccccccccccc\n' },
          containers: {
            cccccccccccc: { running: 'true', image: oldImage, health: 'healthy' },
          },
          canonicalDefault: { status: 0, output: wrongImage },
          curlDefault: { status: 0, output: oldHtml },
        },
        expectedStderr: 'Etiqueta canónica incorrecta',
        expectedPsCalls: 0,
      },
    ];

    for (const scenario of scenarios) {
      const { result, counter } = runFinalCheck(scenario.config);
      expect(result.status, `${scenario.label}: ${result.stderr}`).toBe(0);
      expect(result.stdout, scenario.label).toContain('AFTER_BLOCK');
      expect(result.stdout, scenario.label).toContain('FD9_OPEN');
      expect(result.stderr, scenario.label).toContain(scenario.expectedStderr);
      expect(result.stderr, scenario.label).toContain(
        'conserva esta shell abierta',
      );
      expect(counter.ps ?? 0, scenario.label).toBe(scenario.expectedPsCalls);
    }
  });
});
