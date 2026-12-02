const VARIATION_CATEGORIES = new Set([
  'data',
  'tv',
  'tv-subscription',
  'internet',
  'education',
  'insurance',
]);

export function requiresVtpassVariation(identifier, serviceId, productType) {
  const category = String(identifier || '').toLowerCase();
  const service = String(serviceId || '');
  const type = String(productType || '').toLowerCase();

  return (
    /(electric|dstv|gotv|startimes)/i.test(service) ||
    VARIATION_CATEGORIES.has(category) ||
    type === 'variation'
  );
}
