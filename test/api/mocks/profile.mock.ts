import { AVATAR_MAX_BYTES, type AvatarUploadTicket } from '../../../src/api/profile';

export const TICKET: AvatarUploadTicket = {
  uploadUrl: 'https://media.mock/users/u1/avatar/a1.png?X-Amz-Signature=abc',
  method: 'PUT',
  headers: { 'content-type': 'image/png' },
  key: 'users/u1/avatar/a1.png',
  publicUrl: 'https://media.mock/users/u1/avatar/a1.png',
  expiresAt: '2026-12-13T12:15:00.000Z',
  maxBytes: AVATAR_MAX_BYTES,
  sizeBytes: 2048,
};

export const makeFile = () => (['x']);

export const makeHttp200Null = () => ({ status: 200, data: null });

export const makeHttp201TICKET = () => ({ status: 201, data: TICKET });

export const makePresignAvatar = () => ({ contentType: 'image/png' as const, sizeBytes: 2048 });

export const makeHttp200Response = () => ({ status: 200 });

export const makeRealTicket = () => ({
  ...TICKET,
  sizeBytes: undefined,
  headers: { 'Content-Type': 'image/png', 'Content-Length': '2048' },
});

export const makeSummary = () => ({
  userId: 'u1',
  displayName: 'Ana',
  birthDate: '1995-04-23',
  avatarUrl: null,
  phone: null,
});

export const makeMyProfileInput = () => ({ birthDate: '1995-04-23' });

export const makeHttp204Response = () => ({ status: 204 });

export const mockEmail = 'first@example.test';

export const mockPassword = 'password';

export const mockEmail2 = 'second@example.test';

export const makeHttp200UserId = () => ({
  status: 200,
  data: {
    userId: 'first',
    displayName: 'Ana',
    birthDate: '1995-04-23',
    avatarUrl: null,
    phone: null,
  },
});

export const makeHttp200UserId2 = () => ({
    status: 200,
    data: {
      userId: 'u1',
      displayName: null,
      birthDate: null,
      avatarUrl: TICKET.publicUrl,
      phone: null,
    },
  });

export const mockDate = '2026-12-13T12:00:00.000Z';

export const mockBirthDateProblem = '1995-04-23';

export const mockBirthDateProblem2 = '1995-02-30';

export const mockBirthDateProblem3 = '2026-12-13';

export const mockBirthDateProblem4 = '2026-12-14';

export const mockBirthDateProblem5 = '2013-12-14';

export const mockBirthDateProblem6 = '2013-12-13';

export const sampleData = {
  imagePng: 'image/png',
  imageFileValue: 1024,
  applicationPdf: 'application/pdf',
  imageJpeg: 'image/jpeg',
  zero: 0,
  spaces: '  ',
  birthDateProblemInput: '23/04/1995',
} as const;
