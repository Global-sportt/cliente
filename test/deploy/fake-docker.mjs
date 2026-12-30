#!/usr/bin/env node
// Fake mínimo de Docker/Compose para probar el script de despliegue en seco.
// No reemplaza la prueba real con Docker de la revisión; solo modela IDs,
// etiquetas, contenedor activo y fallos inyectables.
import fs from 'node:fs';
import path from 'node:path';

const stateDir = process.env.FAKE_STATE_DIR;
if (!stateDir) {
  console.error('FAKE_STATE_DIR no está definido');
  process.exit(2);
}
const stateFile = path.join(stateDir, 'state.json');
const readState = () => JSON.parse(fs.readFileSync(stateFile, 'utf8'));
const writeState = (state) => {
  const tmp = `${stateFile}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
  fs.renameSync(tmp, stateFile);
};

const state = readState();
const args = process.argv.slice(2);
state.log ||= [];
state.tags ||= {};
state.images ||= {};

const composeFiles = (argv) => {
  const files = [];
  let index = 0;
  while (index < argv.length) {
    if (argv[index] === '-f') {
      files.push(argv[index + 1]);
      index += 2;
      continue;
    }
    if (argv[index].startsWith('-')) {
      index += 1;
      continue;
    }
    return { files, rest: argv.slice(index) };
  }
  return { files, rest: [] };
};

const resolveImage = (ref) => {
  if (Object.hasOwn(state.tags, ref)) return state.tags[ref];
  if (Object.hasOwn(state.images, ref)) return ref;
  return null;
};

const imageFromFiles = (files, fallback) => {
  let image = fallback;
  let label = '';
  for (const file of files) {
    if (!file || file === '-') continue;
    const text = fs.readFileSync(file, 'utf8');
    const imageMatch = text.match(/^\s+image:\s*(\S+)\s*$/m);
    if (imageMatch) image = imageMatch[1];
    const labelMatch = text.match(
      /^\s+org\.global-sportt\.shift-contract:\s*"?([^"\s]+)"?\s*$/m,
    );
    if (labelMatch) label = labelMatch[1];
  }
  return { image, label };
};

const record = (extra = {}) => {
  state.log.push({ at: Date.now(), args, ...extra });
};

const maybeSignalParent = (event, details = {}) => {
  const raw = state.signal_parent;
  if (!raw) return;
  const rules = Array.isArray(raw) ? raw : [raw];
  for (const rule of rules) {
    if (!rule || rule.event !== event) continue;
    if (rule.up_index !== undefined && rule.up_index !== details.upIndex) continue;
    if (rule.destination !== undefined && rule.destination !== details.destination) continue;
    if (rule.source !== undefined && rule.source !== details.source) continue;
    try {
      process.kill(process.ppid, rule.signal || 'SIGTERM');
    } catch {
      // El proceso padre pudo terminar; la prueba fallará por otro lado.
    }
  }
};

if (args[0] === 'compose') {
  const { files, rest } = composeFiles(args.slice(1));
  const subcommand = rest[0];
  if (subcommand === 'config') {
    record({ event: 'config' });
    writeState(state);
    process.stdout.write(
      JSON.stringify({
        name: state.project,
        services: { site: { image: state.site_image_ref } },
      }),
    );
    process.exit(0);
  }
  if (subcommand === 'ps') {
    if (state.container_running && state.container_id) {
      process.stdout.write(`${state.container_id}\n`);
    }
    process.exit(0);
  }
  if (subcommand === 'build') {
    record({ event: 'build' });
    if ((state.fail_build_times || 0) > 0) {
      state.fail_build_times -= 1;
      writeState(state);
      process.exit(1);
    }
    let { image, label } = imageFromFiles(files, state.site_image_ref);
    if (state.force_build_label !== undefined) {
      label = state.force_build_label === null ? '' : state.force_build_label;
    }
    if (state.omit_build_label) label = '';
    const seq = state.next_image_seq || 1;
    state.next_image_seq = seq + 1;
    const imageId = `sha256:${'0'.repeat(60)}${seq.toString(16).padStart(4, '0')}`;
    let html = '<html><body><div id="root"></div></body></html>';
    if (state.deploy_path) {
      try {
        html = fs.readFileSync(
          path.join(state.deploy_path, 'web/dist/index.html'),
          'utf8',
        );
      } catch {
        // La prueba puede no tener dist; el fake seguirá sirviendo el HTML base.
      }
    }
    if (state.corrupt_new_html) {
      html = html.replace(
        /name="deploy-sha" content="[0-9a-f]{40}"/,
        `name="deploy-sha" content="${'f'.repeat(40)}"`,
      );
    }
    state.images[imageId] = {
      labels: label ? { 'org.global-sportt.shift-contract': label } : {},
      html,
    };
    state.tags[image] = imageId;
    record({ event: 'built', image, imageId, label });
    writeState(state);
    maybeSignalParent('built', { image, imageId, label });
    process.exit(0);
  }
  if (subcommand === 'up') {
    const upNumber = (state.up_count || 0) + 1;
    state.up_count = upNumber;
    record({ event: 'up', upNumber });
    if (!rest.includes('--no-deps')) state.up_without_no_deps = true;
    const { image } = imageFromFiles(files, state.site_image_ref);
    const imageId = resolveImage(image);
    if (!imageId) {
      console.error(`Imagen desconocida: ${image}`);
      writeState(state);
      process.exit(1);
    }
    if ((state.fail_up_times || 0) > 0) {
      state.fail_up_times -= 1;
      writeState(state);
      process.exit(1);
    }
    const seq = state.next_container_seq || 1;
    state.next_container_seq = seq + 1;
    state.container_id = `${'c'.repeat(10)}${seq.toString(16).padStart(2, '0')}`;
    state.container_image = imageId;
    state.container_running = true;
    state.current_site_tag = image;
    record({ event: 'upped', image, imageId, upNumber });
    writeState(state);
    maybeSignalParent('upped', { image, imageId, upIndex: upNumber });
    process.exit(0);
  }
  console.error(`Compose no soportado: ${args.join(' ')}`);
  process.exit(1);
}

if (args[0] === 'inspect') {
  const formatIndex = args.indexOf('-f');
  const format = formatIndex >= 0 ? args[formatIndex + 1] : '';
  const target = args[args.length - 1];
  if (target !== state.container_id) {
    console.error(`Contenedor desconocido: ${target}`);
    process.exit(1);
  }
  if (format === '{{.Image}}') process.stdout.write(`${state.container_image}\n`);
  else if (format === '{{.State.Running}}') {
    process.stdout.write(`${state.container_running ? 'true' : 'false'}\n`);
  } else if (format?.includes('State.Health')) {
    process.stdout.write(`${state.health || ''}\n`);
  } else if (!format) {
    process.stdout.write(JSON.stringify([{ Id: target, Image: state.container_image }]));
  } else {
    console.error(`Formato de inspect no soportado: ${format}`);
    process.exit(1);
  }
  process.exit(0);
}

if (args[0] === 'image' && args[1] === 'inspect') {
  const formatIndex = args.indexOf('-f');
  const format = formatIndex >= 0 ? args[formatIndex + 1] : '';
  const ref = args[args.length - 1];
  const imageId = resolveImage(ref);
  if (!imageId) {
    console.error(`Imagen desconocida: ${ref}`);
    process.exit(1);
  }
  if (format === '{{.Id}}') process.stdout.write(`${imageId}\n`);
  else if (format?.includes('org.global-sportt.shift-contract')) {
    process.stdout.write(
      `${state.images[imageId]?.labels?.['org.global-sportt.shift-contract'] || ''}\n`,
    );
  } else if (!format) {
    process.stdout.write(JSON.stringify([{ Id: imageId }]));
  } else {
    console.error(`Formato de image inspect no soportado: ${format}`);
    process.exit(1);
  }
  process.exit(0);
}

if (args[0] === 'tag') {
  const source = args[1];
  const destination = args[2];
  const imageId = resolveImage(source);
  if (!imageId) {
    console.error(`Imagen desconocida: ${source}`);
    process.exit(1);
  }
  if (
    state.fail_tag_dest &&
    destination.includes(state.fail_tag_dest) &&
    (state.fail_tag_times || 0) > 0
  ) {
    state.fail_tag_times -= 1;
    record({ event: 'tag-failed', source, destination });
    writeState(state);
    process.exit(1);
  }
  state.tags[destination] = imageId;
  record({ event: 'tag', source, destination, imageId });
  writeState(state);
  maybeSignalParent('tag', { source, destination, imageId });
  process.exit(0);
}

console.error(`Docker no soportado: ${args.join(' ')}`);
process.exit(1);
