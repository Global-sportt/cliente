export const mockEmail = '  ana@mock.test  ';

export const mockInvalidEmail = 'sin-arroba';

export const makeOversizedEmailName = () => ('a'.repeat(250));

export const mockMinimumPassword = '123456789012';

export const mockShortPassword = 'corta';

export const makeOversizedPassword = () => ('x'.repeat(129));

export const makeLogin = () => ({ email: 'ana@mock.test', password: 'secreta' });

export const makeLoginWithoutPassword = () => ({ email: 'ana@mock.test', password: '' });

export const makeRegistration = () => ({
  firstName: '  Ana  ',
  lastName: 'Pérez',
  nationalId: '1234567890',
  email: 'ana@mock.test',
  residenceAddress: 'Calle 10',
  residenceCountry: 'CO',
  residenceCityCode: '11001',
  birthDate: '1990-05-17',
  sex: 'femenino' as const,
  password: '123456789012',
  confirmPassword: '123456789012',
});

export const mockConfirmPassword = 'otra-cosa-123';

export const makeLongInput3 = () => ('x'.repeat(81));

export const makeSafeParse3 = () => ({ email: 'ana@mock.test' });

export const makeSafeParse4 = () => ({ email: 'nope' });

export const makeSafeParse5 = () => ({ template: '  Hola  ' });

export const makeSafeParse6 = () => ({ template: '  ' });

export const makeSafeParse7 = () => ({
  password: '123456789012',
  confirmPassword: '123456789012',
});

export const makeSafeParse8 = () => ({
  password: '123456789012',
  confirmPassword: '123456789013',
});

export const makeVenue = () => ({
  name: '  Cancha Norte  ',
  slug: 'cancha-norte',
  timezone: 'America/Bogota',
  currency: 'cop' as const,
  transferKey: '  llave-segura-2026  ',
});

export const makeVenue2 = () => ({
  name: 'Cancha Norte',
  slug: 'cancha-norte',
  address: 'Calle 1 #2-3',
  city: 'Bogotá',
  contactEmail: 'ana@mock.test',
  contactPhone: '3001112233',
  sport: 'futbol' as const,
  transferKey: 'llave-segura-2026',
  currency: 'COP' as const,
});

export const makeAccount = () => ({
  nationalId: '1012345678',
  email: 'camila@mock.test',
  displayName: 'Camila Ríos',
  password: 'frase-larga-2026',
  confirmPassword: 'frase-larga-2026',
  terms: true,
});

export const mockConfirmPassword2 = 'otra-frase-2026';

export const sampleData = {
  timezone: 'Marte/Olympus',
  currency: 'PESOS',
  currency2: '',
} as const;
