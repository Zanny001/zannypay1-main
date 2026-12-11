import { updateTransferAmount } from './transferAmount';

describe('updateTransferAmount', () => {
  test('appends digits and removes leading zeroes', () => {
    expect(updateTransferAmount('', '0')).toBe('0');
    expect(updateTransferAmount('0', '5')).toBe('5');
    expect(updateTransferAmount('5', '0')).toBe('50');
  });

  test('allows one decimal point and two fractional digits', () => {
    expect(updateTransferAmount('125', '.')).toBe('125.');
    expect(updateTransferAmount('125.', '5')).toBe('125.5');
    expect(updateTransferAmount('125.5', '0')).toBe('125.50');
    expect(updateTransferAmount('125.50', '1')).toBe('125.50');
    expect(updateTransferAmount('125.50', '.')).toBe('125.50');
  });

  test('enforces the transfer maximum without silently changing the value', () => {
    expect(updateTransferAmount('9999999', '9')).toBe('9999999');
    expect(updateTransferAmount('10000000', '.')).toBe('10000000.');
    expect(updateTransferAmount('10000000.', '0')).toBe('10000000.0');
  });

  test('supports backspace and ignores unsupported keys', () => {
    expect(updateTransferAmount('123', 'backspace')).toBe('12');
    expect(updateTransferAmount('1', 'x')).toBe('1');
  });
});
