export const moneyCases = [
  { currency: 'CLF', input: '1.2345', minor: 12345, major: 1.2345, decimals: 4 },
  { currency: 'COP', input: '45000', minor: 45000, major: 45000, decimals: 0 },
  { currency: 'USD', input: '12.34', minor: 1234, major: 12.34, decimals: 2 },
  { currency: 'JPY', input: '1000', minor: 1000, major: 1000, decimals: 0 },
  { currency: 'KWD', input: '1.234', minor: 1234, major: 1.234, decimals: 3 },
];
export const invalidCop = ['45000.50', '-1', 'Infinity', '9007199254740992'];

export const exactMoneyTextCases = [
 { minor: '-5', currency: 'USD', text: '-0.05' },
 { minor: '0', currency: 'COP', text: '0' },
];
