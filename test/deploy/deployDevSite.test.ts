// @ts-nocheck -- prueba de Node sin @types/node en el tsconfig del cliente.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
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

function setupFixture(overrides: Record<string, unknown> = {}): Fixture {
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
  fs.writeFileSync(
    path.join(binDir, 'curl'),
    `#!/bin/sh\nexec ${quotedNode} "${fakeCurl}" "$@"\n`,
    { mode: 0o755 },
  );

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
) {
  return spawnSync(
    'bash',
    [
      scriptPath,
      fixture.deployDir,
      fixture.newSha,
      runId,
      'cash-v1',
      'https://portal.example.test',
      fixture.archive,
    ],
    {
      encoding: 'utf8',
      env: deployEnv(fixture, env),
    },
  );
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
});
