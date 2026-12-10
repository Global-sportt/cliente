import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const server = await createServer({
  root: fileURLToPath(new URL('../../', import.meta.url)),
  server: { host: '127.0.0.1', port: 0 },
});
await server.listen();

try {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const origin = server.resolvedUrls.local[0];
    for (const preview of ['04-registro-exito', '05-establecimiento-exito']) {
      await page.goto(new URL(`docs/onboarding-screens/${preview}-preview.html`, origin).href);
      await page.locator('.register-user-success').waitFor();
      await page.screenshot({
        path: fileURLToPath(new URL(`${preview}.png`, import.meta.url)),
        fullPage: true,
        animations: 'disabled',
      });
    }
  } finally {
    await browser.close();
  }
} finally {
  await server.close();
}
