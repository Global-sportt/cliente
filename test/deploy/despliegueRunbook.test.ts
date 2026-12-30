// @ts-nocheck -- prueba de Node sin @types/node en el tsconfig del cliente.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const repoRoot = process.cwd();
const docsPath = path.join(repoRoot, 'docs/despliegue-dev-portal.md');
const runbook = fs.readFileSync(docsPath, 'utf8');
const tempDirs: string[] = [];

const oldSha = '1'.repeat(40);
const newSha = '2'.repeat(40);
const oldImage = `sha256:${'a'.repeat(64)}`;
const wrongImage = `sha256:${'b'.repeat(64)}`;
const oldHtml = `<!doctype html><html><head><meta name="deploy-sha" content="${oldSha}"></head><body><div id="root"></div></body></html>`;
const wrongHtml = oldHtml.replace(oldSha, newSha);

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

const step4Block = extractBashBlock('**4. Imagen y etiqueta canónica.**');
const finalCheckBlock = extractBashBlock('**5. Salud con el lock aún abierto.**');

const fakeDockerSource = `import fs from 'node:fs';

const config = JSON.parse(fs.readFileSync(process.env.FAKE_RUNBOOK_CONFIG, 'utf8'));
const counterPath = process.env.FAKE_RUNBOOK_COUNTER;
const recordCall = (kind, args) => {
  const state = fs.existsSync(counterPath)
    ? JSON.parse(fs.readFileSync(counterPath, 'utf8'))
    : {};
  state.calls = Array.isArray(state.calls) ? state.calls : [];
  state.calls.push({ kind, args });
  fs.writeFileSync(counterPath, JSON.stringify(state));
};
const nextEntry = (kind, sequence, fallback) => {
  const state = fs.existsSync(counterPath)
    ? JSON.parse(fs.readFileSync(counterPath, 'utf8'))
    : {};
  const index = state[kind] ?? 0;
  state[kind] = index + 1;
  fs.writeFileSync(counterPath, JSON.stringify(state));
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
  recordCall('ps', args);
  process.exit(emit(nextEntry('ps', config.ps, config.psDefault)));
}
if (args[0] === 'compose' && args.includes('config')) {
  recordCall('config', args);
  process.stdout.write(
    config.composeConfig ??
      JSON.stringify({
        name: 'portalproj',
        services: { site: { image: 'portalproj-site:local' } },
      }),
  );
  process.exit(0);
}
if (args[0] === 'compose' && args.includes('up')) {
  recordCall('up', args);
  process.exit(
    emit(nextEntry('up', config.up, config.upDefault ?? { status: 0 })),
  );
}
if (args[0] === 'tag') {
  recordCall('tag', args);
  process.exit(
    emit(nextEntry('tag', config.tag, config.tagDefault ?? { status: 0 })),
  );
}
if (args[0] === 'image' && args[1] === 'inspect') {
  recordCall('canonical', args);
  process.exit(
    emit(nextEntry('canonical', config.canonical, config.canonicalDefault)),
  );
}
if (args[0] === 'inspect') {
  recordCall('inspect', args);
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

interface FixtureOptions {
  realCurl?: boolean;
  seqOne?: boolean;
  env?: Record<string, string>;
}

interface Fixture {
  root: string;
  binDir: string;
  workDir: string;
  configPath: string;
  counterPath: string;
}

function setupFixture(
  config: Record<string, unknown>,
  options: FixtureOptions = {},
): Fixture {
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
  if (!options.realCurl) {
    fs.writeFileSync(
      path.join(binDir, 'curl'),
      `#!/bin/sh\nexec ${quotedNode} "${fakeCurl}" "$@"\n`,
      { mode: 0o755 },
    );
  }
  fs.writeFileSync(path.join(binDir, 'sleep'), '#!/bin/sh\nexit 0\n', {
    mode: 0o755,
  });
  if (options.seqOne) {
    fs.writeFileSync(path.join(binDir, 'seq'), '#!/bin/sh\necho 1\n', {
      mode: 0o755,
    });
  }

  const configPath = path.join(root, 'config.json');
  const counterPath = path.join(root, 'counter.json');
  fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
  return { root, binDir, workDir, configPath, counterPath };
}

function fixtureEnv(
  fixture: Fixture,
  options: FixtureOptions = {},
): NodeJS.ProcessEnv {
  return {
    ...process.env,
    PATH: `${fixture.binDir}:${process.env.PATH ?? ''}`,
    HOME: fixture.root,
    FAKE_RUNBOOK_CONFIG: fixture.configPath,
    FAKE_RUNBOOK_COUNTER: fixture.counterPath,
    ...(options.env ?? {}),
  };
}

function readCounter(fixture: Fixture) {
  return fs.existsSync(fixture.counterPath)
    ? JSON.parse(fs.readFileSync(fixture.counterPath, 'utf8'))
    : {};
}

const lockCheckScript = `if [ -e /proc/self/fd/9 ]; then
  echo "FD9_OPEN"
else
  echo "FD9_CLOSED"
fi
if flock -n .deploy-dev.lock -c true 2>/dev/null; then
  echo "LOCK_FREE"
else
  echo "LOCK_HELD"
fi
`;

function buildFinalCheckFixture(
  config: Record<string, unknown>,
  options: FixtureOptions & { recuperacionOk?: number; siteUrl?: string } = {},
) {
  const fixture = setupFixture(config, options);
  const scriptPath = path.join(fixture.root, 'final-check.sh');
  fs.writeFileSync(
    scriptPath,
    `set -euo pipefail
cd "${fixture.workDir}"
exec 9>>.deploy-dev.lock
flock -n 9
OLD_IMAGE="${oldImage}"
SITE_IMAGE="portalproj-site:local"
OLD_SHA="${oldSha}"
SITE_URL="${options.siteUrl ?? 'https://portal.example.test'}"
RECUPERACION_OK="${options.recuperacionOk ?? 1}"
coincide_portal() {
  local html=$1
  if [ -n "$OLD_SHA" ]; then
    [[ "$html" == *'name="deploy-sha" content="'"$OLD_SHA"'"'* ]]
  else
    [[ "$html" == *'id="root"'* && "$html" != *'deploy-sha'* ]]
  fi
}
${finalCheckBlock}
echo "AFTER_BLOCK"
${lockCheckScript}`,
    { mode: 0o755 },
  );
  return { fixture, scriptPath };
}

function runFinalCheck(
  config: Record<string, unknown>,
  options: FixtureOptions & { recuperacionOk?: number; siteUrl?: string } = {},
) {
  const { fixture, scriptPath } = buildFinalCheckFixture(config, options);
  const result = spawnSync('bash', [scriptPath], {
    encoding: 'utf8',
    env: fixtureEnv(fixture, options),
  });
  return { result, counter: readCounter(fixture) };
}

async function runFinalCheckAsync(
  config: Record<string, unknown>,
  options: FixtureOptions & {
    recuperacionOk?: number;
    siteUrl?: string;
    killTimeoutMs?: number;
  } = {},
) {
  const { fixture, scriptPath } = buildFinalCheckFixture(config, options);
  const result = await new Promise<{
    status: number | null;
    signal: string | null;
    stdout: string;
    stderr: string;
    killed: boolean;
  }>((resolve) => {
    const child = spawn('bash', [scriptPath], {
      env: fixtureEnv(fixture, options),
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    let killed = false;
    child.stdout.on('data', (chunk) => {
      stdout += String(chunk);
    });
    child.stderr.on('data', (chunk) => {
      stderr += String(chunk);
    });
    const timer = setTimeout(() => {
      killed = true;
      child.kill('SIGKILL');
    }, options.killTimeoutMs ?? 5000);
    child.on('close', (status, signal) => {
      clearTimeout(timer);
      resolve({ status, signal, stdout, stderr, killed });
    });
  });
  return { result, counter: readCounter(fixture) };
}

function runStep4(config: Record<string, unknown>) {
  const fixture = setupFixture(config);
  const scriptPath = path.join(fixture.root, 'step4.sh');
  fs.writeFileSync(
    scriptPath,
    `set -euo pipefail
cd "${fixture.workDir}"
exec 9>>.deploy-dev.lock
flock -n 9
OLD_IMAGE="${oldImage}"
SITE_URL="https://portal.example.test"
${step4Block}
echo "AFTER_STEP4 RECUPERACION_OK=\${RECUPERACION_OK:-unset}"
${lockCheckScript}`,
    { mode: 0o755 },
  );
  const result = spawnSync('bash', [scriptPath], {
    encoding: 'utf8',
    env: fixtureEnv(fixture),
  });
  return {
    result,
    counter: readCounter(fixture),
    deployDir: fixture.workDir,
  };
}

async function startServer(
  handler: (req: http.IncomingMessage, res: http.ServerResponse) => void,
) {
  const server = http.createServer(handler);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  return {
    server,
    url: `http://127.0.0.1:${port}/`,
    async stop() {
      server.closeAllConnections?.();
      await new Promise((resolve) => server.close(() => resolve()));
    },
  };
}

async function closedLocalUrl() {
  const server = http.createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  await new Promise((resolve) => server.close(() => resolve()));
  return `http://127.0.0.1:${port}/`;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

const healthySiteConfig = {
  psDefault: { status: 0, output: 'cccccccccccc\n' },
  containers: {
    cccccccccccc: { running: 'true', image: oldImage, health: 'healthy' },
  },
  canonicalDefault: { status: 0, output: oldImage },
};

describe('runbook de reversión manual: paso 4', () => {
  it('recupera site y marca RECUPERACION_OK solo cuando todo termina bien', () => {
    const { result, counter, deployDir } = runStep4({
      psDefault: { status: 0, output: '' },
      canonicalDefault: { status: 0, output: oldImage },
    });

    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain('AFTER_STEP4 RECUPERACION_OK=1');
    expect(result.stdout).toContain('FD9_OPEN');
    expect(result.stdout).toContain('LOCK_HELD');
    expect(result.stderr).not.toContain('Falló la recuperación');
    expect(counter.up).toBe(1);
    const calls = counter.calls ?? [];
    expect(
      calls
        .filter((call) => call.kind === 'tag')
        .map((call) => call.args),
    ).toEqual([
      ['tag', oldImage, 'portalproj-site:local'],
      ['tag', oldImage, 'portal-dev-site:rollback-manual'],
    ]);
    expect(
      calls
        .filter((call) => call.kind === 'up')
        .map((call) => call.args),
    ).toEqual([
      [
        'compose',
        '-f',
        'docker-compose.yml',
        '-f',
        '.portal-compose-rollback.yml',
        'up',
        '-d',
        '--no-build',
        '--no-deps',
        '--pull',
        'never',
        '--force-recreate',
        'site',
      ],
    ]);
    expect(fs.existsSync(path.join(deployDir, '.portal-compose-rollback.yml'))).toBe(
      false,
    );
  });

  it.each([
    {
      label: 'docker compose ps falla',
      config: {
        psDefault: { status: 1 },
        canonicalDefault: { status: 0, output: oldImage },
      },
      expectedStderr: 'No se pudo listar el servicio site',
    },
    {
      label: 'hay varios contenedores site',
      config: {
        psDefault: { status: 0, output: 'aaaaaaaaaaaa\nbbbbbbbbbbbb\n' },
        canonicalDefault: { status: 0, output: oldImage },
      },
      expectedStderr: 'Hay varios contenedores site',
    },
    {
      label: 'falla docker tag',
      config: {
        psDefault: { status: 0, output: '' },
        tagDefault: { status: 1 },
        canonicalDefault: { status: 0, output: oldImage },
      },
      expectedStderr: 'Falló la recuperación del paso 4',
    },
    {
      label: 'falla docker compose up',
      config: {
        psDefault: { status: 0, output: '' },
        upDefault: { status: 1 },
        canonicalDefault: { status: 0, output: oldImage },
      },
      expectedStderr: 'Falló la recuperación del paso 4',
    },
  ])(
    'si falla la recuperación ($label), conserva shell y lock abiertos',
    ({ config, expectedStderr }) => {
      const { result, deployDir } = runStep4(config);

      expect(result.status, result.stderr).toBe(0);
      expect(result.stdout).toContain('AFTER_STEP4 RECUPERACION_OK=0');
      expect(result.stdout).toContain('FD9_OPEN');
      expect(result.stdout).toContain('LOCK_HELD');
      expect(result.stderr).toContain(expectedStderr);
      expect(result.stderr).toContain('Falló la recuperación del paso 4');
      expect(
        fs.existsSync(path.join(deployDir, '.portal-compose-rollback.yml')),
      ).toBe(false);
    },
  );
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
    expect(result.stdout).toContain('LOCK_HELD');
    expect(result.stdout).not.toContain('LOCK_FREE');
    expect(counter.ps).toBe(5);
  });

  it('no ejecuta la verificación final si el paso 4 no terminó con éxito', () => {
    const { result, counter } = runFinalCheck(healthySiteConfig, {
      recuperacionOk: 0,
      siteUrl: 'https://portal.example.test',
    });

    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain('AFTER_BLOCK');
    expect(result.stdout).toContain('FD9_OPEN');
    expect(result.stdout).toContain('LOCK_HELD');
    expect(result.stdout).not.toContain('Verificación final correcta');
    expect(result.stderr).toContain('El paso 4 no terminó con éxito');
    expect(result.stderr).toContain('Conserva esta shell y el descriptor');
    expect(counter.ps ?? 0).toBe(0);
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
          ...healthySiteConfig,
          canonicalDefault: { status: 0, output: wrongImage },
          curlDefault: { status: 0, output: oldHtml },
        },
        expectedStderr: 'Etiqueta canónica incorrecta',
        expectedPsCalls: 0,
      },
      {
        label: 'HTTP 401 con el HTML esperado',
        config: {
          ...healthySiteConfig,
          curlDefault: { status: 22, output: oldHtml },
        },
        options: { seqOne: true },
        expectedStderr: 'Verificación final fallida',
        expectedPsCalls: 1,
      },
      {
        label: 'HTTP 403 con el HTML esperado',
        config: {
          ...healthySiteConfig,
          curlDefault: { status: 22, output: oldHtml },
        },
        options: { seqOne: true },
        expectedStderr: 'Verificación final fallida',
        expectedPsCalls: 1,
      },
      {
        label: 'error de red',
        config: {
          ...healthySiteConfig,
          curlDefault: { status: 7 },
        },
        options: { seqOne: true },
        expectedStderr: 'Verificación final fallida',
        expectedPsCalls: 1,
      },
      {
        label: 'timeout con HTML parcial que contiene la marca',
        config: {
          ...healthySiteConfig,
          curlDefault: {
            status: 28,
            output: `<!doctype html><html><head><meta name="deploy-sha" content="${oldSha}">`,
          },
        },
        options: { seqOne: true },
        expectedStderr: 'Verificación final fallida',
        expectedPsCalls: 1,
      },
      {
        label: 'SHA incorrecto en el HTML',
        config: {
          ...healthySiteConfig,
          curlDefault: { status: 0, output: wrongHtml },
        },
        options: { seqOne: true },
        expectedStderr: 'Verificación final fallida',
        expectedPsCalls: 1,
      },
    ];

    for (const scenario of scenarios) {
      const { result, counter } = runFinalCheck(
        scenario.config,
        scenario.options ?? {},
      );
      expect(result.status, `${scenario.label}: ${result.stderr}`).toBe(0);
      expect(result.stdout, scenario.label).toContain('AFTER_BLOCK');
      expect(result.stdout, scenario.label).toContain('FD9_OPEN');
      expect(result.stdout, scenario.label).toContain('LOCK_HELD');
      expect(result.stdout, scenario.label).not.toContain('LOCK_FREE');
      expect(result.stdout, scenario.label).not.toContain(
        'Verificación final correcta',
      );
      expect(result.stderr, scenario.label).toContain(scenario.expectedStderr);
      expect(result.stderr, scenario.label).toContain(
        'conserva esta shell abierta',
      );
      expect(counter.ps ?? 0, scenario.label).toBe(scenario.expectedPsCalls);
    }
  });

  it.each([401, 403])(
    'con curl real rechaza HTTP %i aunque el HTML contenga la marca y conserva el lock',
    async (statusCode) => {
      const server = await startServer((_req, res) => {
        res.writeHead(statusCode, { 'Content-Type': 'text/html' });
        res.end(oldHtml);
      });
      try {
        const { result, counter } = await runFinalCheckAsync(
          healthySiteConfig,
          {
            realCurl: true,
            seqOne: true,
            siteUrl: server.url,
            env: { DEPLOY_HTTP_TIMEOUT: '2' },
          },
        );
        expect(result.status, result.stderr).toBe(0);
        expect(result.stdout).toContain('AFTER_BLOCK');
        expect(result.stdout).toContain('FD9_OPEN');
        expect(result.stdout).toContain('LOCK_HELD');
        expect(result.stdout).not.toContain('Verificación final correcta');
        expect(result.stderr).toContain('Verificación final fallida');
        expect(result.stderr).toContain('conserva esta shell abierta');
        expect(counter.ps ?? 0).toBe(1);
      } finally {
        await server.stop();
      }
    },
  );

  it('con curl real rechaza un error de red y conserva el lock', async () => {
    const url = await closedLocalUrl();
    const { result, counter } = await runFinalCheckAsync(healthySiteConfig, {
      realCurl: true,
      seqOne: true,
      siteUrl: url,
      env: { DEPLOY_HTTP_TIMEOUT: '2' },
    });
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain('AFTER_BLOCK');
    expect(result.stdout).toContain('FD9_OPEN');
    expect(result.stdout).toContain('LOCK_HELD');
    expect(result.stdout).not.toContain('Verificación final correcta');
    expect(result.stderr).toContain('Verificación final fallida');
    expect(result.stderr).toContain('conserva esta shell abierta');
    expect(counter.ps ?? 0).toBe(1);
  });

  it('con curl real rechaza timeout con HTML parcial y conserva el lock', async () => {
    let requests = 0;
    const server = await startServer((_req, res) => {
      requests += 1;
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.write(oldHtml);
      // No se llama a end(): curl recibe la marca pero debe fallar por timeout.
    });
    try {
      const { result } = await runFinalCheckAsync(healthySiteConfig, {
        realCurl: true,
        seqOne: true,
        siteUrl: server.url,
        killTimeoutMs: 2500,
        env: { DEPLOY_HTTP_TIMEOUT: '0.25' },
      });
      expect(result.status, result.stderr).toBe(0);
      expect(result.killed).toBe(false);
      expect(requests).toBe(1);
      expect(result.stdout).toContain('AFTER_BLOCK');
      expect(result.stdout).toContain('FD9_OPEN');
      expect(result.stdout).toContain('LOCK_HELD');
      expect(result.stdout).not.toContain('Verificación final correcta');
      expect(result.stderr).toContain('Verificación final fallida');
      expect(result.stderr).toContain('conserva esta shell abierta');
    } finally {
      await server.stop();
    }
  });

  it('con curl real rechaza un deploy-sha incorrecto y conserva el lock', async () => {
    const server = await startServer((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(wrongHtml);
    });
    try {
      const { result } = await runFinalCheckAsync(healthySiteConfig, {
        realCurl: true,
        seqOne: true,
        siteUrl: server.url,
        env: { DEPLOY_HTTP_TIMEOUT: '2' },
      });
      expect(result.status, result.stderr).toBe(0);
      expect(result.stdout).toContain('AFTER_BLOCK');
      expect(result.stdout).toContain('FD9_OPEN');
      expect(result.stdout).toContain('LOCK_HELD');
      expect(result.stdout).not.toContain('Verificación final correcta');
      expect(result.stderr).toContain('Verificación final fallida');
    } finally {
      await server.stop();
    }
  });
});
