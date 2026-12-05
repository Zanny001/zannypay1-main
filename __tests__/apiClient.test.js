jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn().mockResolvedValue(null),
  deleteItemAsync: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../src/services/SyncEngine', () => ({
  SyncEngine: { enqueue: jest.fn().mockResolvedValue(undefined) },
}));

import { apiGet } from '../src/services/apiClient';

describe('apiGet HTTP errors', () => {
  const originalFetch = global.fetch;
  let consoleError;

  beforeEach(() => {
    global.fetch = jest.fn();
    consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    global.fetch = originalFetch;
    consoleError.mockRestore();
    jest.clearAllMocks();
  });

  it('preserves a 404 status so VTpass idempotency recovery can distinguish a missing reservation', async () => {
    global.fetch.mockResolvedValue({
      ok: false,
      status: 404,
      json: async () => ({ message: 'Bill transaction not found.' }),
    });

    await expect(
      apiGet('/wallet/bill-transactions/by-key/attempt-12345678901234567890'),
    ).rejects.toMatchObject({
      message: 'Bill transaction not found.',
      status: 404,
    });
  });

  it('preserves server error status for recoverable API failures', async () => {
    global.fetch.mockResolvedValue({
      ok: false,
      status: 503,
      json: async () => ({ message: 'VTpass purchases are disabled.' }),
    });

    await expect(apiGet('/wallet/bill-payment-status')).rejects.toMatchObject({
      message: 'VTpass purchases are disabled.',
      status: 503,
    });
  });
});
