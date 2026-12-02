import {
  isCompletedTransaction,
  normalizeTransactionStatus,
  TRANSACTION_STATUS_LABELS,
  summarizeTransactionFlow,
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


  it('counts only completed cash flow and reports pending separately', () => {
    expect(summarizeTransactionFlow([
      { type: 'credit', amount: '100', status: 'completed' },
      { type: 'debit', amount: '25', status: 'success' },
      { type: 'debit', amount: '40', status: 'pending' },
      { type: 'debit', amount: '50', status: 'failed' },
      { type: 'debit', amount: '60', status: 'reversed' },
      { type: 'credit', amount: '70', status: 'refunded' },
    ])).toEqual({
      in: 100,
      out: 25,
      pending: 40,
      pendingCount: 1,
    });
  });

  it('handles missing or malformed transaction collections safely', () => {
    expect(summarizeTransactionFlow(null)).toEqual({
      in: 0,
      out: 0,
      pending: 0,
      pendingCount: 0,
    });
  });

  it('counts only confirmed completed transactions as settled', () => {
    expect(isCompletedTransaction({ status: 'completed' })).toBe(true);
    expect(isCompletedTransaction({ status: 'pending' })).toBe(false);
    expect(isCompletedTransaction({ status: 'failed' })).toBe(false);
    expect(isCompletedTransaction({ status: 'reversed' })).toBe(false);
    expect(isCompletedTransaction({ status: 'refunded' })).toBe(false);
  });
});
