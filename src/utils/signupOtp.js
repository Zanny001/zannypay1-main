export const SIGNUP_OTP_PURPOSE = 'SIGNUP_VERIFICATION';

export function buildSignupOtpRequest(phone) {
  return {
    target: String(phone || '').trim(),
    purpose: SIGNUP_OTP_PURPOSE,
  };
}

export function buildSignupOtpVerification(phone, code) {
  return {
    target: String(phone || '').trim(),
    purpose: SIGNUP_OTP_PURPOSE,
    code: String(code || '').trim(),
  };
}

export function isValidSignupOtpCode(code) {
  return /^[0-9]{6}$/.test(String(code || '').trim());
}
