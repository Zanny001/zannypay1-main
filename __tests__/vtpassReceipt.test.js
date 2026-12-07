import { mergeVtpassReceipt } from '../src/utils/vtpassReceipt';

describe('mergeVtpassReceipt', () => {
  it('updates provider status and receipt fields without losing transaction history fields', () => {
    const transaction = {
      id: 'txn-1',
      category: 'bill_payment',
      title: 'Electricity',
      status: 'pending',
      amount: '2500.00',
      providerRequestId: 'REQ-1',
    };
    const receipt = {
      status: 'completed',
      providerStatus: 'delivered',
      requestId: 'REQ-1',
      reference: 'VTP-REQ-1',
      providerTransactionId: 'provider-123',
      purchasedCode: 'TOKEN-123',
      customer: '••••1111',
      category: 'data',
      serviceProvider: 'mtn',
      serviceId: 'mtn',
      serviceIdentifier: 'data',
      variationCode: 'SM-AWOOF',
      providerRequestId: 'REQ-1',
      providerLastCheckedAt: '2026-12-04T10:00:00.000Z',
      product: 'MTN 1GB Data',
    };

    expect(mergeVtpassReceipt(transaction, receipt)).toEqual({
      ...transaction,
      status: 'completed',
      category: 'data',
      providerStatus: 'delivered',
      providerRequestId: 'REQ-1',
      reference: 'VTP-REQ-1',
      providerTransactionId: 'provider-123',
      providerServiceId: 'mtn',
      providerIdentifier: 'data',
      providerVariationCode: 'SM-AWOOF',
      purchasedCode: 'TOKEN-123',
      customerIdentifier: '••••1111',
      providerLastCheckedAt: '2026-12-04T10:00:00.000Z',
      title: 'MTN 1GB Data',
    });
  });

  it('preserves existing receipt values when the refresh omits optional fields', () => {
    const transaction = {
      status: 'pending',
      providerTransactionId: 'provider-existing',
      purchasedCode: 'TOKEN-existing',
    };

    expect(mergeVtpassReceipt(transaction, { status: 'completed' })).toEqual({
      ...transaction,
      status: 'completed',
    });
  });

  it('returns the original transaction if there is no receipt', () => {
    const transaction = { id: 'txn-1', status: 'pending' };
    expect(mergeVtpassReceipt(transaction, null)).toBe(transaction);
  });
});
