export const makeHttp200Rows = () => ({status:200,data:{rows:[],next:null}});

export const makeHttp200Count = () => ({status:200,data:{count:0,mrr:'0',arr:'0',debt:'0',history:[]}});

export const makeHttp200AmountMinor = () => ({status:200,data:{amountMinor:'44910'}});

export const makeHttp404Response = () => ({status:404});

export const makeCodigoDeCuponInput = () => ({target:{value:'ahorra'}});

export const makeHttp409Message = () => ({status:409, data:{message:'Cupón agotado'}});

export const makeCodigoDeCuponInput2 = () => ({target:{value:'agotado'}});

export const makeActiveStatus = () => ({status:200,data:{rows:[{
  id:'one',venue:'Centro',plan:'basic' as const,status:'active' as const,debt:'0',currency:'COP' as const,
}],next:null}});

export const makePaidStatus = () => ({status:200,data:{rows:[{
  id:'paid1',reference:'r1',status:'paid' as const,currency:'COP' as const,amountMinor:'49900',statementFeeMinor:null,
  createdAt:'2027-01-01',attempt:1,method:'DaviPay' as const,
}],next:null}});

export const makeHttp200Count2 = () => ({status:200,data:{count:1,mrr:'49900',arr:'598800',debt:'0',history:[]}});

export const makeHttp200Response = () => ({status:200,data:[]});

export const makeHttp200StatementFeeMinor = () => ({status:200,data:{statementFeeMinor:'1200'}});

export const makeComisionEnPesosColombianosInput = () => ({target:{value:'1200'}});

export const makeCases = () => ([['Código','test'],['Desde','2030-01-01'],['Hasta','2030-01-31'],
  ['Descuento (%)','15'],['Usos totales','3']]);

export const sampleData = {
  viewInput: '44910',
} as const;
