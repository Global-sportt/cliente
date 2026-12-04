import { digitsOnly } from './digits';

export { digitsOnly };

const hasValidEmailShape = (email: string): boolean => {
  if (!email || email.includes(' ')) return false;
  const at = email.indexOf('@');
  if (at < 1 || at !== email.lastIndexOf('@')) return false;
  const domain = email.slice(at + 1);
  const dot = domain.indexOf('.');
  if (dot < 1 || dot === domain.length - 1) return false;
  return domain.slice(dot + 1).length >= 2;
};

export const formatCardExpiry = (raw: string): string => {
  const digits = digitsOnly(raw, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
};

export const formatPhoneDisplay = (raw: string): string => {
  const d = digitsOnly(raw, 10);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)} ${d.slice(3)}`;
  return `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}`;
};

export const isValidEmail = (email: string): boolean => hasValidEmailShape(email.trim());

export const validateNationalDocument = (
  docType: string,
  docNumber: string,
): string | null => {
  const digits = digitsOnly(docNumber);
  if (!digits) return 'Ingresa el número de documento (solo números).';
  if (docType === 'NIT') {
    if (digits.length < 9 || digits.length > 15) {
      return 'El NIT debe tener entre 9 y 15 dígitos.';
    }
    return null;
  }
  if (digits.length < 6 || digits.length > 12) {
    return 'La cédula debe tener entre 6 y 12 dígitos.';
  }
  return null;
};

export const validateCardExpiry = (expiry: string): string | null => {
  const match = /^(\d{2})\/(\d{2})$/.exec(expiry.trim());
  if (!match) return 'Usa el formato MM/AA para el vencimiento.';
  const month = Number(match[1]);
  const year = Number(match[2]);
  if (month < 1 || month > 12) return 'Mes de vencimiento inválido.';
  const now = new Date();
  const currentYY = now.getFullYear() % 100;
  if (year < currentYY || (year === currentYY && month < now.getMonth() + 1)) {
    return 'La tarjeta está vencida.';
  }
  return null;
};