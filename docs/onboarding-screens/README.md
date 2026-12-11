# Capturas del registro

Las dos vistas de confirmación usan los componentes del portal y se pueden abrir con `npm run dev` en `/docs/onboarding-screens/04-registro-exito-preview.html` y `/docs/onboarding-screens/05-establecimiento-exito-preview.html`.

Ejecuta estos comandos desde la raíz del cliente para regenerar las capturas.

```sh
npm ci
npx playwright install chromium
node docs/onboarding-screens/capture-exito.mjs
```
