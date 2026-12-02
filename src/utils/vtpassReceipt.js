export function mergeVtpassReceipt(transaction, receipt) {
  if (!transaction || !receipt) return transaction;
  return {
    ...transaction,
    status: receipt.status || transaction.status,
    providerStatus: receipt.providerStatus || transaction.providerStatus,
    providerRequestId: receipt.requestId || transaction.providerRequestId,
    providerTransactionId: receipt.providerTransactionId || transaction.providerTransactionId,
    purchasedCode: receipt.purchasedCode || transaction.purchasedCode,
    customerIdentifier: receipt.customer || transaction.customerIdentifier,
    reference: receipt.reference || transaction.reference,
  };
}
