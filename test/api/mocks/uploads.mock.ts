import { SPACE_IMAGE_MAX_BYTES, type UploadTicket } from '../../../src/api/uploads';

export const ticket: UploadTicket = {
  uploadUrl: 'https://r2.example.com/signed?X-Amz-Signature=abc',
  method: 'PUT',
  headers: { 'Content-Type': 'image/png' },
  key: 'establishments/est-1/spaces/space-1/uuid.png',
  publicUrl: 'https://cdn.example.com/establishments/est-1/spaces/space-1/uuid.png',
  expiresAt: '2026-12-05T12:15:00.000Z',
  maxBytes: SPACE_IMAGE_MAX_BYTES,
  // La firma cubre `content-length`: el cuerpo de la prueba pesa 3 bytes.
  sizeBytes: 3,
};

export const makeHttp204Response = () => ({ status: 204 });

export const makeHttp201Ticket = () => ({ status: 201, data: ticket });

export const makeFnResponse = () => ({ ok: true, status: 200 });

export const makeValidateImageFile = () => ({ type: 'image/png' as const, size: 1024 });

export const makeValidateImageFile2 = () => ({ type: 'image/webp' as const, size: 1024 });

export const makeValidateImageFile3 = () => ({ type: 'image/gif' as const, size: 1024 });

export const makeValidateImageFile4 = () => ({ type: 'image/png' as const, size: 0 });

export const mockEstablishmentId = 'est-1';

export const makePresignSpaceImage = () => ({
  spaceId: 'space-1',
  contentType: 'image/png' as const,
  sizeBytes: 2048,
});

export const makeUint8Array = () => ([1, 2, 3]);

export const makeBlob = () => ({ type: 'image/png' as const });

export const makeMockResponse = () => ({ ok: false, status: 403 });

export const makeUint8Array2 = () => ([1, 2]);

export const makeRealTicket = () => ({
  ...ticket,
  sizeBytes: undefined,
  headers: { 'Content-Type': 'image/png', 'Content-Length': '3' },
});

export const makeLegacy = () => ({
  ...ticket,
  sizeBytes: undefined,
  headers: { 'Content-Type': 'image/png' },
});

export const makeUint8Array3 = () => ([9]);

export const makeFile = () => ({
  type: 'image/png' as const,
});

export const mockUploadSpaceImage = 'space-1';

export const mockEmail = 'ana@example.test';

export const mockPassword = 'secreta';

export const mockEmail2 = 'bruno@example.test';

export const makeFile2 = () => (['hola']);

export const makeFile3 = () => ({ type: 'text/plain' as const });

export const makePresignEstablishmentImage = () => ({
  contentType: 'image/webp' as const,
  sizeBytes: 4096,
});

export const makePresignEstablishmentImage2 = () => ({
  contentType: 'image/png' as const,
  sizeBytes: 1024,
});

export const makeRunLateSessionSwitch = () => ({ url: '/establishments/est-1/uploads/images', method: 'post' as const });
