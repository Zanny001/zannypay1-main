import {
  isCompletedTransaction,
  normalizeTransactionStatus,
  TRANSACTION_STATUS_LABELS,
} from '../src/utils/transactionStatus';

describe('transaction status normalization', () => {
  it.each([
    ['success', 'completed'],
    ['successful', 'completed'],
    ['completed', 'completed'],
    ['paid', 'completed'],
    ['processing', 'pending'],
    ['initiated', 'pending'],
    ['failed', 'failed'],
    ['cancelled', 'failed'],
    ['reversed', 'reversed'],
    ['reversal', 'reversed'],
    ['refunded', 'refunded'],
    ['unknown-provider-state', 'pending'],
    [null, 'pending'],
  ])('maps %s to %s', (input, expected) => {
    expect(normalizeTransactionStatus(input)).toBe(expected);
  });

  it('uses distinct labels for reversed and refunded transactions', () => {
    expect(TRANSACTION_STATUS_LABELS.reversed).toBe('Reversed');
    expect(TRANSACTION_STATUS_LABELS.refunded).toBe('Refunded');
  });

  it('counts only confirmed completed transactions as settled', () => {
    expect(isCompletedTransaction({ status: 'completed' })).toBe(true);
    expect(isCompletedTransaction({ status: 'pending' })).toBe(false);
    expect(isCompletedTransaction({ status: 'failed' })).toBe(false);
    expect(isCompletedTransaction({ status: 'reversed' })).toBe(false);
    expect(isCompletedTransaction({ status: 'refunded' })).toBe(false);
  });
});
