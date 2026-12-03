const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i;

export const digitsOnly = (raw: string, maxLen?: number): string => {
  const value = raw.replace(/\D/g, '');
  return maxLen ? value.slice(0, maxLen) : value;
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

export const isValidEmail = (email: string): boolean => EMAIL_PATTERN.test(email.trim());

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