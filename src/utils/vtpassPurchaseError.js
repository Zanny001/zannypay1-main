// An HTTP 4xx normally means the backend rejected the request before
// reserving wallet funds. Timeouts, conflict/rate-limit responses and all
// server/network failures are ambiguous: preserve the idempotency key and
// tell the customer the purchase may still be processing.
export function isDefinitiveVtpassRejection(status) {
  const code = Number(status);
  return Number.isFinite(code) &&
    code >= 400 &&
    code < 500 &&
    ![408, 409, 425, 429].includes(code);
}
