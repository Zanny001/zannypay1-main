import { isDefinitiveVtpassRejection } from '../src/utils/vtpassPurchaseError';

describe('VTpass purchase error classification', () => {
  it.each([400, 401, 403, 404, 422])(
    'treats HTTP %s as a definitive pre-purchase rejection',
    (status) => {
      expect(isDefinitiveVtpassRejection(status)).toBe(true);
    },
  );

  it.each([408, 409, 425, 429, 500, 502, 503, undefined, 'network'])(
    'keeps HTTP/network outcome %s recoverable',
    (status) => {
      expect(isDefinitiveVtpassRejection(status)).toBe(false);
    },
  );
});
