import { buildVtpassPurchaseFingerprint } from '../src/utils/vtpassPurchaseFingerprint';

describe('buildVtpassPurchaseFingerprint', () => {
  const base = {
    identifier: 'electricity',
    serviceID: 'ikeja-electric',
    billersCode: '1234567890',
    amount: 500,
    phone: '08011111111',
    customerType: 'prepaid',
  };

  it('normalizes customer type and stable request fields', () => {
    expect(
      buildVtpassPurchaseFingerprint({ ...base, customerType: ' PREPAID ' }),
    ).toBe(buildVtpassPurchaseFingerprint(base));
  });

  it('changes when the customer type changes', () => {
    expect(
      buildVtpassPurchaseFingerprint({ ...base, customerType: 'postpaid' }),
    ).not.toBe(buildVtpassPurchaseFingerprint(base));
  });

  it('changes when the contact phone changes', () => {
    expect(
      buildVtpassPurchaseFingerprint({ ...base, phone: '08022222222' }),
    ).not.toBe(buildVtpassPurchaseFingerprint(base));
  });

  it('changes when the biller, variation or amount changes', () => {
    expect(
      buildVtpassPurchaseFingerprint({ ...base, billersCode: '9999999999' }),
    ).not.toBe(buildVtpassPurchaseFingerprint(base));
    expect(
      buildVtpassPurchaseFingerprint({ ...base, variation_code: 'PLAN-2' }),
    ).not.toBe(buildVtpassPurchaseFingerprint(base));
    expect(
      buildVtpassPurchaseFingerprint({ ...base, amount: 750 }),
    ).not.toBe(buildVtpassPurchaseFingerprint(base));
  });
});
