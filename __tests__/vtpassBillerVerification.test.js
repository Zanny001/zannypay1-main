import { isVtpassBillerConfirmed } from '../src/utils/vtpassBillerVerification';

describe('VTpass biller verification response', () => {
  it('accepts the explicit BILLER CONFIRMED response code', () => {
    expect(isVtpassBillerConfirmed('020')).toBe(true);
    expect(isVtpassBillerConfirmed({ code: '020' })).toBe(true);
    expect(isVtpassBillerConfirmed(20)).toBe(false);
  });

  it.each([
    { code: '000', content: { Customer_Name: 'Sandbox Customer' } },
    { code: '000', content: { customer_name: 'Sandbox Customer' } },
    { code: '000', content: { CustomerName: 'Sandbox Customer' } },
    { code: '000', content: { MeterNumber: '1234567890' } },
    { code: '000', content: { SmartCardNumber: '1234567890' } },
    { code: '000', content: { account_name: 'Sandbox Customer' } },
  ])('accepts code 000 when provider returns verified identity: %o', (response) => {
    expect(isVtpassBillerConfirmed(response)).toBe(true);
  });

  it.each([
    { code: '000' },
    { code: '000', content: { message: 'OK' } },
    { code: '030', content: { Customer_Name: 'Sandbox Customer' } },
    { code: '020', content: { WrongBillersCode: true } },
    { code: '000', content: { Customer_Name: 'Unexpected Customer', WrongBillersCode: true } },
    null,
    undefined,
  ])('rejects unverified or explicitly wrong-biller responses: %o', (response) => {
    expect(isVtpassBillerConfirmed(response)).toBe(false);
  });

  it('does not treat primitive non-confirmation codes as biller confirmation', () => {
    expect(isVtpassBillerConfirmed('000')).toBe(false);
    expect(isVtpassBillerConfirmed('030')).toBe(false);
    expect(isVtpassBillerConfirmed('011')).toBe(false);
    expect(isVtpassBillerConfirmed('012')).toBe(false);
    expect(isVtpassBillerConfirmed('')).toBe(false);
  });
});
