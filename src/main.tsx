import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { FullPageLoader } from './components/FullPageLoader';
import { AuthProvider } from './auth/AuthProvider';
import { ToastProvider } from './components/ToastProvider';
import { installPaymentFlowMock } from './mocks/paymentFlow';
import './styles.css';

// La restauración de sesión y la descarga de la pantalla inicial pueden avanzar en paralelo.
const App = lazy(() => import('./App'));
const RegisterPage = lazy(() =>
  import('./pages/RegisterPage').then(({ RegisterPage }) => ({ default: RegisterPage })),
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

/**
 * El flujo de pago simulado (store en memoria, seeds `MOCK-DEMO` y UUIDs fijos)
 * entra solo en desarrollo y por `import()`: al compilar, la rama se elimina y
 * el bundle de producción no arrastra ese módulo. Se instala antes de montar
 * React para que `paymentFlow()` responda desde el primer render.
 */
async function boot(): Promise<void> {
  if (import.meta.env.DEV) {
    installPaymentFlowMock(await import('./mocks/paymentFlowMock'));
  }

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <AuthProvider>
            <ToastProvider>
              <Suspense fallback={<FullPageLoader />}>
                <Routes>
                  <Route path="/registro" element={<RegisterPage />} />
                  <Route path="*" element={<App />} />
                </Routes>
              </Suspense>
            </ToastProvider>
          </AuthProvider>
        </BrowserRouter>
      </QueryClientProvider>
    </StrictMode>,
  );
}

void boot();
