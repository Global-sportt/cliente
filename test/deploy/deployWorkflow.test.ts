// @ts-nocheck -- prueba de Node sin @types/node en el tsconfig del cliente.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const repoRoot = process.cwd();
const workflow = fs.readFileSync(
  path.join(repoRoot, '.github/workflows/deploy-dev.yml'),
  'utf8',
);
const deployScript = fs.readFileSync(
  path.join(repoRoot, 'scripts/deploy/deploy-dev-site.sh'),
  'utf8',
);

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
  });
});
