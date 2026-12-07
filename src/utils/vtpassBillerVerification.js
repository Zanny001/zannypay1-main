// Keep mobile verification aligned with the backend's VTpass acceptance rules.
// Code 020 is the explicit BILLER CONFIRMED response. Some product-specific
// verification guides return 000 with a verified customer/meter identity.
export function isVtpassBillerConfirmed(response) {
  if (!response || typeof response !== 'object') {
    return String(response ?? '') === '020';
  }

  const code = String(response.code ?? '');
  const content = response.content;
  const explicitlyWrongBiller = content && typeof content === 'object' &&
    (content.WrongBillersCode === true || content.wrongBillersCode === true);
  if (explicitlyWrongBiller) return false;
  if (code === '020') return true;
  if (code !== '000' || !content || typeof content !== 'object') return false;

  const identityFields = [
    'Customer_Name',
    'customer_name',
    'CustomerName',
    'customerName',
    'Meter_Number',
    'MeterNumber',
    'Smartcard_Number',
    'SmartCardNumber',
    'account_name',
    'Account_Name',
  ];
  return identityFields.some((field) =>
    typeof content[field] === 'string' && content[field].trim().length > 0,
  );
}
