import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

// Browser sessions use an HttpOnly cookie, but AsyncStorage on web is backed
// by browser storage that is readable by JavaScript. Persist only harmless UI
// preferences on web; customer profile, wallet, transaction, beneficiary and
// recovery data must always be fetched from the authenticated server session.
const WEB_SAFE_KEYS = new Set([
  'zannypay:onboarded',
  'zannypay:hideBalance',
]);

export async function saveJSON(key, value) {
  if (Platform.OS === 'web' && !WEB_SAFE_KEYS.has(key)) return;
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.warn('storage save error', e);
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
  } catch (e) {
    console.warn('storage remove error', e);
  }
}
