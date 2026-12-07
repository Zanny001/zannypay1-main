import {
  getInternalTransferRecipientIdentifier,
  getInternalTransferRecipientName,
  isInternalZannyTransfer,
} from '../src/utils/internalTransferReceipt';

describe('internal ZannyPay transfer receipt', () => {
  it('recognizes only the sender debit leg of an internal transfer', () => {
    expect(isInternalZannyTransfer({ type: 'debit', category: 'transfer' })).toBe(true);
    expect(isInternalZannyTransfer({ type: 'credit', category: 'transfer' })).toBe(false);
    expect(isInternalZannyTransfer({ type: 'debit', category: 'external_bank_transfer' })).toBe(false);
    expect(isInternalZannyTransfer({ type: 'debit', category: 'airtime' })).toBe(false);
  });

  it('reads the beneficiary name from the persisted title when no explicit field exists', () => {
    expect(getInternalTransferRecipientName({ title: 'Transfer to Ada Okafor' })).toBe('Ada Okafor');
    expect(getInternalTransferRecipientName({ recipientName: 'Ada O.', title: 'Transfer to Ada Okafor' })).toBe('Ada O.');
    expect(getInternalTransferRecipientName({ title: 'Transfer from Ada Okafor' })).toBeNull();
  });

  it('returns the stored beneficiary identifier without changing it', () => {
    expect(getInternalTransferRecipientIdentifier({ recipientAccount: '+2348012345678' })).toBe('+2348012345678');
    expect(getInternalTransferRecipientIdentifier({ accountNumber: '0123456789' })).toBe('0123456789');
    expect(getInternalTransferRecipientIdentifier({ recipientAccount: '  ' })).toBeNull();
  });
});
