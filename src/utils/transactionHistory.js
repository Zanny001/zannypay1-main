import { normalizeTransactionStatus } from './transactionStatus';

const CATEGORY_EXCLUSIONS = new Set([
  'transfer',
  'external_bank_transfer',
  'savings',
  'flexi credit',
  'invoices',
  'funding',
  'wallet funding',
]);

const DATE_RANGE_DAYS = Object.freeze({ '7d': 7, '30d': 30, '90d': 90 });

export function matchesTransactionCategory(txn, filterLabel) {
  if (filterLabel === 'All Categories') return true;
  const category = String(txn?.category || '').toLowerCase();
  if (filterLabel === 'Transfers') {
    return category === 'transfer' || category === 'external_bank_transfer';
  }
  if (filterLabel === 'Savings') return category === 'savings';
  if (filterLabel === 'Flexi Credit') return category === 'flexi credit';
  if (filterLabel === 'Invoices') return category === 'invoices';
  if (filterLabel === 'Funding') return category === 'funding' || category === 'wallet funding';
  if (filterLabel === 'Bills & Utilities') return !CATEGORY_EXCLUSIONS.has(category);
  return true;
}

export function filterTransactions(transactions, options = {}) {
  const {
    flowFilter = 'all',
    categoryFilter = 'All Categories',
    searchQuery = '',
    dateRange = 'all',
    now = Date.now(),
  } = options;
  const query = String(searchQuery).trim().toLowerCase();
  const days = DATE_RANGE_DAYS[dateRange];
  const cutoff = days ? now - days * 24 * 60 * 60 * 1000 : null;

  return (Array.isArray(transactions) ? transactions : []).filter((txn) => {
    if (flowFilter !== 'all' && txn?.type !== flowFilter) return false;
    if (!matchesTransactionCategory(txn, categoryFilter)) return false;

    if (cutoff !== null) {
      const timestamp = new Date(txn?.createdAt || txn?.date || '').getTime();
      if (!Number.isFinite(timestamp) || timestamp < cutoff) return false;
    }

    if (!query) return true;
    const searchable = [
      txn?.title,
      txn?.subtitle,
      txn?.category,
      txn?.reference,
      txn?.id,
      txn?.recipientName,
      txn?.recipientBank,
      txn?.recipientAccount,
      txn?.customerIdentifier,
      txn?.providerServiceId,
      txn?.providerRequestId,
      txn?.providerTransactionId,
      txn?.amount,
      txn?.totalDebited,
      txn?.status,
      txn?.providerStatus,
      txn?.status ? normalizeTransactionStatus(txn.status) : '',
      txn?.providerStatus ? normalizeTransactionStatus(txn.providerStatus) : '',
      txn?.createdAt,
    ].filter(Boolean).join(' ').toLowerCase();
    return searchable.includes(query);
  });
}

export function groupTransactionsByMonth(transactions) {
  const sorted = [...(Array.isArray(transactions) ? transactions : [])].sort((a, b) => {
    const aTime = new Date(a?.createdAt || a?.date || 0).getTime();
    const bTime = new Date(b?.createdAt || b?.date || 0).getTime();
    return (Number.isFinite(bTime) ? bTime : 0) - (Number.isFinite(aTime) ? aTime : 0);
  });
  const groups = new Map();

  sorted.forEach((txn) => {
    const timestamp = new Date(txn?.createdAt || txn?.date || '').getTime();
    const title = Number.isFinite(timestamp) && timestamp > 0
      ? new Date(timestamp).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
      : 'Date unavailable';
    if (!groups.has(title)) groups.set(title, []);
    groups.get(title).push(txn);
  });

  return Array.from(groups, ([title, data]) => ({ title, data }));
}
