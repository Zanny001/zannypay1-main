const UNRESOLVED_TRANSACTION_STATUSES = new Set(['pending', 'processing']);
const UNRESOLVED_PROVIDER_STATUSES = new Set([
  'initiating',
  'pending',
  'processing',
  'otp',
  'received',
]);

export function isRecoverableExternalBankTransfer(transaction) {
  if (!transaction || typeof transaction !== 'object') return false;

  const category = String(transaction.category || '').toLowerCase();
  const type = String(transaction.type || '').toLowerCase();
  const transactionStatus = String(transaction.status || '').toLowerCase();
  const providerStatus = String(transaction.providerStatus || '').toLowerCase();

  return type === 'debit' &&
    category === 'external_bank_transfer' &&
    (UNRESOLVED_TRANSACTION_STATUSES.has(transactionStatus) ||
      UNRESOLVED_PROVIDER_STATUSES.has(providerStatus)) &&
    Boolean(transaction.reference || transaction.idempotencyKey);
}
