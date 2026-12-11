import { isRecoverableExternalBankTransfer } from './transferRecovery';

describe('isRecoverableExternalBankTransfer', () => {
  const base = {
    type: 'debit',
    category: 'external_bank_transfer',
    status: 'pending',
    reference: 'zp-transfer-reference',
  };

  test('recovers a local pending reservation while provider status is initiating', () => {
    expect(isRecoverableExternalBankTransfer({
      ...base,
      providerStatus: 'initiating',
    })).toBe(true);
  });

  test('recovers unresolved provider states when local status is not pending', () => {
    for (const providerStatus of ['initiating', 'pending', 'processing', 'otp', 'received']) {
      expect(isRecoverableExternalBankTransfer({
        ...base,
        status: 'unknown',
        providerStatus,
      })).toBe(true);
    }
  });

  test('accepts a recovery key when a provider reference is not available yet', () => {
    expect(isRecoverableExternalBankTransfer({
      ...base,
      reference: null,
      idempotencyKey: 'recovery-key-123',
      providerStatus: 'initiating',
    })).toBe(true);
  });

  test('does not recover completed, failed, unrelated, or unidentifiable transactions', () => {
    expect(isRecoverableExternalBankTransfer({ ...base, status: 'completed' })).toBe(false);
    expect(isRecoverableExternalBankTransfer({ ...base, status: 'failed', providerStatus: 'failed' })).toBe(false);
    expect(isRecoverableExternalBankTransfer({ ...base, type: 'credit' })).toBe(false);
    expect(isRecoverableExternalBankTransfer({ ...base, category: 'wallet_funding' })).toBe(false);
    expect(isRecoverableExternalBankTransfer({ ...base, reference: null })).toBe(false);
    expect(isRecoverableExternalBankTransfer(null)).toBe(false);
  });
});
