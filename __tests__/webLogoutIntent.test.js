function createMemoryStorage({ failWrites = false, failReads = false } = {}) {
  const values = new Map();
  return {
    getItem: jest.fn((key) => {
      if (failReads) throw new Error('storage read blocked');
      return values.has(key) ? values.get(key) : null;
    }),
    setItem: jest.fn((key, value) => {
      if (failWrites) throw new Error('storage write blocked');
      values.set(key, String(value));
    }),
    removeItem: jest.fn((key) => {
      if (failWrites) throw new Error('storage write blocked');
      values.delete(key);
    }),
  };
}

function installCookieDocument() {
  const cookies = new Map();
  const doc = {};
  Object.defineProperty(doc, 'cookie', {
    configurable: true,
    get() {
      return [...cookies.entries()].map(([key, value]) => key + '=' + value).join('; ');
    },
    set(value) {
      const [pair, ...attributes] = String(value).split(';');
      const separator = pair.indexOf('=');
      const key = pair.slice(0, separator).trim();
      const cookieValue = pair.slice(separator + 1).trim();
      const maxAge = attributes.find((part) => part.trim().toLowerCase().startsWith('max-age='));
      if (maxAge && Number(maxAge.trim().slice(8)) <= 0) {
        cookies.delete(key);
      } else {
        cookies.set(key, cookieValue);
      }
    },
  });
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: doc,
  });
  return cookies;
}

import {
  clearWebLogoutPending,
  hasPendingWebLogout,
  markWebLogoutPending,
} from '../src/utils/webLogoutIntent';

describe('web logout intent persistence', () => {
  let storage;

  beforeEach(() => {
    storage = createMemoryStorage();
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: storage,
    });
    installCookieDocument();
    Object.defineProperty(globalThis, 'location', {
      configurable: true,
      value: { protocol: 'https:' },
    });
  });

  afterEach(() => {
    delete globalThis.localStorage;
    delete globalThis.document;
    delete globalThis.location;
  });

  it('persists a non-secret logout marker in browser storage and cookie fallback', () => {
    expect(markWebLogoutPending()).toBe(true);
    expect(storage.getItem('zannypay:webLogoutPending')).toBe('1');
    expect(globalThis.document.cookie).toContain('zannypay_logout_pending=1');
    expect(hasPendingWebLogout()).toBe(true);
  });

  it('uses the cookie fallback when localStorage writes fail', () => {
    storage = createMemoryStorage({ failWrites: true });
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: storage,
    });

    expect(markWebLogoutPending()).toBe(true);
    expect(globalThis.document.cookie).toContain('zannypay_logout_pending=1');
    expect(hasPendingWebLogout()).toBe(true);
  });

  it('fails closed when storage reads are blocked even if a cookie is available', () => {
    storage = createMemoryStorage({ failReads: true });
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: storage,
    });

    expect(hasPendingWebLogout()).toBe(true);
  });

  it('fails closed when neither localStorage nor cookies can persist intent', () => {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: null,
    });
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: { get cookie() { return ''; }, set cookie(_value) {} },
    });

    expect(hasPendingWebLogout()).toBe(true);
  });

  it('clears both markers after the server confirms revocation', () => {
    markWebLogoutPending();

    expect(clearWebLogoutPending()).toBe(true);
    expect(storage.getItem('zannypay:webLogoutPending')).toBeNull();
    expect(globalThis.document.cookie).not.toContain('zannypay_logout_pending=1');
    expect(hasPendingWebLogout()).toBe(false);
  });

  it('does not report a clear when a persisted marker cannot be removed', () => {
    markWebLogoutPending();
    storage.removeItem.mockImplementation(() => {
      throw new Error('storage removal blocked');
    });

    expect(clearWebLogoutPending()).toBe(false);
  });

  it('does not allow a fresh login when no persistence channel is writable', () => {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: null,
    });
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: { get cookie() { return ''; }, set cookie(_value) {} },
    });

    expect(clearWebLogoutPending()).toBe(false);
  });

  it('fails closed when the localStorage getter itself throws', () => {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new Error('storage access blocked');
      },
    });

    expect(hasPendingWebLogout()).toBe(true);
    expect(clearWebLogoutPending()).toBe(false);
  });

  it('does not report a clear when the cookie marker cannot be removed', () => {
    markWebLogoutPending();
    const descriptor = Object.getOwnPropertyDescriptor(globalThis.document, 'cookie');
    Object.defineProperty(globalThis.document, 'cookie', {
      configurable: true,
      get: descriptor.get,
      set(value) {
        const text = String(value);
        if (text.startsWith('zannypay_logout_pending=') && /Max-Age=0/i.test(text)) {
          return;
        }
        descriptor.set.call(this, value);
      },
    });

    expect(clearWebLogoutPending()).toBe(false);
    expect(globalThis.document.cookie).toContain('zannypay_logout_pending=1');
  });
});
