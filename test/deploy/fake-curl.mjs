#!/usr/bin/env node
// Fake mínimo de curl para servir el HTML de la imagen que está activa.
import fs from 'node:fs';
import path from 'node:path';

const stateDir = process.env.FAKE_STATE_DIR;
if (!stateDir) process.exit(2);
const stateFile = path.join(stateDir, 'state.json');
const state = JSON.parse(fs.readFileSync(stateFile, 'utf8'));

if ((state.partial_timeout_times || 0) > 0) {
  const tmp = `${stateFile}.${process.pid}.tmp`;
  state.partial_timeout_times -= 1;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
  fs.renameSync(tmp, stateFile);
  const html = state.images?.[state.container_image]?.html || '';
  process.stdout.write(html);
  process.exit(28);
}

if ((state.fail_curl_times || 0) > 0) {
  const tmp = `${stateFile}.${process.pid}.tmp`;
  state.fail_curl_times -= 1;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
  fs.renameSync(tmp, stateFile);
  process.exit(22);
}

const html = state.images?.[state.container_image]?.html || '';
process.stdout.write(html);
