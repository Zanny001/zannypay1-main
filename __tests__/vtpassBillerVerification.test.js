import { isVtpassBillerConfirmed } from '../src/utils/vtpassBillerVerification';

describe('VTpass biller verification response', () => {
  it('accepts only the documented BILLER CONFIRMED code', () => {
    expect(isVtpassBillerConfirmed('020')).toBe(true);
    expect(isVtpassBillerConfirmed(20)).toBe(false);
  });

  it.each(['000', '030', '011', '012', '', null, undefined])(
    'does not treat %s as biller confirmation',
    (code) => {
      expect(isVtpassBillerConfirmed(code)).toBe(false);
    },
  );
});
