import { canRefreshVtpassTransaction } from '../src/utils/vtpassStatusRefresh';

describe('canRefreshVtpassTransaction', () => {
  it('allows refresh when the original provider request ID exists', () => {
    expect(canRefreshVtpassTransaction({ providerRequestId: 'REQ-123' })).toBe(true);
  });

  it('supports the receipt requestId alias', () => {
    expect(canRefreshVtpassTransaction({ requestId: 'REQ-123' })).toBe(true);
  });

  it('does not refresh legacy transactions with only a service ID or category', () => {
    expect(canRefreshVtpassTransaction({ providerServiceId: 'mtn', category: 'airtime' })).toBe(false);
    expect(canRefreshVtpassTransaction({ category: 'bill_payment' })).toBe(false);
  });

  it('rejects empty request references', () => {
    expect(canRefreshVtpassTransaction({ providerRequestId: '  ' })).toBe(false);
  });
});
