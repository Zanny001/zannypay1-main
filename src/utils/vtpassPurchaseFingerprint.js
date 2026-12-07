export function buildVtpassPurchaseFingerprint(payload = {}) {
  return JSON.stringify({
    identifier: String(payload.identifier || '').trim(),
    serviceID: String(payload.serviceID || '').trim(),
    variation_code: String(payload.variation_code || '').trim() || null,
    billersCode: String(payload.billersCode || '').trim(),
    amount: Number(payload.amount),
    phone: String(payload.phone || '').trim(),
    customerType: String(payload.customerType || '').trim().toLowerCase() || null,
  });
}
