const row = {
  id: 'one',
  venue: 'Sede central',
  plan: 'basic',
  status: 'grace',
  end: null,
  grace: null,
  debt: '49900',
  currency: 'COP',
  incident: null,
};

export const makeBillingCsv = () => ([{ ...row, venue: ' =SUM("1")' }]);

export const makeRowsAndNext = () => ({ rows: [row], next: null });

export const makeHistoryAndCount = () => ({ history: [], count: 1, debt: '49900', mrr: '49900', arr: '598800' });

export const makeRowsAndNext2 = () => ({ rows: [], next: null });

export const makeInput = () => ({ target: { value: 'transfer' } });

export const makeNetworkErrorError = () => ({
  status: 0,
  code: 'NETWORK_ERROR' as const,
  message: 'No pudimos conectar con el servidor.',
});

export const makeRowsAndNext3 = () => ({ rows: [row], next: 'cursor-2' });

export const makeHistoryAndCount2 = () => ({ history: [], count: 1, debt: '0', mrr: '0', arr: '0' });

export const makeRowsAndNext4 = () => ({rows:[{...row,paymentPeriodId:'period-1'}],next:null});

export const makeHistoryAndDebt = () => ({history:[],debt:'0',count:1,mrr:'0',arr:'0',
  settlement:{gross:'0',net:'0',fees:'0',missing:1}});

export const makePaidRows = () => ({rows:[{
  id:'paid1',reference:'r1',status:'paid' as const,currency:'COP' as const,amountMinor:'49900',statementFeeMinor:null,
  createdAt:'2027-01-01',attempt:1,method:'DaviPay' as const,
}],next:null});

export const makeInput2 = () => ({target:{value:'50000'}});

export const makeInput3 = () => ({target:{value:'1200'}});
