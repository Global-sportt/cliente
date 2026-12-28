export const REQUIRED_TOPICS = ['llave', 'tarjeta', 'recordatorios', 'cancelacion', 'enlace-de-pago'];

export const mockNormalizeFaqText = 'Cancelación';

export const mockNormalizeFaqText2 = 'LLAVE';

export const makeFilterFaqItems = () => ({ topic: 'tarjeta' as const });

export const makeFilterFaqItems2 = () => ({ query: 'cancelacion' });

export const makeFilterFaqItems3 = () => ({ query: 'recordatorio' });

export const makeFilterFaqItems4 = () => ({ query: 'llave', topic: 'llave' as const });

export const makeFilterFaqItems5 = () => ({ query: 'llave', topic: 'tarjeta' as const });

export const makeFilterFaqItems6 = () => ({ query: 'helicoptero' });
