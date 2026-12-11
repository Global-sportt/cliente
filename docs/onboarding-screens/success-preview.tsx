import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { EstablishmentSuccess, RegistrationSuccess } from '../../src/components/OnboardingSuccess';
import '../../src/styles.css';

createRoot(document.getElementById('root')!).render(
  <BrowserRouter>
    {document.documentElement.dataset.preview === 'establishment' ? (
      <EstablishmentSuccess name="Cancha Norte" />
    ) : (
      <RegistrationSuccess email="usuario@ejemplo.com" message="Registro exitoso." />
    )}
  </BrowserRouter>,
);
