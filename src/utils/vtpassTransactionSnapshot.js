export function buildVtpassTransactionSnapshot(receipt, fallback = {}) {
  if (!receipt) return null;
  const id = receipt.transactionId || receipt.id;
  if (!id) return null;

  const amount = Number(receipt.amount ?? fallback.amount ?? 0);
  const fee = Number(receipt.fee ?? 0);

  return {
    id,
    type: 'debit',
    category: receipt.category || fallback.category || 'bill_payment',
    title: receipt.product || fallback.title || 'Bill payment',
    subtitle: receipt.customer || 'Protected recipient',
    amount,
    fee,
    totalDebited: Number(receipt.totalDebited ?? amount + fee),
    status: receipt.status || 'pending',
    reference: receipt.reference || null,
    createdAt: receipt.createdAt || null,
    providerRequestId: receipt.providerRequestId || receipt.requestId || null,
    providerTransactionId: receipt.providerTransactionId || null,
    providerStatus: receipt.providerStatus || null,
    providerLastCheckedAt: receipt.providerLastCheckedAt || null,
    providerIdentifier: receipt.serviceIdentifier || null,
    providerServiceId: receipt.serviceId || null,
    providerVariationCode: receipt.variationCode || null,
    customerIdentifier: receipt.customer || null,
    purchasedCode: receipt.purchasedCode || null,
    serviceProvider: receipt.serviceProvider || null,
  };
}
