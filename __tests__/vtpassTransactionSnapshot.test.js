import { buildVtpassTransactionSnapshot } from '../src/utils/vtpassTransactionSnapshot';

describe('buildVtpassTransactionSnapshot', () => {
  it('maps provider receipt data to the transaction detail screen contract', () => {
    const snapshot = buildVtpassTransactionSnapshot({
      transactionId: 'txn-1',
      status: 'completed',
      category: 'airtime',
      product: 'MTN Airtime',
      amount: 1000,
      reference: 'VTP-REQ-1',
      providerRequestId: 'REQ-1',
      providerTransactionId: 'PROVIDER-1',
      providerStatus: 'delivered',
      providerLastCheckedAt: '2026-12-04T10:00:00.000Z',
      serviceProvider: 'mtn',
      serviceId: 'mtn',
      serviceIdentifier: 'airtime',
      customer: '••••1111',
      createdAt: '2026-12-04T09:59:00.000Z',
    });

    expect(snapshot).toMatchObject({
      id: 'txn-1',
      type: 'debit',
      category: 'airtime',
      title: 'MTN Airtime',
      amount: 1000,
      totalDebited: 1000,
      status: 'completed',
      providerRequestId: 'REQ-1',
      providerTransactionId: 'PROVIDER-1',
      providerStatus: 'delivered',
      providerIdentifier: 'airtime',
      providerServiceId: 'mtn',
      customerIdentifier: '••••1111',
    });
    expect(snapshot).not.toHaveProperty('customerIdentifierHash');
  });

  it('uses a safe fallback for a bill receipt and returns null without a transaction ID', () => {
    expect(
      buildVtpassTransactionSnapshot(
        { transactionId: 'txn-2', amount: '500', status: 'pending' },
        { category: 'bill_payment', title: 'Electricity' },
      ),
    ).toMatchObject({
      id: 'txn-2',
      category: 'bill_payment',
      title: 'Electricity',
      amount: 500,
      totalDebited: 500,
    });
    expect(buildVtpassTransactionSnapshot({ status: 'pending' })).toBeNull();
  });
});
