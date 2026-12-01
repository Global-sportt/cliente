import fs from 'node:fs';
import path from 'node:path';

const report = path.resolve('coverage/lcov.info');
if (!fs.existsSync(report)) {
  console.error('fix-lcov-for-sonar: missing coverage/lcov.info');
  process.exit(1);
}

const original = fs.readFileSync(report, 'utf8');
const rewritten = original.replace(/^SF:(.+)$/gm, (_line, file) => {
  const normalized = String(file).replace(/\\/g, '/');
  const withSrc = normalized.startsWith('src/')
    ? normalized
  : normalized.startsWith('/')
    ? normalized.replace(/^\//, '')
    : `src/${normalized}`;
  return `SF:${withSrc}`;
});

fs.writeFileSync(report, rewritten);
const count = (rewritten.match(/^SF:/gm) ?? []).length;
console.log(`fix-lcov-for-sonar: normalized ${count} SF paths (sample below)`);
for (const line of rewritten.split('\n').filter((l) => l.startsWith('SF:')).slice(0, 3)) {
  console.log(line);
}