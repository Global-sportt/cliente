export const mockSetItem = 'globalsport.email';

export const mockEmail = 'ana@mock.test';

export const makeRouteInput = () => ({ from: '/panel/est-1/espacios' });

export const makeContrasenaInput = () => ({
  target: { value: 'frase-segura-123' },
});

export const makeInvalidCredentialsError = () => ({
  status: 401,
  code: 'INVALID_CREDENTIALS' as const,
  message: 'Correo o contraseña incorrectos',
});

export const makeCorreoElectronicoInput = () => ({
  target: { value: 'ana@mock.test' },
});

export const mockId = 'frase-segura-123';

export const makeCases = () => ([/^Nombres/, '  Ana  ']);

export const makeCases2 = () => ([/^Apellidos/, 'Pérez']);

export const makeCases3 = () => ([/^Cédula/, '1234567890']);

export const makeCases4 = () => ([/^Correo del usuario/, 'ana@mock.test']);

export const makeCases5 = () => ([/^Fecha de nacimiento/, '1990-05-17']);

export const makeCases6 = () => ([/^Sexo/, 'femenino']);

export const makeCases7 = () => ([/^Dirección de residencia/, 'Calle 10']);

export const makeInput = () => ({ target: { value: 'bOgOtA' } });

export const makeResidenceCitiesResponse = () => ([
  { code: '11001' as const, name: 'Bogotá', department: 'Bogotá D.C.' },
  { code: '05400' as const, name: 'La Unión', department: 'Antioquia' },
  { code: '52399' as const, name: 'La Unión', department: 'Nariño' },
]);

export const makeInput2 = () => ({ target: { value: 'la union' } });

export const makeKeyDown = () => ({ key: 'ArrowDown' });

export const makeKeyDown2 = () => ({ key: 'Enter' });

export const makeInput3 = () => ({ target: { value: 'abcdxyz' } });

export const makeLength = () => ({ length: 100 });

export const makeInput4 = () => ({ target: { value: 'Ciudad 99' } });

export const makeKeyDown3 = () => ({ key: 'Escape' });

export const makeRegisterResponse = () => ({ message: 'Cuenta creada.' });

export const makeInput5 = () => ({ target: { value: 'narino' } });

export const makeRegisterResponse2 = () => ({
  message: 'Cuenta creada.',
  dev: { verificationToken: 'token-123' },
});

export const makeEmailTakenError = () => ({
  status: 409,
  code: 'EMAIL_TAKEN' as const,
  message: 'Ese correo ya está registrado',
});

export const makeHttp200Response = () => ({ status: 200, data: [{ code: '11001' as const, name: 'Bogotá', department: 'Bogotá D.C.' }] });

export const makeTimeoutError = () => ({ error: 'timeout' as const });

export const makeForgotPasswordResponse = () => ({
  message: 'Te enviamos un enlace.',
  dev: { resetToken: 'reset-1' },
});

export const makeInternalError = () => ({ status: 500, code: 'INTERNAL' as const, message: 'Servicio no disponible' });

export const makeResetPasswordResponse = () => ({ message: 'ok' });

export const makeRepiteLaContrasenaInput = () => ({
  target: { value: 'frase-segura-124' },
});

export const makeTokenInvalidError = () => ({
  status: 400,
  code: 'TOKEN_INVALID' as const,
  message: 'El enlace ya expiró',
});

export const sampleData = {
  loginRoute: '/login',
  registroRoute: '/registro',
  department: 'Nariño',
  corta: 'corta',
  otra: 'otra',
  recuperarRoute: '/recuperar',
  resetPasswordRoute: '/reset-password',
  resetPasswordRoute2: '/reset-password?token=reset-1',
  verifyEmailRoute: '/verify-email',
  verifyEmailRoute2: '/verify-email?token=verify-1',
  verifyEmailRoute3: '/verify-email?token=verify-2',
} as const;
