// @ts-nocheck -- prueba de Node sin @types/node en el tsconfig del cliente.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const repoRoot = process.cwd();
const workflow = fs.readFileSync(
  path.join(repoRoot, '.github/workflows/deploy-dev.yml'),
  'utf8',
);
const deployScript = fs.readFileSync(
  path.join(repoRoot, 'scripts/deploy/deploy-dev-site.sh'),
  'utf8',
);
const fakeSsh = path.join(repoRoot, 'test/deploy/fake-ssh.mjs');
const tempDirs: string[] = [];

interface WorkflowStep {
  name: string;
  id?: string;
  if?: string;
  continueOnError?: string;
  run?: string;
}

function parseScalar(value: string) {
  const trimmed = value.trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function setStepProperty(step: WorkflowStep, key: string, value: string) {
  if (key === 'continue-on-error') step.continueOnError = value;
  else if (key === 'name' || key === 'id' || key === 'if' || key === 'run') {
    step[key] = value;
  }
}

function parseDeploySteps(source: string): WorkflowStep[] {
  const lines = source.split(/\r?\n/);
  let inJobs = false;
  let inDeploy = false;
  let stepsStart = -1;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (/^jobs:\s*$/.test(line)) {
      inJobs = true;
      continue;
    }
    if (inJobs && /^  deploy:\s*$/.test(line)) {
      inDeploy = true;
      continue;
    }
    if (inDeploy && /^    steps:\s*$/.test(line)) {
      stepsStart = i + 1;
      break;
    }
  }
  if (stepsStart === -1) throw new Error('No se encontró jobs.deploy.steps');

  const steps: WorkflowStep[] = [];
  let i = stepsStart;
  while (i < lines.length) {
    const line = lines[i];
    if (line.trim() === '') {
      i += 1;
      continue;
    }
    const indent = line.match(/^ */)[0].length;
    if (indent < 6) break;
    if (indent !== 6 || !line.slice(indent).startsWith('- ')) {
      i += 1;
      continue;
    }

    const step: WorkflowStep = { name: '' };
    const first = line.slice(indent + 2).match(/^([A-Za-z0-9_-]+):(?:\s+(.*))?$/);
    if (!first) throw new Error(`Paso de workflow no reconocido: ${line}`);
    setStepProperty(step, first[1], parseScalar(first[2] ?? ''));
    i += 1;

    while (i < lines.length) {
      const current = lines[i];
      if (current.trim() === '') {
        i += 1;
        continue;
      }
      const currentIndent = current.match(/^ */)[0].length;
      if (currentIndent <= 6) break;
      if (currentIndent !== 8) {
        i += 1;
        continue;
      }
      const match = current
        .slice(currentIndent)
        .match(/^([A-Za-z0-9_-]+):(?:\s+(.*))?$/);
      if (!match) {
        i += 1;
        continue;
      }
      const key = match[1];
      const value = (match[2] ?? '').trim();
      if (key === 'run' && /^[|>][-+]?\d*$/.test(value)) {
        let j = i + 1;
        const blockLines: string[] = [];
        let blockIndent: number | null = null;
        while (j < lines.length) {
          const blockLine = lines[j];
          if (blockLine.trim() === '') {
            blockLines.push('');
            j += 1;
            continue;
          }
          const blockIndentLine = blockLine.match(/^ */)[0].length;
          if (blockIndentLine <= 8) break;
          if (blockIndent === null) blockIndent = blockIndentLine;
          blockLines.push(blockLine.slice(blockIndent));
          j += 1;
        }
        while (blockLines.length > 0 && blockLines[blockLines.length - 1] === '') {
          blockLines.pop();
        }
        setStepProperty(step, 'run', `${blockLines.join('\n')}\n`);
        i = j;
        continue;
      }
      setStepProperty(step, key, parseScalar(value));
      i += 1;
    }
    steps.push(step);
  }
  return steps;
}

function stripExpression(value: string) {
  const match = value.trim().match(/^\$\{\{\s*(.*?)\s*\}\}$/);
  return (match ? match[1] : value).trim();
}

function parseBoolean(value: string | undefined) {
  if (value === undefined || value.trim() === '') return false;
  const normalized = stripExpression(value).toLowerCase();
  if (['true', '1', 'yes'].includes(normalized)) return true;
  if (['false', '0', 'no'].includes(normalized)) return false;
  throw new Error(`Valor booleano no soportado: ${value}`);
}

function evaluateStepCondition(expression: string | undefined, jobSuccess: boolean) {
  if (expression === undefined || expression.trim() === '') return jobSuccess;
  const condition = stripExpression(expression);
  if (condition === 'success()') return jobSuccess;
  if (condition === 'failure()') return !jobSuccess;
  if (condition === 'always()') return true;
  if (condition === 'cancelled()') return false;
  throw new Error(`Condición if no soportada: ${expression}`);
}

function simulateSteps(
  steps: WorkflowStep[],
  outcomes: Record<string, { ok: boolean }> = {},
) {
  let jobSuccess = true;
  const executed: string[] = [];
  for (const step of steps) {
    if (!evaluateStepCondition(step.if, jobSuccess)) continue;
    executed.push(step.name);
    const outcome = outcomes[step.name];
    if (outcome && !outcome.ok) {
      if (!parseBoolean(step.continueOnError)) jobSuccess = false;
    }
  }
  return executed;
}

const hostAccessPattern = /(?:^|[\s;&|])(?:ssh|scp)(?:\s|$)|deploy-dev-site\.sh/;

function hostAccessSteps(steps: WorkflowStep[]) {
  return steps
    .filter((step) => step.run && hostAccessPattern.test(step.run))
    .map((step) => step.name);
}

function findHostAccessAfterGateFailure(
  steps: WorkflowStep[],
  failedExecution: string[],
) {
  const hostSteps = hostAccessSteps(steps);
  return {
    hostSteps,
    offenders: failedExecution.filter((name) => hostSteps.includes(name)),
  };
}

function insertStepBefore(
  source: string,
  anchorName: string,
  stepYaml: string,
) {
  const marker = `      - name: ${anchorName}\n`;
  if (!source.includes(marker)) {
    throw new Error(`No se encontró el paso ancla: ${anchorName}`);
  }
  return source.replace(marker, `${stepYaml}${marker}`);
}

function setupWorkflowEnv() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cliente-workflow-'));
  tempDirs.push(root);
  const binDir = path.join(root, 'bin');
  fs.mkdirSync(binDir, { recursive: true });
  const quotedNode = `"${process.execPath.replaceAll('"', '\\"')}"`;
  fs.writeFileSync(
    path.join(binDir, 'ssh'),
    `#!/bin/sh\nexec ${quotedNode} "${fakeSsh}" "$@"\n`,
    { mode: 0o755 },
  );
  return { root, binDir };
}

function runGateRun(gateRun: string, npmExitCode: number) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cliente-gate-'));
  tempDirs.push(root);
  const binDir = path.join(root, 'bin');
  fs.mkdirSync(binDir, { recursive: true });
  const argsFile = path.join(root, 'npm-args.bin');
  const callsFile = path.join(root, 'npm-calls.txt');
  fs.writeFileSync(
    path.join(binDir, 'npm'),
    `#!/bin/sh
printf '%s\\0' "$@" > "$FAKE_NPM_ARGS_FILE"
printf 'called\\n' >> "$FAKE_NPM_CALLS_FILE"
exit "$FAKE_NPM_EXIT_CODE"
`,
    { mode: 0o755 },
  );
  const result = spawnSync('bash', ['-c', gateRun], {
    encoding: 'utf8',
    cwd: root,
    env: {
      ...process.env,
      PATH: `${binDir}:${process.env.PATH ?? ''}`,
      HOME: root,
      FAKE_NPM_ARGS_FILE: argsFile,
      FAKE_NPM_CALLS_FILE: callsFile,
      FAKE_NPM_EXIT_CODE: String(npmExitCode),
    },
  });
  const calls = fs.existsSync(callsFile)
    ? fs.readFileSync(callsFile, 'utf8')
    : '';
  const args = fs.existsSync(argsFile)
    ? fs.readFileSync(argsFile, 'utf8').split('\0').slice(0, -1)
    : [];
  return { result, calls, args };
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('workflow Deploy dev', () => {
  it('ejecuta el gate funcional antes del build y del único SSH de despliegue', () => {
    const gate = workflow.indexOf('run: npm run test:shift-contract');
    const build = workflow.indexOf('run: npm run build');
    const deployStep = workflow.indexOf('Desplegar, comprobar salud y revertir');

    expect(gate).toBeGreaterThan(-1);
    expect(build).toBeGreaterThan(gate);
    expect(deployStep).toBeGreaterThan(build);
    expect(workflow).toContain('"$DEPLOY_PATH" "$GITHUB_SHA" "$RUN_ID" "cash-v1"');
    expect(workflow.match(/name: Desplegar, comprobar salud y revertir/g)).toHaveLength(1);
    expect(workflow).not.toContain('name: Comprobar el portal');
    expect(workflow).not.toContain('name: Revertir si fallo el despliegue');
  });

  it('ejecuta el gate real y bloquea build/SSH si falla y deja pasar si tiene éxito', () => {
    const steps = parseDeploySteps(workflow);
    const gateName = 'Verificar contrato de caja del portal';
    const gate = steps.find((step) => step.name === gateName);
    expect(gate?.run).toContain('npm run test:shift-contract');
    expect(parseBoolean(gate?.continueOnError)).toBe(false);

    const blockedByGate = [
      'Typecheck y build',
      'Preparar SSH',
      'Autorizar SSH del runner',
      'Despertar la instancia',
      'Copiar el paquete y el script',
      'Desplegar, comprobar salud y revertir',
    ];

    const failedRun = runGateRun(gate?.run ?? '', 1);
    expect(
      failedRun.result.status,
      `el gate debe propagar el fallo real de npm: ${failedRun.result.stderr}`,
    ).not.toBe(0);
    expect(failedRun.calls).toBe('called\n');
    expect(failedRun.args).toEqual(['run', 'test:shift-contract']);
    const failedExecution = simulateSteps(steps, {
      [gateName]: { ok: failedRun.result.status === 0 },
    });
    expect(failedExecution).toContain(gateName);
    for (const stepName of blockedByGate) {
      expect(
        failedExecution,
        `no debe ejecutarse "${stepName}" cuando falla el gate`,
      ).not.toContain(stepName);
    }
    const hostAccess = findHostAccessAfterGateFailure(steps, failedExecution);
    expect(hostAccess.hostSteps).toEqual(
      expect.arrayContaining([
        'Despertar la instancia',
        'Copiar el paquete y el script',
        'Desplegar, comprobar salud y revertir',
      ]),
    );
    expect(
      hostAccess.offenders,
      'ningún paso con ssh/scp/deploy-dev-site.sh puede ejecutarse si falla el gate',
    ).toEqual([]);

    const successRun = runGateRun(gate?.run ?? '', 0);
    expect(successRun.result.status, successRun.result.stderr).toBe(0);
    expect(successRun.calls).toBe('called\n');
    expect(successRun.args).toEqual(['run', 'test:shift-contract']);
    const successExecution = simulateSteps(steps, {
      [gateName]: { ok: successRun.result.status === 0 },
    });
    for (const stepName of blockedByGate) {
      expect(successExecution).toContain(stepName);
    }
    expect(successExecution.indexOf('Typecheck y build')).toBeGreaterThan(
      successExecution.indexOf(gateName),
    );
    expect(successExecution.indexOf('Desplegar, comprobar salud y revertir')).toBeGreaterThan(
      successExecution.indexOf('Typecheck y build'),
    );
  });

  it('rechaza pasos con acceso al host si falla el gate, en cualquier posición o con always()', () => {
    const gateName = 'Verificar contrato de caja del portal';
    const alwaysSsh = [
      '      - name: SSH siempre tras el gate',
      '        if: always()',
      '        run: ssh deploy@host true',
      '',
    ].join('\n');
    const ordinarySsh = [
      '      - name: SSH ordinario antes del gate',
      '        run: ssh deploy@host true',
      '',
    ].join('\n');

    const mutations = [
      {
        label: 'paso SSH con always() después del gate',
        source: insertStepBefore(workflow, 'Typecheck y build', alwaysSsh),
        expectedStep: 'SSH siempre tras el gate',
      },
      {
        label: 'paso SSH ordinario antes del gate',
        source: insertStepBefore(
          workflow,
          'Verificar contrato de caja del portal',
          ordinarySsh,
        ),
        expectedStep: 'SSH ordinario antes del gate',
      },
    ];

    for (const mutation of mutations) {
      const mutatedSteps = parseDeploySteps(mutation.source);
      const failedExecution = simulateSteps(mutatedSteps, {
        [gateName]: { ok: false },
      });
      const { hostSteps, offenders } = findHostAccessAfterGateFailure(
        mutatedSteps,
        failedExecution,
      );
      expect(hostSteps, mutation.label).toContain(mutation.expectedStep);
      expect(failedExecution, mutation.label).toContain(mutation.expectedStep);
      expect(offenders, mutation.label).toContain(mutation.expectedStep);
    }
  });

  it('transporta por SSH argumentos con &, espacios y comillas sin reinterpretarlos', () => {
    const steps = parseDeploySteps(workflow);
    const step = steps.find((item) => item.name === 'Desplegar, comprobar salud y revertir');
    expect(step?.run).toContain('remote_quote');
    const { root, binDir } = setupWorkflowEnv();

    const runId = `9${process.pid}`;
    const sha = 'a'.repeat(40);
    const scriptPath = `/tmp/portal-deploy-${runId}-1.sh`;
    const argsFile = path.join(root, 'remote-args.bin');
    fs.writeFileSync(
      scriptPath,
      '#!/usr/bin/env bash\nprintf \'%s\\0\' "$@" > "$REMOTE_ARGS_FILE"\n',
      { mode: 0o700 },
    );

    const deployPath = '/data/portal dev con espacios';
    const siteUrl =
      "https://portal.example.test/?a=1&b=2&next=3&q=hola mundo&x=it's";
    try {
      const result = spawnSync('bash', ['-c', step.run], {
        encoding: 'utf8',
        env: {
          ...process.env,
          PATH: `${binDir}:${process.env.PATH ?? ''}`,
          HOME: root,
          GITHUB_RUN_ID: runId,
          GITHUB_RUN_ATTEMPT: '1',
          GITHUB_SHA: sha,
          DEPLOY_PATH: deployPath,
          DEPLOY_USER: 'deploy',
          DEPLOY_HOST: 'host.example.test',
          SITE_URL: siteUrl,
          REMOTE_ARGS_FILE: argsFile,
        },
      });

      expect(result.status, result.stderr).toBe(0);
      const received = fs
        .readFileSync(argsFile, 'utf8')
        .split('\0')
        .slice(0, -1);
      expect(received).toEqual([
        deployPath,
        sha,
        `${runId}-1`,
        'cash-v1',
        siteUrl,
        `/tmp/web-${sha}.tar.gz`,
      ]);
      expect(fs.existsSync(scriptPath)).toBe(false);
    } finally {
      fs.rmSync(scriptPath, { force: true });
    }
  });

  it('no usa hook, manifiesto ni GHCR y el script mantiene lock, site aislado y label', () => {
    expect(workflow).not.toContain('.dev-recovery/site-hook');
    expect(workflow).not.toContain('.shift-recovery-pair');
    expect(workflow).not.toContain('ghcr.io');
    expect(workflow).toContain('org.global-sportt.shift-contract');
    expect(deployScript).toContain('exec 9>>.deploy-dev.lock');
    expect(deployScript).toContain('flock -w 900 9');
    expect(deployScript).toContain('--no-deps');
    expect(deployScript).toMatch(/name=.*deploy-sha.*content=.*\$sha/);
    expect(deployScript).not.toContain('rm -f .deploy-rollback-*');
    expect(deployScript).not.toContain('.dev-recovery');
    expect(deployScript).not.toContain('.shift-recovery-pair');
    expect(deployScript).toContain("trap 'exit 143' TERM HUP INT");
    expect(deployScript).toContain("trap '' TERM HUP INT");
    expect(deployScript).not.toMatch(/curl .*\|\|\s*true/);
  });
});
