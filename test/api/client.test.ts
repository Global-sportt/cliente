import {
  sampleData,
  makePermissionDeniedError,
  makeCases,
  makeXError,
  makeCases2,
  makeServiceUnavailableError,
} from './mocks/client.mock';
import { AxiosError } from "axios";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, readCookie, request, shouldRetry } from "../../src/api/client";

describe("ApiError", () => {
  it("expone code desde el problema", () => {
    const error = new ApiError(403, makePermissionDeniedError());
    expect(error.code).toBe("PERMISSION_DENIED");
    expect(error.status).toBe(403);
    expect(error.name).toBe("ApiError");
  });
});

describe("normalización de errores de transporte", () => {
  it.each(makeCases())("convierte %s en %s", async (axiosCode, apiCode) => {
    const result = request(sampleData.meRoute, {
      adapter: async (config) => {
        throw new AxiosError("Error de transporte", axiosCode, config);
      },
    });

    await expect(result).rejects.toBeInstanceOf(ApiError);
    await expect(result).rejects.toMatchObject({ status: 0, code: apiCode });
  });
});

describe("shouldRetry", () => {
  it("no reintenta errores 4xx ApiError", () => {
    const err = new ApiError(422, makeXError());
    expect(shouldRetry(sampleData.zero, err)).toBe(false);
  });

  it("reintenta una vez errores de red o 5xx", () => {
    expect(shouldRetry(sampleData.zero, new Error("network"))).toBe(true);
    expect(shouldRetry(sampleData.shouldRetryValue, new Error("network"))).toBe(false);
  });

  it.each(makeCases2())(
    "reintenta una vez errores %s",
    (code) => {
      const error = new ApiError(0, {
        status: 0,
        code,
        message: sampleData.message,
      });

      expect(shouldRetry(sampleData.zero, error)).toBe(true);
      expect(shouldRetry(sampleData.shouldRetryValue, error)).toBe(false);
    },
  );

  it("reintenta una vez errores 503", () => {
    const error = new ApiError(503, makeServiceUnavailableError());

    expect(shouldRetry(sampleData.zero, error)).toBe(true);
    expect(shouldRetry(sampleData.shouldRetryValue, error)).toBe(false);
  });
});

describe("readCookie", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("lee cookies por nombre", () => {
    vi.stubGlobal("document", {
      cookie: "reservas_csrf=abc%20123; other=x",
    });
    expect(readCookie(sampleData.reservasCsrf)).toBe("abc 123");
    expect(readCookie(sampleData.missing)).toBeUndefined();
  });
});
