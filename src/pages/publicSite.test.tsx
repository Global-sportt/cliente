/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactElement } from 'react';
import { PublicShell } from '../components/public/PublicShell';
import { AboutPage } from './public/AboutPage';
import { ContactPage } from './public/ContactPage';
import { FaqPage } from './public/FaqPage';
import { HowItWorksPage } from './public/HowItWorksPage';
import { JoinPage } from './public/JoinPage';
import { LegalPage } from './public/LegalPage';
import { UseAppPage } from './public/UseAppPage';
import { WelcomePage } from './public/WelcomePage';
import { FAQ_ITEMS } from '../public/faq';
import { CREATE_ESTABLISHMENT_CTA_PATH } from '../public/siteConfig';
import { CREATE_ESTABLISHMENT_PATH } from '../auth/managedEstablishments';

/**
 * Comportamiento del sitio público: bienvenida, quiénes somos, cómo funciona,
 * únete, FAQ, contacto, usar la app y documentos legales versionados.
 *
 * Regla central: la interfaz no inventa datos ni confirma envíos que no
 * ocurrieron. Sin configuración se muestra el estado pendiente; el
 * agradecimiento del formulario solo aparece tras un envío exitoso.
 */

const ENV_KEYS = [
  'VITE_SITE_CONTACT_EMAIL',
  'VITE_SITE_WHATSAPP',
  'VITE_SITE_HOURS',
  'VITE_SITE_LOCATION',
  'VITE_JOIN_LEADS_ENDPOINT',
  'VITE_APP_IOS_URL',
  'VITE_APP_ANDROID_URL',
  'VITE_APP_WEB_URL',
] as const;

function renderIn(ui: ReactElement, path = '/') {
  return render(<MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>);
}

beforeEach(() => {
  ENV_KEYS.forEach((key) => vi.stubEnv(key, ''));
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('bienvenida', () => {
  it('presenta el valor del producto y sus CTA sin datos inventados', () => {
    renderIn(<WelcomePage />);

    expect(screen.getByRole('heading', { level: 1, name: /reserva tu cancha/i })).toBeTruthy();
    expect(screen.getByText('Servicios')).toBeTruthy();
    expect(screen.getByRole('heading', { name: /todo el ciclo de la reserva/i })).toBeTruthy();
    expect(screen.getByRole('heading', { name: /de la búsqueda a la cancha/i })).toBeTruthy();
    expect(screen.getByRole('heading', { name: /tu operación, ordenada/i })).toBeTruthy();

    const joinLinks = screen.getAllByRole('link', { name: /unir|sede/i });
    expect(joinLinks.some((link) => link.getAttribute('href') === '/unete')).toBe(true);
  });
});

describe('quiénes somos y cómo funciona', () => {
  it('quienes-somos tiene un solo h1 y secciones descriptivas', () => {
    renderIn(<AboutPage />);

    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/canchas disponibles/i);
    expect(screen.getAllByRole('heading', { level: 2 }).length).toBeGreaterThan(0);
  });

  it('como-funciona separa el recorrido del jugador y del dueño', () => {
    renderIn(<HowItWorksPage />);

    expect(screen.getByRole('heading', { name: /dos recorridos/i })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Jugador' }).getAttribute('href')).toBe('#jugador');
    expect(screen.getByRole('link', { name: 'Dueño de sede' }).getAttribute('href')).toBe(
      '#dueno',
    );
  });
});

describe('marco público y pie legal', () => {
  it('enlaza los cinco documentos legales con su versión', () => {
    renderIn(
      <PublicShell>
        <p>Contenido</p>
      </PublicShell>,
    );

    const legal = screen.getByRole('navigation', { name: 'Legal' });
    const links = Array.from(legal.querySelectorAll('a'));
    expect(links).toHaveLength(5);
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/terminos',
      '/privacidad',
      '/tratamiento-de-datos',
      '/pagos',
      '/cancelaciones',
    ]);
    links.forEach((link) => expect(link.textContent).toMatch(/v0\.1/));
  });

  it('no muestra canales de contacto que no estén configurados', () => {
    renderIn(
      <PublicShell>
        <p>Contenido</p>
      </PublicShell>,
    );

    expect(screen.queryByRole('link', { name: /whatsapp/i })).toBeNull();
    expect(document.querySelector('a[href^="mailto:"]')).toBeNull();
  });

  it('muestra en el pie el correo y el WhatsApp configurados', () => {
    vi.stubEnv('VITE_SITE_CONTACT_EMAIL', 'hola@globalsport.test');
    vi.stubEnv('VITE_SITE_WHATSAPP', '573001112233');

    renderIn(
      <PublicShell>
        <p>Contenido</p>
      </PublicShell>,
    );

    const email = screen.getByRole('link', { name: 'hola@globalsport.test' });
    expect(email.getAttribute('href')).toBe('mailto:hola@globalsport.test');
    const whatsapp = screen.getByRole('link', { name: /whatsapp/i });
    expect(whatsapp.getAttribute('href')).toContain('wa.me/573001112233');
    expect(whatsapp.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('abre y cierra el menú móvil, incluso con Escape', () => {
    renderIn(
      <PublicShell>
        <p>Contenido</p>
      </PublicShell>,
    );

    const menu = screen.getByRole('button', { name: 'Menú' });
    expect(menu.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(menu);
    expect(screen.getByRole('button', { name: 'Cerrar' }).getAttribute('aria-expanded')).toBe(
      'true',
    );

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.getByRole('button', { name: 'Menú' }).getAttribute('aria-expanded')).toBe(
      'false',
    );
  });
});

describe('usar la app', () => {
  it('marca «Próximamente» cada plataforma sin URL', () => {
    renderIn(<UseAppPage />);

    expect(screen.getAllByText('Próximamente')).toHaveLength(3);
    expect(document.querySelector('a[href^="http"]')).toBeNull();
  });

  it('abre en pestaña nueva con noopener cuando hay URL', () => {
    vi.stubEnv('VITE_APP_IOS_URL', 'https://apps.apple.com/app/id1');
    renderIn(<UseAppPage />);

    const link = screen.getByRole('link', { name: /abrir ios/i });
    expect(link.getAttribute('href')).toBe('https://apps.apple.com/app/id1');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    expect(screen.getAllByText('Próximamente')).toHaveLength(2);
  });
});

describe('contacto', () => {
  it('declara los canales pendientes cuando no hay configuración', () => {
    renderIn(<ContactPage />);

    expect(
      screen.getByRole('heading', { name: /canales de contacto aún no están publicados/i }),
    ).toBeTruthy();
  });

  it('muestra correo, WhatsApp y horario configurados', () => {
    vi.stubEnv('VITE_SITE_CONTACT_EMAIL', 'hola@globalsport.co');
    vi.stubEnv('VITE_SITE_WHATSAPP', '300 123 4567');
    vi.stubEnv('VITE_SITE_HOURS', 'Lunes a viernes, 8:00 a 18:00');

    renderIn(<ContactPage />);

    expect(screen.getByRole('link', { name: 'hola@globalsport.co' })).toBeTruthy();
    const whatsapp = screen.getByRole('link', { name: /escribir por whatsapp/i });
    expect(whatsapp.getAttribute('href')).toBe(
      `https://wa.me/573001234567?text=${encodeURIComponent('Hola, quiero información de Global Sport.')}`,
    );
    expect(whatsapp.getAttribute('rel')).toBe('noopener noreferrer');
    expect(screen.getByText('Lunes a viernes, 8:00 a 18:00')).toBeTruthy();
    expect(screen.getByText(/número publicado: 300 123 4567/i)).toBeTruthy();
  });
});

describe('preguntas frecuentes', () => {
  it('lista todas las preguntas con su ancla', () => {
    renderIn(<FaqPage />, '/faq');

    expect(screen.getByText(FAQ_ITEMS[0]!.question)).toBeTruthy();
    expect(document.querySelector('article#llave-que-es')).not.toBeNull();
    expect(
      screen.getByRole('link', { name: new RegExp(`enlace a la pregunta: ${FAQ_ITEMS[0]!.question}`, 'i') }).getAttribute('href'),
    ).toBe('#llave-que-es');
  });

  it('filtra por texto y muestra el estado vacío sin coincidencias', () => {
    renderIn(<FaqPage />, '/faq');
    const search = screen.getByLabelText('Buscar en las preguntas');

    fireEvent.change(search, { target: { value: 'tarjeta' } });
    expect(screen.queryByText(FAQ_ITEMS[0]!.question)).toBeNull();
    expect(screen.getByText(/preguntas encontradas|1 pregunta encontrada/)).toBeTruthy();

    fireEvent.change(search, { target: { value: 'helicoptero' } });
    expect(
      screen.getByRole('heading', { name: /no encontramos preguntas con ese filtro/i }),
    ).toBeTruthy();
  });
});

describe('documentos legales', () => {
  it('muestra versión, estado de revisión y puntos pendientes', () => {
    renderIn(<LegalPage slug="terminos" />, '/terminos');

    expect(screen.getByRole('heading', { level: 1, name: 'Términos y condiciones' })).toBeTruthy();
    expect(screen.getAllByText('v0.1').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Borrador · pendiente de revisión legal').length).toBeGreaterThan(0);
    expect(screen.getByRole('heading', { name: 'Historial de versiones' })).toBeTruthy();
    expect(screen.getAllByText(/pendiente de revisión legal/i).length).toBeGreaterThan(0);
  });

  it('informa cuando el documento no existe', () => {
    renderIn(<LegalPage slug="inexistente" />, '/inexistente');

    expect(screen.getByRole('heading', { name: /no encontramos ese documento/i })).toBeTruthy();
  });
});

describe('crear establecimiento', () => {
  it('el CTA público abre el alta real de sede, sin redirección intermedia', () => {
    expect(CREATE_ESTABLISHMENT_CTA_PATH).toBe(CREATE_ESTABLISHMENT_PATH);

    renderIn(
      <Routes>
        <Route path={CREATE_ESTABLISHMENT_PATH} element={<p>Alta de sede</p>} />
      </Routes>,
      CREATE_ESTABLISHMENT_CTA_PATH,
    );

    expect(screen.getByText('Alta de sede')).toBeTruthy();
  });
});

describe('únete como sede', () => {
  function fillValidForm() {
    fireEvent.change(screen.getByLabelText('Nombre del negocio'), {
      target: { value: 'Canchas El Estadio' },
    });
    fireEvent.change(screen.getByLabelText('Ciudad'), { target: { value: 'Medellín' } });
    fireEvent.click(screen.getByLabelText('Fútbol'));
    fireEvent.change(screen.getByLabelText('Nombre de la persona de contacto'), {
      target: { value: 'Ana Pérez' },
    });
    fireEvent.change(screen.getByLabelText('Teléfono o WhatsApp'), {
      target: { value: '3001112233' },
    });
    fireEvent.change(screen.getByLabelText('Correo de contacto'), {
      target: { value: 'ana@sede.co' },
    });
    fireEvent.click(screen.getByLabelText(/autorizo el tratamiento/i));
  }

  it('bloquea el envío sin datos, sin deporte y sin autorización', async () => {
    renderIn(<JoinPage />, '/unete');

    fireEvent.click(screen.getByRole('button', { name: /enviar solicitud/i }));

    await waitFor(() => {
      expect(screen.getByText('Escribe el nombre del negocio.')).toBeTruthy();
      expect(screen.getByText('Elige al menos un deporte.')).toBeTruthy();
      expect(screen.getByText(/necesitamos tu autorización/i)).toBeTruthy();
    });
    expect(screen.queryByText(/gracias, ya tenemos tus datos/i)).toBeNull();
  });

  it('sin destino configurado ofrece los canales en vez de agradecer', async () => {
    renderIn(<JoinPage />, '/unete');
    fillValidForm();

    fireEvent.click(screen.getByRole('button', { name: /enviar solicitud/i }));

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /el envío en línea todavía no está habilitado/i }),
      ).toBeTruthy();
    });
    expect(screen.queryByText(/gracias, ya tenemos tus datos/i)).toBeNull();
  });

  it('agradece solo cuando el envío configurado responde bien', async () => {
    vi.stubEnv('VITE_JOIN_LEADS_ENDPOINT', 'https://api.globalsport.co/public/leads');
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 201 });
    vi.stubGlobal('fetch', fetchMock);

    renderIn(<JoinPage />, '/unete');
    fillValidForm();
    fireEvent.click(screen.getByRole('button', { name: /enviar solicitud/i }));

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /gracias, ya tenemos tus datos/i }),
      ).toBeTruthy();
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]![0]).toBe('https://api.globalsport.co/public/leads');
  });

  it('informa el error del servidor y no agradece', async () => {
    vi.stubEnv('VITE_JOIN_LEADS_ENDPOINT', 'https://api.globalsport.co/public/leads');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 500 }));

    renderIn(<JoinPage />, '/unete');
    fillValidForm();
    fireEvent.click(screen.getByRole('button', { name: /enviar solicitud/i }));

    await waitFor(() => {
      expect(screen.getByText(/HTTP 500/)).toBeTruthy();
    });
    expect(screen.queryByText(/gracias, ya tenemos tus datos/i)).toBeNull();
  });
});
