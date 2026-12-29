// @ts-nocheck -- prueba de Node sin @types/node en el tsconfig del cliente.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const repoRoot = process.cwd();
const scriptPath = path.join(repoRoot, 'scripts/deploy/deploy-dev-site.sh');
const fakeDocker = path.join(repoRoot, 'test/deploy/fake-docker.mjs');
const fakeCurl = path.join(repoRoot, 'test/deploy/fake-curl.mjs');
const tempDirs: string[] = [];

interface Fixture {
  root: string;
  deployDir: string;
  binDir: string;
  archive: string;
  oldSha: string;
  newSha: string;
  oldImage: string;
  oldHtml: string;
  newHtml: string;
  statePath: string;
}

interface FakeState {
  project: string;
  site_image_ref: string;
  container_id: string;
  container_image: string;
  container_running: boolean;
  health: string;
  tags: Record<string, string>;
  images: Record<string, { labels: Record<string, string>; html: string }>;
  log: Array<{ at: number; args: string[]; event?: string }>;
  up_without_no_deps?: boolean;
  [key: string]: unknown;
}

function setupFixture(
  overrides: Record<string, unknown> = {},
  options: { realCurl?: boolean } = {},
): Fixture {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cliente-deploy-'));
  tempDirs.push(root);
  const deployDir = path.join(root, 'deploy');
  const binDir = path.join(root, 'bin');
  fs.mkdirSync(path.join(deployDir, 'web', 'dist'), { recursive: true });
  fs.mkdirSync(binDir, { recursive: true });

  const oldSha = '1'.repeat(40);
  const newSha = '2'.repeat(40);
  const oldHtml = `<!doctype html><html><head><meta name="deploy-sha" content="${oldSha}"></head><body><div id="root"></div></body></html>`;
  const newHtml = `<!doctype html><html><head><meta name="deploy-sha" content="${newSha}"></head><body><div id="root"></div></body></html>`;

  fs.writeFileSync(
    path.join(deployDir, 'docker-compose.yml'),
    'name: portalproj\nservices:\n  site:\n    image: portalproj-site:local\n',
  );
  fs.writeFileSync(path.join(deployDir, 'web/dist/index.html'), oldHtml);

  const stage = path.join(root, 'stage');
  fs.mkdirSync(path.join(stage, 'dist'), { recursive: true });
  fs.writeFileSync(path.join(stage, 'dist/index.html'), newHtml);
  const archive = path.join(root, `web-${newSha}.tar.gz`);
  const tar = spawnSync('tar', ['-czf', archive, '-C', stage, 'dist'], {
    encoding: 'utf8',
  });
  expect(tar.status, tar.stderr).toBe(0);

  const quotedNode = `"${process.execPath.replaceAll('"', '\\"')}"`;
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

  fs.writeFileSync(path.join(deployDir, '.deploy-rollback-999'), 'ajeno\n');
  fs.writeFileSync(path.join(deployDir, '.deploy-rollback-otro'), 'no borrar\n');
  fs.writeFileSync(
    path.join(deployDir, '.shift-recovery-pair'),
    'sha256:aaa sha256:bbb ccc\n',
  );
  fs.mkdirSync(path.join(deployDir, '.dev-recovery'));
  fs.writeFileSync(
    path.join(deployDir, '.dev-recovery/site-hook'),
    '#!/bin/sh\nexit 99\n',
    { mode: 0o755 },
  );

  const oldImage = `sha256:${'a'.repeat(64)}`;
  const state: FakeState = {
    project: 'portalproj',
    site_image_ref: 'portalproj-site:local',
    container_id: 'a'.repeat(12),
    container_image: oldImage,
    container_running: true,
    health: 'healthy',
    tags: { 'portalproj-site:local': oldImage },
    images: { [oldImage]: { labels: {}, html: oldHtml } },
    log: [],
    deploy_path: deployDir,
    ...overrides,
  } as FakeState;
  const statePath = path.join(root, 'state.json');
  fs.writeFileSync(statePath, JSON.stringify(state, null, 2));

  return {
    root,
    deployDir,
    binDir,
    archive,
    oldSha,
    newSha,
    oldImage,
    oldHtml,
    newHtml,
    statePath,
  };
}

function deployEnv(fixture: Fixture, extra: Record<string, string> = {}) {
  return {
    ...process.env,
    PATH: `${fixture.binDir}:${process.env.PATH ?? ''}`,
    FAKE_STATE_DIR: fixture.root,
    DEPLOY_READINESS_ATTEMPTS: '2',
    DEPLOY_READINESS_INTERVAL: '0',
    ...extra,
  };
}

function runDeploy(
  fixture: Fixture,
  runId = 'run-100-1',
  env: Record<string, string> = {},
  siteUrl = 'https://portal.example.test',
) {
  return spawnSync(
    'bash',
    [
      scriptPath,
      fixture.deployDir,
      fixture.newSha,
      runId,
      'cash-v1',
      siteUrl,
      fixture.archive,
    ],
    {
      encoding: 'utf8',
      env: deployEnv(fixture, env),
    },
  );
}

function runDeployAsync(
  fixture: Fixture,
  runId = 'run-100-1',
  env: Record<string, string> = {},
  siteUrl = 'https://portal.example.test',
) {
  const child = spawn(
    'bash',
    [
      scriptPath,
      fixture.deployDir,
      fixture.newSha,
      runId,
      'cash-v1',
      siteUrl,
      fixture.archive,
    ],
    {
      env: deployEnv(fixture, env),
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (chunk) => {
    stdout += String(chunk);
  });
  child.stderr.on('data', (chunk) => {
    stderr += String(chunk);
  });
  const result = new Promise((resolve) =>
    child.on('close', (status, signal) => resolve({ status, signal, stdout, stderr })),
  );
  return { child, result };
}

function writeMvWrapper(fixture: Fixture, body: string) {
  const realMv = spawnSync('bash', ['-c', 'command -v mv'], {
    encoding: 'utf8',
  }).stdout.trim();
  const wrapper = path.join(fixture.binDir, 'mv');
  fs.writeFileSync(
    wrapper,
    `#!/bin/sh\nREAL_MV="${realMv}"\n${body}\n`,
    { mode: 0o755 },
  );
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

function readState(fixture: Fixture): FakeState {
  return JSON.parse(fs.readFileSync(fixture.statePath, 'utf8')) as FakeState;
}

function markerPath(fixture: Fixture, runId: string) {
  return path.join(fixture.deployDir, `.deploy-portal-site-${runId}`);
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForFile(file: string, timeoutMs = 5000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (fs.existsSync(file)) return;
    await sleep(25);
  }
  throw new Error(`No apareció ${file}`);
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('deploy-dev-site.sh', () => {
  it('despliega site con label cash-v1, conserva anterior y respeta ajenos', () => {
    const fixture = setupFixture();
    const result = runDeploy(fixture);

    expect(result.status, result.stderr).toBe(0);
    expect(fs.readFileSync(path.join(fixture.deployDir, 'web/dist/index.html'), 'utf8')).toBe(
      fixture.newHtml,
    );
    expect(
      fs.readFileSync(path.join(fixture.deployDir, 'web.dist.prev/index.html'), 'utf8'),
    ).toBe(fixture.oldHtml);

    const state = readState(fixture);
    expect(state.container_image).toMatch(/^sha256:[0-9a-f]{64}$/);
    expect(state.container_image).not.toBe(fixture.oldImage);
    const newImage = state.container_image;
    expect(state.tags['portalproj-site:local']).toBe(newImage);
    expect(state.tags['portalproj-site:previous']).toBe(fixture.oldImage);
    expect(
      state.images[newImage]?.labels['org.global-sportt.shift-contract'],
    ).toBe('cash-v1');
    expect(state.up_without_no_deps).toBeUndefined();

    const upCalls = state.log.filter((item) => item.event === 'up');
    expect(upCalls).toHaveLength(1);
    expect(upCalls[0].args).toEqual(
      expect.arrayContaining([
        '--no-deps',
        '--no-build',
        '--pull',
        'never',
        '--force-recreate',
        'site',
      ]),
    );
    expect(upCalls[0].args).not.toContain('node');
    expect(upCalls[0].args).not.toContain('db');

    expect(
      fs.readFileSync(path.join(fixture.deployDir, '.deploy-rollback-999'), 'utf8'),
    ).toBe('ajeno\n');
    expect(
      fs.readFileSync(path.join(fixture.deployDir, '.deploy-rollback-otro'), 'utf8'),
    ).toBe('no borrar\n');
    expect(
      fs.readFileSync(path.join(fixture.deployDir, '.shift-recovery-pair'), 'utf8'),
    ).toBe('sha256:aaa sha256:bbb ccc\n');
    expect(
      fs.readFileSync(path.join(fixture.deployDir, '.dev-recovery/site-hook'), 'utf8'),
    ).toBe('#!/bin/sh\nexit 99\n');
    expect(fs.existsSync(markerPath(fixture, 'run-100-1'))).toBe(false);
    expect(fs.existsSync(fixture.archive)).toBe(false);
    expect(
      fs.readdirSync(fixture.deployDir).filter((name) => name.startsWith('.portal-')),
    ).toEqual([]);
    expect(
      spawnSync('flock', [
        '-n',
        path.join(fixture.deployDir, '.deploy-dev.lock'),
        'true',
      ]).status,
    ).toBe(0);
  });

  it('si falla el build restaura el dist exacto sin tocar site ni etiquetas', () => {
    const fixture = setupFixture({ fail_build_times: 1 });
    const result = runDeploy(fixture);

    expect(result.status).not.toBe(0);
    expect(fs.readFileSync(path.join(fixture.deployDir, 'web/dist/index.html'), 'utf8')).toBe(
      fixture.oldHtml,
    );
    expect(fs.existsSync(path.join(fixture.deployDir, 'web.dist.prev'))).toBe(false);
    const state = readState(fixture);
    expect(state.container_image).toBe(fixture.oldImage);
    expect(state.tags['portalproj-site:local']).toBe(fixture.oldImage);
    expect(state.log.some((item) => item.event === 'up')).toBe(false);
    expect(fs.existsSync(markerPath(fixture, 'run-100-1'))).toBe(false);
    expect(fs.existsSync(fixture.archive)).toBe(false);
  });

  it('bloquea antes de site si la imagen no lleva el label acordado', () => {
    const fixture = setupFixture({ force_build_label: 'otro' });
    const result = runDeploy(fixture);

    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('org.global-sportt.shift-contract=cash-v1');
    expect(fs.readFileSync(path.join(fixture.deployDir, 'web/dist/index.html'), 'utf8')).toBe(
      fixture.oldHtml,
    );
    const state = readState(fixture);
    expect(state.container_image).toBe(fixture.oldImage);
    expect(state.tags['portalproj-site:local']).toBe(fixture.oldImage);
    expect(state.log.some((item) => item.event === 'up')).toBe(false);
    expect(fs.existsSync(markerPath(fixture, 'run-100-1'))).toBe(false);
  });

  it('si falla el cambio de site revierte la imagen anterior exacta', () => {
    const fixture = setupFixture({ fail_up_times: 1 });
    const result = runDeploy(fixture);

    expect(result.status).not.toBe(0);
    const state = readState(fixture);
    expect(state.container_image).toBe(fixture.oldImage);
    expect(state.tags['portalproj-site:local']).toBe(fixture.oldImage);
    expect(state.log.filter((item) => item.event === 'up')).toHaveLength(2);
    expect(
      state.log
        .filter((item) => item.event === 'up')
        .every((item) => item.args.includes('--no-deps')),
    ).toBe(true);
    expect(fs.readFileSync(path.join(fixture.deployDir, 'web/dist/index.html'), 'utf8')).toBe(
      fixture.oldHtml,
    );
    expect(fs.existsSync(path.join(fixture.deployDir, 'web.dist.prev'))).toBe(false);
    expect(fs.existsSync(markerPath(fixture, 'run-100-1'))).toBe(false);
  });

  it('si falla la salud o el deploy-sha exacto revierte site y dist', () => {
    const fixture = setupFixture({ corrupt_new_html: true });
    const result = runDeploy(fixture);

    expect(result.status).not.toBe(0);
    const state = readState(fixture);
    expect(state.container_image).toBe(fixture.oldImage);
    expect(state.tags['portalproj-site:local']).toBe(fixture.oldImage);
    expect(state.log.filter((item) => item.event === 'up')).toHaveLength(2);
    expect(fs.readFileSync(path.join(fixture.deployDir, 'web/dist/index.html'), 'utf8')).toBe(
      fixture.oldHtml,
    );
    expect(fs.existsSync(path.join(fixture.deployDir, 'web.dist.prev'))).toBe(false);
    expect(fs.existsSync(markerPath(fixture, 'run-100-1'))).toBe(false);
  });

  it('si la reversión tampoco queda sana conserva su marcador exclusivo', () => {
    const fixture = setupFixture({ fail_curl_times: 10 });
    const result = runDeploy(fixture);

    expect(result.status).not.toBe(0);
    const state = readState(fixture);
    expect(state.container_image).toBe(fixture.oldImage);
    expect(state.tags['portalproj-site:local']).toBe(fixture.oldImage);
    expect(fs.readFileSync(path.join(fixture.deployDir, 'web/dist/index.html'), 'utf8')).toBe(
      fixture.oldHtml,
    );
    const marker = markerPath(fixture, 'run-100-1');
    expect(fs.existsSync(marker)).toBe(true);
    expect(fs.readFileSync(marker, 'utf8')).toContain(`old_image=${fixture.oldImage}`);
    expect(
      fs.readFileSync(path.join(fixture.deployDir, '.deploy-rollback-999'), 'utf8'),
    ).toBe('ajeno\n');
  });

  it('no reutiliza ni borra un marcador exclusivo que ya existe', () => {
    const fixture = setupFixture();
    const marker = markerPath(fixture, 'run-200-1');
    fs.writeFileSync(marker, 'existente\n');
    const result = runDeploy(fixture, 'run-200-1');

    expect(result.status).not.toBe(0);
    expect(fs.readFileSync(marker, 'utf8')).toBe('existente\n');
    expect(readState(fixture).log).toHaveLength(0);
    expect(fs.readFileSync(path.join(fixture.deployDir, 'web/dist/index.html'), 'utf8')).toBe(
      fixture.oldHtml,
    );
  });

  it(
    'espera el lock .deploy-dev.lock sin mutar nada antes de liberarse',
    async () => {
      const fixture = setupFixture();
      const lockFile = path.join(fixture.deployDir, '.deploy-dev.lock');
      const ready = path.join(fixture.root, 'holder.ready');
      const holder = spawn(
        'bash',
        [
          '-c',
          'exec 9>>"$1"; flock -w 10 9; : > "$2"; sleep 1.2',
          '_',
          lockFile,
          ready,
        ],
        { stdio: 'ignore' },
      );
      const holderDone = new Promise((resolve) => holder.on('exit', resolve));
      try {
        await waitForFile(ready);
        const started = Date.now();
        const child = spawn(
          'bash',
          [
            scriptPath,
            fixture.deployDir,
            fixture.newSha,
            'run-lock-1',
            'cash-v1',
            'https://portal.example.test',
            fixture.archive,
          ],
          {
            env: deployEnv(fixture),
            stdio: ['ignore', 'pipe', 'pipe'],
          },
        );
        let stderr = '';
        child.stderr.on('data', (chunk) => {
          stderr += String(chunk);
        });
        const exit = new Promise<number | null>((resolve) =>
          child.on('exit', (code) => resolve(code)),
        );

        await sleep(250);
        expect(
          fs.readFileSync(path.join(fixture.deployDir, 'web/dist/index.html'), 'utf8'),
        ).toBe(fixture.oldHtml);
        expect(readState(fixture).log).toHaveLength(0);
        expect(fs.existsSync(markerPath(fixture, 'run-lock-1'))).toBe(false);

        const code = await exit;
        const elapsed = Date.now() - started;
        await holderDone;
        expect(code, stderr).toBe(0);
        expect(elapsed).toBeGreaterThanOrEqual(800);
        expect(readState(fixture).container_image).not.toBe(fixture.oldImage);
      } finally {
        holder.kill('SIGTERM');
      }
    },
    15000,
  );

  it('si falla el segundo mv del dist restaura el árbol anterior', () => {
    const fixture = setupFixture();
    writeMvWrapper(
      fixture,
      [
        'if [ "$2" = "web/dist" ]; then',
        '  case "$1" in',
        '    .portal-dist-*) exit 1 ;;',
        '  esac',
        'fi',
        'exec "$REAL_MV" "$@"',
      ].join('\n'),
    );
    const result = runDeploy(fixture);

    expect(result.status).not.toBe(0);
    expect(fs.readFileSync(path.join(fixture.deployDir, 'web/dist/index.html'), 'utf8')).toBe(
      fixture.oldHtml,
    );
    expect(fs.existsSync(path.join(fixture.deployDir, 'web.dist.prev'))).toBe(false);
    const state = readState(fixture);
    expect(state.container_image).toBe(fixture.oldImage);
    expect(state.tags['portalproj-site:local']).toBe(fixture.oldImage);
    expect(state.log.some((item) => item.event === 'up')).toBe(false);
    expect(fs.existsSync(markerPath(fixture, 'run-100-1'))).toBe(false);
    expect(fs.existsSync(fixture.archive)).toBe(false);
  });

  it('si falla el primer mv no retira el dist activo', () => {
    const fixture = setupFixture();
    writeMvWrapper(
      fixture,
      [
        'if [ "$1" = "web/dist" ] && [ "$2" = "web.dist.prev" ]; then',
        '  exit 1',
        'fi',
        'exec "$REAL_MV" "$@"',
      ].join('\n'),
    );
    const result = runDeploy(fixture);

    expect(result.status).not.toBe(0);
    expect(fs.readFileSync(path.join(fixture.deployDir, 'web/dist/index.html'), 'utf8')).toBe(
      fixture.oldHtml,
    );
    expect(fs.existsSync(path.join(fixture.deployDir, 'web.dist.prev'))).toBe(false);
    const state = readState(fixture);
    expect(state.container_image).toBe(fixture.oldImage);
    expect(state.log.some((item) => item.event === 'up')).toBe(false);
    expect(fs.existsSync(markerPath(fixture, 'run-100-1'))).toBe(false);
  });

  it('una señal entre el primer y el segundo mv restaura el dist anterior', () => {
    const fixture = setupFixture();
    writeMvWrapper(
      fixture,
      [
        'if [ "$1" = "web/dist" ] && [ "$2" = "web.dist.prev" ]; then',
        '  "$REAL_MV" "$@" || exit $?',
        '  kill -TERM "$PPID"',
        '  exit 0',
        'fi',
        'exec "$REAL_MV" "$@"',
      ].join('\n'),
    );
    const result = runDeploy(fixture);

    expect(result.status).toBe(143);
    expect(fs.readFileSync(path.join(fixture.deployDir, 'web/dist/index.html'), 'utf8')).toBe(
      fixture.oldHtml,
    );
    expect(fs.existsSync(path.join(fixture.deployDir, 'web.dist.prev'))).toBe(false);
    const state = readState(fixture);
    expect(state.container_image).toBe(fixture.oldImage);
    expect(state.log.some((item) => item.event === 'build')).toBe(false);
    expect(state.log.some((item) => item.event === 'up')).toBe(false);
    expect(fs.existsSync(markerPath(fixture, 'run-100-1'))).toBe(false);
  });

  it.each(['SIGTERM', 'SIGHUP', 'SIGINT'])(
    'la señal %s durante el despliegue termina con error y revierte',
    (signal) => {
      const fixture = setupFixture({
        signal_parent: { event: 'upped', up_index: 1, signal },
      });
      const result = runDeploy(fixture);

      expect(result.status).toBe(143);
      expect(fs.readFileSync(path.join(fixture.deployDir, 'web/dist/index.html'), 'utf8')).toBe(
        fixture.oldHtml,
      );
      expect(fs.existsSync(path.join(fixture.deployDir, 'web.dist.prev'))).toBe(false);
      const state = readState(fixture);
      expect(state.container_image).toBe(fixture.oldImage);
      expect(state.tags['portalproj-site:local']).toBe(fixture.oldImage);
      const upCalls = state.log.filter((item) => item.event === 'up');
      expect(upCalls).toHaveLength(2);
      expect(upCalls.every((item) => item.args.includes('--no-deps'))).toBe(true);
      expect(fs.existsSync(markerPath(fixture, 'run-100-1'))).toBe(false);
    },
  );

  it('ignora señales durante cleanup y completa la reversión', () => {
    const fixture = setupFixture({
      signal_parent: [
        { event: 'upped', up_index: 1, signal: 'SIGTERM' },
        { event: 'upped', up_index: 2, signal: 'SIGTERM' },
      ],
    });
    const result = runDeploy(fixture);

    expect(result.status).toBe(143);
    expect(fs.readFileSync(path.join(fixture.deployDir, 'web/dist/index.html'), 'utf8')).toBe(
      fixture.oldHtml,
    );
    const state = readState(fixture);
    expect(state.container_image).toBe(fixture.oldImage);
    expect(state.tags['portalproj-site:local']).toBe(fixture.oldImage);
    expect(fs.existsSync(markerPath(fixture, 'run-100-1'))).toBe(false);
  });

  it('si llega una señal tras mover la etiqueta canónica restaura imagen y etiqueta', () => {
    const fixture = setupFixture({
      signal_parent: {
        event: 'tag',
        destination: 'portalproj-site:local',
        signal: 'SIGTERM',
      },
    });
    const result = runDeploy(fixture);

    expect(result.status).toBe(143);
    const state = readState(fixture);
    expect(state.container_image).toBe(fixture.oldImage);
    expect(state.tags['portalproj-site:local']).toBe(fixture.oldImage);
    expect(fs.readFileSync(path.join(fixture.deployDir, 'web/dist/index.html'), 'utf8')).toBe(
      fixture.oldHtml,
    );
    expect(fs.existsSync(markerPath(fixture, 'run-100-1'))).toBe(false);
  });

  it('rechaza HTML parcial cuando curl falla tras recibir la marca', () => {
    const fixture = setupFixture({ partial_timeout_times: 2 });
    const result = runDeploy(fixture);

    expect(result.status).not.toBe(0);
    const state = readState(fixture);
    expect(state.container_image).toBe(fixture.oldImage);
    expect(state.tags['portalproj-site:local']).toBe(fixture.oldImage);
    expect(fs.readFileSync(path.join(fixture.deployDir, 'web/dist/index.html'), 'utf8')).toBe(
      fixture.oldHtml,
    );
    expect(fs.existsSync(markerPath(fixture, 'run-100-1'))).toBe(false);
  });

  it('si una señal coincide con una reversión fallida conserva el marcador', () => {
    const fixture = setupFixture({
      signal_parent: { event: 'upped', up_index: 1, signal: 'SIGTERM' },
      fail_curl_times: 10,
    });
    const result = runDeploy(fixture);

    expect(result.status).not.toBe(0);
    const state = readState(fixture);
    expect(state.container_image).toBe(fixture.oldImage);
    expect(fs.readFileSync(path.join(fixture.deployDir, 'web/dist/index.html'), 'utf8')).toBe(
      fixture.oldHtml,
    );
    const marker = markerPath(fixture, 'run-100-1');
    expect(fs.existsSync(marker)).toBe(true);
    const content = fs.readFileSync(marker, 'utf8');
    expect(content).toContain(`old_image=${fixture.oldImage}`);
    expect(content).toContain(`old_sha=${fixture.oldSha}`);
  });

  it('acepta salud HTTP real 200 con la marca esperada', async () => {
    const fixture = setupFixture({}, { realCurl: true });
    let requests = 0;
    const server = await startServer((_req, res) => {
      requests += 1;
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(fixture.newHtml);
    });
    try {
      const { result } = runDeployAsync(fixture, 'run-http-200-1', {}, server.url);
      const outcome = await result;
      expect(outcome.status, outcome.stderr).toBe(0);
      expect(requests).toBeGreaterThan(0);
      const state = readState(fixture);
      expect(state.container_image).not.toBe(fixture.oldImage);
      expect(state.tags['portalproj-site:local']).toBe(state.container_image);
      expect(fs.existsSync(markerPath(fixture, 'run-http-200-1'))).toBe(false);
    } finally {
      await server.stop();
    }
  });

  it.each([401, 403])(
    'rechaza salud HTTP real %i aunque el HTML contenga la marca y revierte',
    async (statusCode) => {
      const fixture = setupFixture({}, { realCurl: true });
      let requests = 0;
      const server = await startServer((_req, res) => {
        requests += 1;
        if (requests <= 2) {
          res.writeHead(statusCode, { 'Content-Type': 'text/html' });
          res.end(fixture.newHtml);
        } else {
          res.writeHead(200, { 'Content-Type': 'text/html' });
          res.end(fixture.oldHtml);
        }
      });
      try {
        const runId = `run-http-${statusCode}-1`;
        const { result } = runDeployAsync(fixture, runId, {}, server.url);
        const outcome = await result;
        expect(outcome.status).not.toBe(0);
        expect(requests).toBe(3);
        const state = readState(fixture);
        expect(state.container_image).toBe(fixture.oldImage);
        expect(state.tags['portalproj-site:local']).toBe(fixture.oldImage);
        expect(
          fs.readFileSync(path.join(fixture.deployDir, 'web/dist/index.html'), 'utf8'),
        ).toBe(fixture.oldHtml);
        expect(fs.existsSync(markerPath(fixture, runId))).toBe(false);
      } finally {
        await server.stop();
      }
    },
  );

  it('falla la salud HTTP real si la conexión se rechaza', async () => {
    const fixture = setupFixture({}, { realCurl: true });
    const url = await closedLocalUrl();
    const { result } = runDeployAsync(fixture, 'run-http-refused-1', {}, url);
    const outcome = await result;

    expect(outcome.status).not.toBe(0);
    const state = readState(fixture);
    expect(state.container_image).toBe(fixture.oldImage);
    expect(fs.existsSync(markerPath(fixture, 'run-http-refused-1'))).toBe(true);
  });

  it('rechaza HTML parcial si curl real agota el timeout sin terminar', async () => {
    const fixture = setupFixture({}, { realCurl: true });
    let requests = 0;
    const server = await startServer((_req, res) => {
      requests += 1;
      if (requests === 1) {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.write(fixture.newHtml);
        // No se llama a end(): curl recibe la marca pero debe fallar por timeout.
      } else {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(fixture.oldHtml);
      }
    });
    try {
      const started = Date.now();
      const { result } = runDeployAsync(
        fixture,
        'run-http-timeout-1',
        { DEPLOY_READINESS_ATTEMPTS: '1', DEPLOY_HTTP_TIMEOUT: '0.25' },
        server.url,
      );
      const outcome = await result;
      const elapsed = Date.now() - started;

      expect(outcome.status).not.toBe(0);
      expect(requests).toBe(2);
      expect(elapsed).toBeLessThan(5000);
      const state = readState(fixture);
      expect(state.container_image).toBe(fixture.oldImage);
      expect(
        fs.readFileSync(path.join(fixture.deployDir, 'web/dist/index.html'), 'utf8'),
      ).toBe(fixture.oldHtml);
      expect(fs.existsSync(markerPath(fixture, 'run-http-timeout-1'))).toBe(false);
    } finally {
      await server.stop();
    }
  });
});
