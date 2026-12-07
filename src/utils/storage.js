import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

// Browser sessions use an HttpOnly cookie, but AsyncStorage on web is backed
// by browser storage that is readable by JavaScript. Persist harmless UI
// preferences plus opaque VTpass recovery identifiers only. Customer
// fingerprints, profile, wallet, transaction and beneficiary data remain
// server-only.
const WEB_SAFE_KEYS = new Set([
  'zannypay:onboarded',
  'zannypay:hideBalance',
  'zannypay:vtpassAttempt',
]);

export async function saveJSON(key, value) {
  if (Platform.OS === 'web' && !WEB_SAFE_KEYS.has(key)) return false;

  // Only opaque VTpass recovery identifiers may be stored in browser storage.
  if (Platform.OS === 'web' && key === 'zannypay:vtpassAttempt') {
    const allowedFields = new Set(['key', 'userId', 'transactionId']);
    const validOpaqueAttempt =
      value &&
      typeof value === 'object' &&
      typeof value.key === 'string' &&
      value.key.length > 0 &&
      Object.keys(value).every((field) => allowedFields.has(field));
    if (!validOpaqueAttempt) return false;
  }

  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (e) {
    console.warn('storage save error', e);
    return false;
  }
}

export async function loadJSON(key, fallback = null) {
  if (Platform.OS === 'web' && !WEB_SAFE_KEYS.has(key)) {
    try {
      await AsyncStorage.removeItem(key);
    } catch {
      // Best-effort purge of private data cached by older browser builds.
    }
    return fallback;
  }
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) {
    console.warn('storage load error', e);
    return fallback;
  }
}

export async function removeKey(key) {
  try {
    await AsyncStorage.removeItem(key);
    return true;
  } catch (e) {
    console.warn('storage remove error', e);
    return false;
  }
}
