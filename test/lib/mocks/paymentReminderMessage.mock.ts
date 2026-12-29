export const makePaymentReminderMessageInput = () => ({
  codigo: 'BK-9',
  cancha: 'Central',
  sede: 'Norte',
  fecha: 'lunes',
  monto: '$1',
});

export const mockWriteMockPaymentReminderTemplate = 'est-1';

export const mockWriteMockPaymentReminderTemplate2 = 'est-2';

export const sampleData = {
  spaces: '   ',
  codigoCodigoEnCancha: 'Código {{codigo}} en {{cancha}}',
  holaCodigoDeEst1: 'Hola {{codigo}} de est-1',
  holaCodigoDeEst2: 'Hola {{codigo}} de est-2',
} as const;
