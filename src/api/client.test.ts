import { AxiosError } from "axios";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, readCookie, request, shouldRetry } from "./client";

describe("ApiError", () => {
  it("expone code desde el problema", () => {
    const error = new ApiError(403, {
      status: 403,
      code: "PERMISSION_DENIED",
      message: "Sin permiso",
    });
    expect(error.code).toBe("PERMISSION_DENIED");
    expect(error.status).toBe(403);
    expect(error.name).toBe("ApiError");
  });
});

describe("normalización de errores de transporte", () => {
  it.each([
    ["ETIMEDOUT", "TIMEOUT"],
    ["ECONNABORTED", "TIMEOUT"],
    ["ERR_NETWORK", "NETWORK_ERROR"],
  ])("convierte %s en %s", async (axiosCode, apiCode) => {
    const result = request("/me", {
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
    const err = new ApiError(422, { status: 422, code: "X", message: "m" });
    expect(shouldRetry(0, err)).toBe(false);
  });

  it("reintenta una vez errores de red o 5xx", () => {
    expect(shouldRetry(0, new Error("network"))).toBe(true);
    expect(shouldRetry(1, new Error("network"))).toBe(false);
  });
  
  it.each(["NETWORK_ERROR", "TIMEOUT"])(
    "reintenta una vez errores %s",
    (code) => {
      const error = new ApiError(0, {
        status: 0,
        code,
        message: "Error temporal",
      });

      expect(shouldRetry(0, error)).toBe(true);
      expect(shouldRetry(1, error)).toBe(false);
    },
  );

  it("reintenta una vez errores 503", () => {
    const error = new ApiError(503, {
      status: 503,
      code: "SERVICE_UNAVAILABLE",
      message: "Servicio no disponible",
    });

    expect(shouldRetry(0, error)).toBe(true);
    expect(shouldRetry(1, error)).toBe(false);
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
    expect(readCookie("reservas_csrf")).toBe("abc 123");
    expect(readCookie("missing")).toBeUndefined();
  });
});
