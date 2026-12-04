export function maskReceiptIdentifier(value) {
  const raw = String(value || '').trim();
  if (!raw) return null;
  if (raw.includes('•')) return raw;
  const digits = raw.replace(/\D/g, '');
  if (digits.length >= 7) {
    return `${'•'.repeat(Math.max(4, digits.length - 4))}${digits.slice(-4)}`;
  }
  if (raw.length > 4) {
    return `${'•'.repeat(Math.max(4, raw.length - 4))}${raw.slice(-4)}`;
  }
  return raw;
}
