export const makeMockedResponse = () => ({ amountMinor:'44910' });

export const makeCodigoDeCuponInput = () => ({target:{value:'renueva'}});

export const makeNetworkErrorError = () => ({ status: 0, code: 'NETWORK_ERROR' as const, message: 'Sin conexión.' });

export const makeCouponUnavailableError = () => ({ status: 409, code: 'COUPON_UNAVAILABLE' as const, message: 'Cupón no disponible.' });

export const makeCases = () => ([['Código','test'],['Desde','2030-01-01'],['Hasta','2030-01-31'],
  ['Descuento (%)','15'],['Usos totales','3']]);
