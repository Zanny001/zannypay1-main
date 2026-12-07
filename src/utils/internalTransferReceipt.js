// Receipt helpers for the sender-side leg of a ZannyPay wallet-to-wallet transfer.
// The backend persists the beneficiary name in the transaction title and the
// exact identifier entered by the sender in recipientAccount.
export function isInternalZannyTransfer(transaction = {}) {
  return String(transaction.category || '').toLowerCase() === 'transfer'
    && String(transaction.type || '').toLowerCase() === 'debit';
}

export function getInternalTransferRecipientName(transaction = {}) {
  const explicitName = typeof transaction.recipientName === 'string'
    ? transaction.recipientName.trim()
    : '';
  if (explicitName) return explicitName;
  const title = String(transaction.title || '').trim();
  const match = title.match(/^Transfer to\\s+(.+)$/i);
  return match?.[1]?.trim() || null;
}

export function getInternalTransferRecipientIdentifier(transaction = {}) {
  const value = transaction.recipientAccount || transaction.accountNumber;
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}
