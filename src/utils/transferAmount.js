export function updateTransferAmount(currentValue, key) {
  const current = String(currentValue || '');

  if (key === 'backspace') return current.slice(0, -1);
  if (key === '.') {
    if (!current || current.includes('.')) return current;
    return `${current}.`;
  }
  if (!/^\\d$/.test(String(key))) return current;

  const next = current === '0' ? String(key) : `${current}${key}`;
  const [whole, fraction] = next.split('.');
  if (whole.length > 8 || (fraction && fraction.length > 2)) return current;
  if (Number(next) > 10000000) return current;
  return next;
}
