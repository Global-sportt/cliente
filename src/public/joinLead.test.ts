import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  JOIN_CONSENT_VERSION,
  joinLeadMessage,
  joinLeadSchema,
  submitJoinLead,
  toJoinLeadPayload,
  type JoinLeadValues,
} from './joinLead';

const validValues: JoinLeadValues = {
  businessName: '  Canchas El Estadio ',
  city: ' Medellín ',
  sports: ['futbol', 'padel'],
  contactName: ' Ana Pérez ',
  contactEmail: ' ana@sede.co ',
  contactPhone: ' +57 300 111 2233 ',
  consent: true,
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('joinLeadSchema', () => {
  it('acepta una solicitud completa', () => {
    expect(joinLeadSchema.safeParse(validValues).success).toBe(true);
  });

  it('exige la autorización de tratamiento de datos', () => {
    const result = joinLeadSchema.safeParse({ ...validValues, consent: false });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toMatch(/autorización/i);
    }
  });

  it('exige al menos un deporte', () => {
    const result = joinLeadSchema.safeParse({ ...validValues, sports: [] });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toMatch(/deporte/i);
    }
  });

  it('valida el correo de contacto', () => {
    const result = joinLeadSchema.safeParse({ ...validValues, contactEmail: 'no-es-correo' });
    expect(result.success).toBe(false);
  });

  it('rechaza un nombre de negocio vacío', () => {
    const result = joinLeadSchema.safeParse({ ...validValues, businessName: '   ' });
    expect(result.success).toBe(false);
  });
});

describe('toJoinLeadPayload', () => {
  it('recorta los campos y fija versión y origen de la autorización', () => {
    const payload = toJoinLeadPayload(validValues);

    expect(payload).toEqual({
      businessName: 'Canchas El Estadio',
      city: 'Medellín',
      sports: ['futbol', 'padel'],
      contactName: 'Ana Pérez',
      contactEmail: 'ana@sede.co',
      contactPhone: '+57 300 111 2233',
      consent: true,
      consentVersion: JOIN_CONSENT_VERSION,
      source: 'web:/unete',
    });
  });
});

describe('submitJoinLead', () => {
  it('no simula un envío cuando el destino no está configurado', async () => {
    const fetchImpl = vi.fn();

    await expect(submitJoinLead(validValues, { endpoint: null, fetchImpl })).resolves.toBe(
      'not-configured',
    );
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('envía el payload por POST al destino configurado', async () => {
    const fetchImpl = vi.fn().mockResolvedValue({ ok: true, status: 201 });

    await expect(
      submitJoinLead(validValues, {
        endpoint: 'https://api.globalsport.co/public/leads',
        fetchImpl: fetchImpl as unknown as typeof fetch,
      }),
    ).resolves.toBe('sent');

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.globalsport.co/public/leads');
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({ 'Content-Type': 'application/json' });
    expect(JSON.parse(String(init.body))).toMatchObject({
      businessName: 'Canchas El Estadio',
      consent: true,
      consentVersion: JOIN_CONSENT_VERSION,
      source: 'web:/unete',
    });
  });

  it('propaga el fallo del servidor en vez de dar la solicitud por recibida', async () => {
    const fetchImpl = vi.fn().mockResolvedValue({ ok: false, status: 500 });

    await expect(
      submitJoinLead(validValues, {
        endpoint: 'https://api.globalsport.co/public/leads',
        fetchImpl: fetchImpl as unknown as typeof fetch,
      }),
    ).rejects.toThrow(/HTTP 500/);
  });
});

describe('joinLeadMessage', () => {
  it('resume la solicitud en el mismo orden en que se pidió', () => {
    const message = joinLeadMessage(validValues);

    expect(message).toContain('Negocio: Canchas El Estadio');
    expect(message).toContain('Ciudad: Medellín');
    expect(message).toContain('Deportes: Fútbol, Pádel');
    expect(message).toContain('Contacto: Ana Pérez');
    expect(message).toContain('Correo: ana@sede.co');
    expect(message).toContain('Teléfono: +57 300 111 2233');
  });
});
