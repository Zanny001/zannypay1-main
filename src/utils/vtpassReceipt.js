export function mergeVtpassReceipt(transaction, receipt) {
  if (!transaction || !receipt) return transaction;
  return {
    ...transaction,
    status: receipt.status || transaction.status,
    category: receipt.category || transaction.category,
    providerStatus: receipt.providerStatus || transaction.providerStatus,
    providerRequestId: receipt.providerRequestId || receipt.requestId || transaction.providerRequestId,
    providerTransactionId: receipt.providerTransactionId || transaction.providerTransactionId,
    providerServiceId: receipt.serviceProvider || receipt.serviceId || transaction.providerServiceId,
    providerIdentifier: receipt.serviceIdentifier || transaction.providerIdentifier,
    providerVariationCode: receipt.variationCode || transaction.providerVariationCode,
    purchasedCode: receipt.purchasedCode || transaction.purchasedCode,
    customerIdentifier: receipt.customer || transaction.customerIdentifier,
    providerLastCheckedAt: receipt.providerLastCheckedAt || transaction.providerLastCheckedAt,
    reference: receipt.reference || transaction.reference,
    title: receipt.product || transaction.title,
  };
}
