function validTimestamp(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/**
 * Build only events backed by persisted transaction timestamps.
 * Do not invent intermediate processing or ledger-posted events.
 */
export function buildReceiptTimeline(transaction = {}, status = 'pending', fallbackCreatedAt = null) {
  const events = [];
  const createdAt =
    validTimestamp(transaction.createdAt) || validTimestamp(fallbackCreatedAt);
  const providerCheckedAt = validTimestamp(transaction.providerLastCheckedAt);
  const updatedAt = validTimestamp(transaction.updatedAt);

  if (createdAt) {
    events.push({
      key: 'created',
      label: 'Transaction created',
      timestamp: createdAt,
    });
  }

  if (providerCheckedAt) {
    events.push({
      key: 'provider-check',
      label: 'Last provider status check',
      timestamp: providerCheckedAt,
    });
  }

  if (
    status !== 'pending' &&
    updatedAt &&
    updatedAt !== createdAt &&
    updatedAt !== providerCheckedAt
  ) {
    events.push({
      key: 'status-updated',
      label: 'Transaction record updated',
      timestamp: updatedAt,
    });
  }

  return events.sort(
    (left, right) => new Date(left.timestamp).getTime() - new Date(right.timestamp).getTime(),
  );
}
