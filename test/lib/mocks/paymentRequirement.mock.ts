export const makePendingPaymentPaymentRequirement = () => ({ status: 'pending_payment' as const, paymentMethod: 'card' as const });

export const makePendingPaymentPaymentRequirement2 = () => ({ status: 'pending_payment' as const, paymentMethod: 'transfer' as const });

export const makePendingPaymentPaymentRequirement3 = () => ({ status: 'pending_payment' as const, paymentMethod: 'cash' as const });

export const makeConfirmedPaymentRequirement = () => ({ status: 'confirmed' as const, paymentMethod: 'card' as const });

export const makePendingPaymentPaymentRequirement4 = () => ({ status: 'pending_payment' as const });

export const makeConfirmedShowsTransferKey = () => ({ status: 'confirmed' as const, paymentMethod: 'transfer' as const });
