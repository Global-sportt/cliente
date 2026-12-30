#!/usr/bin/env node
// Fake mínimo de OpenSSH: concatena el comando remoto con espacios (igual que
// ssh al pasarlo al shell remoto) y lo ejecuta con bash leyendo el heredoc.
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';

const args = process.argv.slice(2);
let index = 0;
while (index < args.length) {
  const arg = args[index];
  if (arg === '-i' || arg === '-o' || arg === '-p' || arg === '-l' || arg === '-F') {
    index += 2;
    continue;
  }
  if (arg.startsWith('-')) {
    index += 1;
    continue;
  }
  break;
}
const host = args[index];
index += 1;
if (!host) {
  console.error('fake-ssh: falta host');
  process.exit(255);
}

const remoteCommand = args.slice(index).join(' ');
const stdin = fs.readFileSync(0);
const result = spawnSync('bash', ['-c', remoteCommand], {
  input: stdin,
  env: process.env,
});
if (result.stdout) process.stdout.write(result.stdout);
if (result.stderr) process.stderr.write(result.stderr);
process.exit(result.status ?? 1);
