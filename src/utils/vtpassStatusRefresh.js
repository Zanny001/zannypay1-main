/**
 * The backend receipt requery endpoint requires the original provider request
 * ID. A service ID alone identifies the product, not a requeryable purchase.
 */
export function canRefreshVtpassTransaction(transaction = {}) {
  return Boolean(
    String(transaction.providerRequestId || transaction.requestId || '').trim(),
  );
}
