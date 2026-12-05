import {
  filterTransactions,
  groupTransactionsByMonth,
  matchesTransactionCategory,
} from '../src/utils/transactionHistory';

describe('transaction history filtering', () => {
  const transactions = [
    { id: '1', type: 'debit', category: 'external_bank_transfer', title: 'Bank transfer to Ada', recipientBank: 'Access Bank', reference: 'TRF-001', status: 'success', createdAt: '2026-12-03T10:00:00.000Z' },
    { id: '2', type: 'debit', category: 'airtime', title: 'MTN Airtime', providerRequestId: 'VTP-002', status: 'pending', createdAt: '2026-11-20T10:00:00.000Z' },
    { id: '3', type: 'credit', category: 'funding', title: 'Wallet funding', status: 'completed', createdAt: '2026-10-01T10:00:00.000Z' },
  ];

  it('searches beneficiary, bank and provider references without changing records', () => {
    expect(filterTransactions(transactions, { searchQuery: 'access bank' }).map((txn) => txn.id)).toEqual(['1']);
    expect(filterTransactions(transactions, { searchQuery: 'vtp-002' }).map((txn) => txn.id)).toEqual(['2']);
    expect(filterTransactions(transactions, { searchQuery: 'pending' }).map((txn) => txn.id)).toEqual(['2']);
    expect(filterTransactions(transactions, { searchQuery: 'completed' }).map((txn) => txn.id)).toEqual(['1', '3']);
  });

  it('filters by flow and separates external bank transfers from bills', () => {
    expect(filterTransactions(transactions, { flowFilter: 'credit' }).map((txn) => txn.id)).toEqual(['3']);
    expect(filterTransactions(transactions, { categoryFilter: 'Transfers' }).map((txn) => txn.id)).toEqual(['1']);
    expect(filterTransactions(transactions, { categoryFilter: 'Bills & Utilities' }).map((txn) => txn.id)).toEqual(['2']);
    expect(matchesTransactionCategory(transactions[0], 'Bills & Utilities')).toBe(false);
  });

  it('applies date windows and excludes records with unknown dates from bounded ranges', () => {
    const now = new Date('2026-12-04T12:00:00.000Z').getTime();
    expect(filterTransactions([...transactions, { id: '4', type: 'credit', category: 'funding' }], { dateRange: '7d', now }).map((txn) => txn.id)).toEqual(['1']);
  });

  it('groups newest month first and keeps unknown dates separate', () => {
    const sections = groupTransactionsByMonth([
      { id: 'older', createdAt: '2026-10-01T00:00:00.000Z' },
      { id: 'newer', createdAt: '2026-12-01T00:00:00.000Z' },
      { id: 'unknown' },
    ]);
    expect(sections.map((section) => section.title)).toEqual(['December 2026', 'October 2026', 'Date unavailable']);
    expect(sections[0].data[0].id).toBe('newer');
  });

  it('handles null and malformed transaction collections', () => {
    expect(filterTransactions(null)).toEqual([]);
    expect(groupTransactionsByMonth(null)).toEqual([]);
  });
});
