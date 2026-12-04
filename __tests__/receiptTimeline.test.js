import { buildReceiptTimeline } from '../src/utils/receiptTimeline';

describe('buildReceiptTimeline', () => {
  it('shows only the creation event when a pending transaction has not been checked', () => {
    expect(
      buildReceiptTimeline(
        { createdAt: '2026-12-04T09:00:00.000Z', status: 'pending' },
        'pending',
      ),
    ).toEqual([
      {
        key: 'created',
        label: 'Transaction created',
        timestamp: '2026-12-04T09:00:00.000Z',
      },
    ]);
  });

  it('shows persisted provider-check time for pending transactions', () => {
    const events = buildReceiptTimeline(
      {
        createdAt: '2026-12-04T09:00:00.000Z',
        providerLastCheckedAt: '2026-12-04T09:02:00.000Z',
      },
      'pending',
    );

    expect(events.map((event) => event.label)).toEqual([
      'Transaction created',
      'Last provider status check',
    ]);
    expect(events[1].timestamp).toBe('2026-12-04T09:02:00.000Z');
  });

  it('uses the recorded update time for a final state without claiming an unrecorded provider event', () => {
    const events = buildReceiptTimeline(
      {
        createdAt: '2026-12-04T09:00:00.000Z',
        updatedAt: '2026-12-04T09:04:00.000Z',
      },
      'completed',
    );

    expect(events.map((event) => event.label)).toEqual([
      'Transaction created',
      'Transaction record updated',
    ]);
  });

  it('does not duplicate a status timestamp already represented by the provider check', () => {
    const events = buildReceiptTimeline(
      {
        createdAt: '2026-12-04T09:00:00.000Z',
        providerLastCheckedAt: '2026-12-04T09:04:00.000Z',
        updatedAt: '2026-12-04T09:04:00.000Z',
      },
      'completed',
    );

    expect(events).toHaveLength(2);
  });

  it('ignores invalid timestamps and uses the supplied creation fallback', () => {
    const events = buildReceiptTimeline(
      { createdAt: 'invalid', updatedAt: 'invalid' },
      'pending',
      '2026-12-04T09:00:00.000Z',
    );

    expect(events).toHaveLength(1);
    expect(events[0].timestamp).toBe('2026-12-04T09:00:00.000Z');
  });

  it('sorts recorded events chronologically when provider timestamps arrive out of order', () => {
    const events = buildReceiptTimeline(
      {
        createdAt: '2026-12-04T09:00:00.000Z',
        providerLastCheckedAt: '2026-12-04T09:05:00.000Z',
        updatedAt: '2026-12-04T09:03:00.000Z',
      },
      'completed',
    );

    expect(events.map((event) => event.timestamp)).toEqual([
      '2026-12-04T09:00:00.000Z',
      '2026-12-04T09:03:00.000Z',
      '2026-12-04T09:05:00.000Z',
    ]);
    expect(events[1].label).toBe('Transaction record updated');
  });

});
