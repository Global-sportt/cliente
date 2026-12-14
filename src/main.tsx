import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { AuthProvider } from './auth/AuthProvider';
import { ToastProvider } from './components/ToastProvider';
import { installPaymentFlowMock } from './mocks/paymentFlow';
import './styles.css';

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
              <App />
            </ToastProvider>
          </AuthProvider>
        </BrowserRouter>
      </QueryClientProvider>
    </StrictMode>,
  );
}

void boot();
