jest.mock('react-native', () => ({ Platform: { OS: 'web' } }));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { setItem: jest.fn(), getItem: jest.fn(), removeItem: jest.fn() },
}));
import AsyncStorage from '@react-native-async-storage/async-storage';
import { loadJSON, removeKey, saveJSON } from '../src/utils/storage';

describe('web VTpass recovery storage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    AsyncStorage.setItem.mockResolvedValue(undefined);
    AsyncStorage.getItem.mockResolvedValue(null);
    AsyncStorage.removeItem.mockResolvedValue(undefined);
  });
  it('persists only opaque recovery identifiers', async () => {
    const attempt = { key: 'idempotency-key', userId: 'user-123', transactionId: 'txn-456' };
    await expect(saveJSON('zannypay:vtpassAttempt', attempt)).resolves.toBe(true);
    expect(AsyncStorage.setItem).toHaveBeenCalledWith('zannypay:vtpassAttempt', JSON.stringify(attempt));
  });
  it('rejects a customer fingerprint from browser storage', async () => {
    const attempt = { key: 'idempotency-key', userId: 'user-123', transactionId: null, fingerprint: 'customer-data' };
    await expect(saveJSON('zannypay:vtpassAttempt', attempt)).resolves.toBe(false);
    expect(AsyncStorage.setItem).not.toHaveBeenCalled();
  });
  it('does not persist unrelated private recovery keys on web', async () => {
    await expect(saveJSON('zannypay:transferAttempt', { key: 'secret' })).resolves.toBe(false);
    expect(AsyncStorage.setItem).not.toHaveBeenCalled();
  });
  it('reports failed removal so callers can fail closed', async () => {
    AsyncStorage.removeItem.mockRejectedValueOnce(new Error('storage unavailable'));
    await expect(removeKey('zannypay:vtpassAttempt')).resolves.toBe(false);
  });
  it('loads the opaque recovery record from browser storage', async () => {
    const attempt = { key: 'idempotency-key', userId: 'user-123', transactionId: null };
    AsyncStorage.getItem.mockResolvedValueOnce(JSON.stringify(attempt));
    await expect(loadJSON('zannypay:vtpassAttempt', null)).resolves.toEqual(attempt);
  });
});
