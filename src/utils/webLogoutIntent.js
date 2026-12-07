const STORAGE_KEY = 'zannypay:webLogoutPending';
const COOKIE_KEY = 'zannypay_logout_pending';
const PROBE_KEY = 'zannypay:webLogoutPendingProbe';

function getStorage() {
  try {
    return globalThis.localStorage || null;
  } catch {
    return null;
  }
}

function getDocument() {
  try {
    return globalThis.document || null;
  } catch {
    return null;
  }
}

function hasCookie(doc, name) {
  try {
    return String(doc?.cookie || '')
      .split(';')
      .some((part) => part.trim() === name + '=1');
  } catch {
    return false;
  }
}

function writeCookie(doc, name, value, maxAge) {
  try {
    const secure =
      globalThis.location?.protocol === 'https:' ? '; Secure' : '';
    doc.cookie =
      name + '=' + value + '; Path=/; SameSite=Strict; Max-Age=' + maxAge + secure;
    return value === '1' ? hasCookie(doc, name) : !hasCookie(doc, name);
  } catch {
    return false;
  }
}

function canWriteStorage(storage) {
  if (!storage) return false;
  try {
    storage.setItem(PROBE_KEY, '1');
    const written = storage.getItem(PROBE_KEY) === '1';
    storage.removeItem(PROBE_KEY);
    return written && storage.getItem(PROBE_KEY) == null;
  } catch {
    try {
      storage.removeItem(PROBE_KEY);
    } catch {
      // Storage is unavailable; callers must fail closed.
    }
    return false;
  }
}

function canWriteCookie(doc) {
  if (!doc) return false;
  const probe = COOKIE_KEY + '_probe';
  if (!writeCookie(doc, probe, '1', 60)) return false;
  return writeCookie(doc, probe, '', 0);
}

/**
 * Returns true whenever logout intent is pending or the browser has no
 * writable persistence channel with which to remember a failed logout.
 * Storage read errors also fail closed: an unreadable marker must not be
 * interpreted as permission to restore an authenticated session.
 */
export function hasPendingWebLogout() {
  let storage;
  try {
    storage = globalThis.localStorage || null;
  } catch {
    return true;
  }
  if (storage) {
    try {
      if (storage.getItem(STORAGE_KEY) === '1') return true;
    } catch {
      return true;
    }
  }

  const doc = getDocument();
  if (hasCookie(doc, COOKIE_KEY)) return true;

  return !canWriteStorage(storage) && !canWriteCookie(doc);
}

/**
 * Persist the marker in both available stores. The cookie is a fallback for
 * browsers where localStorage is readable but cannot accept writes (for
 * example, quota exhaustion). It contains no credential or customer data.
 */
export function markWebLogoutPending() {
  let persisted = false;
  const storage = getStorage();
  if (storage) {
    try {
      storage.setItem(STORAGE_KEY, '1');
      persisted = storage.getItem(STORAGE_KEY) === '1' || persisted;
    } catch {
      // Try the independent cookie channel below.
    }
  }

  const doc = getDocument();
  if (writeCookie(doc, COOKIE_KEY, '1', 60 * 60 * 24 * 7)) {
    persisted = true;
  }
  return persisted;
}

/**
 * Clear both markers. A marker that cannot be verified as cleared prevents a
 * fresh login from being accepted, because the next reload would revoke it.
 */
export function clearWebLogoutPending() {
  let storageCleared = true;
  let storage;
  try {
    storage = globalThis.localStorage || null;
  } catch {
    storageCleared = false;
    storage = null;
  }
  if (storage && storageCleared) {
    try {
      if (storage.getItem(STORAGE_KEY) === '1') {
        storage.removeItem(STORAGE_KEY);
        storageCleared = storage.getItem(STORAGE_KEY) !== '1';
      }
    } catch {
      storageCleared = false;
    }
  }

  let cookieCleared = true;
  const doc = getDocument();
  if (hasCookie(doc, COOKIE_KEY)) {
    cookieCleared = writeCookie(doc, COOKIE_KEY, '', 0);
  }

  // A successful clear must leave at least one verified persistence channel
  // available; otherwise a new login could be revoked on the next reload.
  const persistenceAvailable =
    canWriteStorage(storage) || canWriteCookie(doc);
  return storageCleared && cookieCleared && persistenceAvailable;
}
