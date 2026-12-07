import {
  buildSignupOtpRequest,
  buildSignupOtpVerification,
  isValidSignupOtpCode,
  SIGNUP_OTP_PURPOSE,
} from '../src/utils/signupOtp';

describe('signup phone OTP contract', () => {
  it('builds the backend request payload using the exact signup phone', () => {
    expect(buildSignupOtpRequest(' 08012345678 ')).toEqual({
      target: '08012345678',
      purpose: SIGNUP_OTP_PURPOSE,
    });
  });

  it('builds the backend verification payload', () => {
    expect(buildSignupOtpVerification('08012345678', ' 012345 ')).toEqual({
      target: '08012345678',
      purpose: 'SIGNUP_VERIFICATION',
      code: '012345',
    });
  });

  it('accepts exactly six digits and rejects incomplete or non-numeric codes', () => {
    expect(isValidSignupOtpCode('012345')).toBe(true);
    expect(isValidSignupOtpCode('12345')).toBe(false);
    expect(isValidSignupOtpCode('1234567')).toBe(false);
    expect(isValidSignupOtpCode('12a456')).toBe(false);
  });
});
