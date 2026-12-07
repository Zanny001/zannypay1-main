import { maskReceiptIdentifier } from '../src/utils/receiptPrivacy';

describe('maskReceiptIdentifier', () => {
  it('masks bank account numbers and keeps only the final four digits', () => {
    expect(maskReceiptIdentifier('0123456789')).toBe('••••••6789');
  });

  it('masks phone numbers and customer identifiers', () => {
    expect(maskReceiptIdentifier('+2348012345678')).toBe('•••••••••5678');
    expect(maskReceiptIdentifier('123456789012')).toBe('••••••••9012');
  });


  it('does not double-mask identifiers already masked by the API', () => {
    expect(maskReceiptIdentifier('••••••6789')).toBe('••••••6789');
  });

  it('returns null for empty values and preserves short non-sensitive labels', () => {
    expect(maskReceiptIdentifier(null)).toBeNull();
    expect(maskReceiptIdentifier('')).toBeNull();
    expect(maskReceiptIdentifier('MTN')).toBe('MTN');
  });
});
