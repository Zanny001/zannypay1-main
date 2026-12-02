const STATUS_ALIASES = {
  completed: ['success', 'successful', 'completed', 'paid', 'settled'],
  failed: ['failed', 'failure', 'cancelled', 'canceled', 'declined', 'rejected'],
  reversed: ['reversed', 'reversal'],
  refunded: ['refunded', 'refund', 'returned'],
  pending: ['pending', 'processing', 'initiated', 'queued'],
};

// Unknown provider states must remain pending; never imply money movement
// completed when the backend/provider status is unfamiliar.
export function normalizeTransactionStatus(rawStatus) {
  const value = String(rawStatus ?? 'pending')
    .trim()
    .toLowerCase()
    .replace(/[\\s_-]+/g, ' ');
  if (!value) return 'pending';
  for (const [status, aliases] of Object.entries(STATUS_ALIASES)) {
    if (aliases.includes(value)) return status;
  }
  return 'pending';
}

export const TRANSACTION_STATUS_LABELS = {
  completed: 'Completed',
  pending: 'Pending',
  failed: 'Failed',
  reversed: 'Reversed',
  refunded: 'Refunded',
};

export const isCompletedTransaction = (transaction) =>
  normalizeTransactionStatus(transaction?.status) === 'completed';
