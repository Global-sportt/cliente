# Pruebas del cliente

La ruta del archivo refleja el módulo que se prueba. Por ejemplo, para
`src/components/geo/VenueReviews.tsx` usa estos archivos.

- `test/components/geo/VenueReviews.test.tsx` para la interacción con el formulario.
- `test/components/geo/VenueReviews.transport.test.tsx` para los casos con el cliente HTTP real y transporte simulado.
- `test/components/geo/mocks/VenueReviews.mock.ts` para las reseñas, respuestas y entradas del formulario.

Las pruebas del enrutador están en `test/app/`. Las de los módulos de demostración
de `src/mocks/` se encuentran en `test/mocks/`. La configuración de Vitest carga
`test/setup.ts` antes de cada archivo.

## Datos de prueba

Guarda los datos ficticios, las respuestas HTTP y las tablas de casos en
`mocks/<nombre>.mock.ts` dentro del módulo. Usa nombres que describan el escenario.
Si varias suites comparten los mismos datos, impórtalos del módulo que los define.
Por ejemplo, los perfiles compartidos viven en `test/auth/mocks/users.mock.ts`.

Exporta funciones que devuelvan objetos nuevos si el caso modifica datos.
Mantén en la prueba la preparación de los espías, las acciones del usuario,
los selectores y las expectativas independientes. No uses el valor devuelto por
el código probado para generar su propia expectativa.

El transporte de Axios está en `test/api/mocks/testTransport.mock.ts`.
Restaura el transporte y limpia el estado compartido al terminar cada caso.
Los módulos de la aplicación en `src/` no deben importar archivos de `test/`.

## Ejecución

```sh
npm test
npm test -- test/components/geo
npm run typecheck
npm run coverage:sonar
```

La prueba de pago usa una compilación local y las respuestas simuladas de
`test/smoke/mocks/bookingPayment.mock.mjs`. Para ejecutarla por primera vez usa
los siguientes comandos.

```sh
npx playwright install chromium
npm run build
npm run smoke:booking-payment
```
