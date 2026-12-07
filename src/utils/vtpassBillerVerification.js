// VTpass documents 020 as the explicit BILLER CONFIRMED response.
// A generic 000 transaction-success code is not sufficient for account verification.
export function isVtpassBillerConfirmed(code) {
  return String(code ?? '') === '020';
}
