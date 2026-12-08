import { chromium } from 'playwright';
import { readFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const dir = dirname(fileURLToPath(import.meta.url));
const cssPath = join(dir, '../../dist/assets');
const cssFile = readFileSync(join(dir, '../../dist/index.html'), 'utf8').match(
  /href="(\/assets\/index-[^"]+\.css)"/,
)?.[1];
const css = cssFile
  ? readFileSync(join(dir, '../../dist', cssFile.replace(/^\//, '')), 'utf8')
  : '';

const shell = (body) => `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"/><style>${css}</style></head><body>${body}</body></html>`;

const card = (inner) => `
<div class="register-user-shell" style="min-height:100vh;padding:40px 16px;background:#031326">
  <main class="register-user-main" style="min-height:auto">
    <div class="register-user-card" style="max-width:980px;margin:0 auto">
      <div class="register-user-form-pane">
        <header class="register-user-card-head">
          <div class="register-user-card-head-copy" style="border:none;padding:0">
            <h1>PLACEHOLDER_TITLE</h1>
            <p>PLACEHOLDER_SUB</p>
          </div>
        </header>
        ${inner}
      </div>
      <aside class="register-user-aside" style="min-height:420px"><motion></aside>
    </div>
  </main>
</div>`;

const registroExito = card(`
  <div class="register-user-success">
    <span class="success-icon" aria-hidden="true">✉</span>
    <h2>Revisa el correo del usuario</h2>
    <p>Registro exitoso. Enviamos un enlace de verificación a <strong>usuario@ejemplo.com</strong>.</p>
    <div class="register-user-success-actions">
      <a class="button button-primary register-user-submit" href="#">Crea tu establecimiento</a>
      <a class="button button-ghost register-user-submit-secondary" href="#">Ir a iniciar sesión</a>
    </div>
  </div>
`).replace('PLACEHOLDER_TITLE', 'Crear usuario').replace('PLACEHOLDER_SUB', 'Registra un nuevo usuario en la plataforma');

const sedeExito = card(`
  <div class="register-user-success">
    <span class="success-icon" aria-hidden="true">✓</span>
    <h2>Establecimiento creado</h2>
    <p><strong>Cancha Norte</strong> quedó registrado con su cancha principal. Ya puedes configurar horarios, reservas y contenido desde el panel.</p>
    <div class="register-user-success-actions">
      <a class="button button-primary register-user-submit" href="#">Ir al panel</a>
    </div>
  </div>
`).replace('PLACEHOLDER_TITLE', 'Crea tu establecimiento').replace('PLACEHOLDER_SUB', 'Tu sede ya está lista en la plataforma');

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
await page.setContent(shell(registroExito));
await page.screenshot({ path: join(dir, '04-registro-exito.png'), fullPage: true });
await page.setContent(shell(sedeExito));
await page.screenshot({ path: join(dir, '05-establecimiento-exito.png'), fullPage: true });
await browser.close();
console.log('ok');