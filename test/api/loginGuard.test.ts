/** @vitest-environment jsdom */
import {
  OWNER,
  makeHttp204Response,
  makeHttp200Session,
  mockEmail,
  mockPassword,
  makeHttp200Session2,
  mockEmail2,
} from './mocks/loginGuard.mock';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  currentSessionVersion,
  login,
  logout,
  setSessionListener,
} from '../../src/api/client';

import { installTransport, type TransportReply } from './mocks/testTransport.mock';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

/** Cede el turno hasta que la petición ya viajó (el adaptador no resuelve). */
async function until(predicate: () => boolean) {
  for (let attempt = 0; attempt < 50 && !predicate(); attempt += 1) {
    await new Promise((resolve) => {
      setTimeout(resolve, 1);
    });
  }
}

let transport: ReturnType<typeof installTransport>;

beforeEach(() => {
  transport = installTransport(() => (makeHttp204Response()));
});

afterEach(async () => {
  // Deja el módulo sin sesión instalada antes del siguiente caso.
  await logout();
  transport.restore();
});

describe('login automático del alta', () => {
  it('instala la sesión cuando el flujo sigue vivo y la versión no cambió', async () => {
    const listener = vi.fn();
    const stop = setSessionListener(listener);
    transport.setHandler(() => (makeHttp200Session()));

    try {
      const applied = await login(mockEmail, mockPassword, {
        sessionVersion: currentSessionVersion(),
        isActive: () => true,
      });

      expect(applied.user.id).toBe(OWNER.id);
      expect(listener).toHaveBeenCalledTimes(1);
      expect(listener).toHaveBeenCalledWith(
        expect.objectContaining({ accessToken: 'token-alta' }),
      );
    } finally {
      stop();
    }
  });

  it('no gasta la petición ni instala sesión si el alta ya se abandonó', async () => {
    const listener = vi.fn();
    const stop = setSessionListener(listener);
    transport.setHandler(() => (makeHttp200Session()));

    try {
      const error = await login(mockEmail, mockPassword, {
        sessionVersion: currentSessionVersion(),
        isActive: () => false,
      }).catch((failure: unknown) => failure);

      expect(error).toBeInstanceOf(ApiError);
      expect((error as ApiError).status).toBe(401);
      expect((error as ApiError).code).toBe('SESSION_CHANGED');
      expect(transport.requests).toHaveLength(0);
      expect(listener).not.toHaveBeenCalled();
    } finally {
      stop();
    }
  });

  it('no instala la sesión si el alta se abandona mientras el login viaja', async () => {
    const listener = vi.fn();
    const stop = setSessionListener(listener);
    const pending = deferred<TransportReply>();
    transport.setHandler(() => pending.promise);
    let alive = true;

    try {
      const started = login(mockEmail, mockPassword, {
        sessionVersion: currentSessionVersion(),
        isActive: () => alive,
      });
      await until(() => transport.requests.length === 1);

      // La persona salió del alta con la respuesta todavía en vuelo.
      alive = false;
      pending.resolve(makeHttp200Session());

      const error = await started.catch((failure: unknown) => failure);

      expect((error as ApiError).code).toBe('SESSION_CHANGED');
      expect(listener).not.toHaveBeenCalled();
    } finally {
      stop();
    }
  });

  it('no instala la sesión del alta si otra cuenta entró mientras el login viaja', async () => {
    const listener = vi.fn();
    const stop = setSessionListener(listener);
    const pending = deferred<TransportReply>();
    transport.setHandler((request) =>
      request.url === '/auth/logout' ? makeHttp204Response() : pending.promise,
    );

    try {
      const started = login(mockEmail, mockPassword, {
        sessionVersion: currentSessionVersion(),
        isActive: () => true,
      });
      await until(() => transport.requests.length === 1);

      // Otra cuenta cierra/abre sesión en la pestaña: la versión cambia.
      await logout();
      pending.resolve(makeHttp200Session());

      const error = await started.catch((failure: unknown) => failure);

      expect((error as ApiError).code).toBe('SESSION_CHANGED');
      // `logout()` avisa con `null`; la sesión del alta no se instala.
      expect(listener.mock.calls.some(([applied]) => applied !== null)).toBe(false);
    } finally {
      stop();
    }
  });

  it('el login manual instala la sesión sin guardia de flujo', async () => {
    const listener = vi.fn();
    const stop = setSessionListener(listener);
    transport.setHandler(() => (makeHttp200Session2()));

    try {
      const applied = await login(mockEmail2, mockPassword);

      expect(applied.user.id).toBe('u-manual');
      expect(listener).toHaveBeenCalledTimes(1);
    } finally {
      stop();
    }
  });
});
