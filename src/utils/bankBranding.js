// Nigerian bank marks are sourced from the MIT-licensed Nigerian Bank Logos
// catalog. Only its PNG CDN path is accepted; untrusted transaction URLs are
// never rendered as remote images.
const BANK_LOGO_CDN_PREFIX = 'https://cdn.jsdelivr.net/gh/Nigerian-Bank-Logos/ng-bank-logos@c843d5f6b3ca87d94d17807baf1b92e9398a61a5/logos/ngn/png/';
const BANK_INDEX_URL = 'https://cdn.jsdelivr.net/gh/Nigerian-Bank-Logos/ng-bank-logos@c843d5f6b3ca87d94d17807baf1b92e9398a61a5/dist/banks_NGN.json';

let bankIndexPromise = null;

function normalizeBankName(value) {
  return String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export function isTrustedBankLogoUrl(value) {
  return typeof value === 'string'
    && value.startsWith(BANK_LOGO_CDN_PREFIX)
    && !/[<>"'\s]/.test(value);
}

export function findBankLogo(index, bankName, bankCode) {
  const banks = Array.isArray(index?.banks) ? index.banks : [];
  const code = String(bankCode || '').trim();
  const name = normalizeBankName(bankName);
  const byCode = code ? banks.find((entry) => String(entry.bankCode || '') === code || String(entry.scCode || '') === code) : null;
  const byName = name ? banks.find((entry) => [entry.name, ...(Array.isArray(entry.aliases) ? entry.aliases : [])]
    .some((candidate) => normalizeBankName(candidate) === name)) : null;
  const upstreamPrefix = 'https://cdn.jsdelivr.net/gh/Nigerian-Bank-Logos/ng-bank-logos@main/logos/ngn/png/';
  for (const match of [byCode, byName]) {
    const sourceLogo = match?.logos?.png;
    if (typeof sourceLogo !== 'string' || !sourceLogo.startsWith(upstreamPrefix)) continue;
    const pinnedLogo = BANK_LOGO_CDN_PREFIX + sourceLogo.slice(upstreamPrefix.length);
    if (isTrustedBankLogoUrl(pinnedLogo)) return pinnedLogo;
  }
  return null;
}

export async function resolveNigerianBankLogo(bankName, bankCode) {
  if (!bankName && !bankCode) return null;
  if (!bankIndexPromise) {
    bankIndexPromise = fetch(BANK_INDEX_URL)
      .then((response) => {
        if (!response.ok) throw new Error('Bank logo catalog unavailable');
        return response.json();
      })
      .catch((error) => {
        bankIndexPromise = null;
        throw error;
      });
  }
  try {
    const index = await bankIndexPromise;
    return findBankLogo(index, bankName, bankCode);
  } catch {
    return null;
  }
}

// Read the bank identity from both normalized API fields and the nested
// provider metadata shapes used by older transfer records. Never render an
// arbitrary transaction-supplied URL; URL trust is checked separately.
const firstText = (...values) => values.find((value) => typeof value === 'string' && value.trim())?.trim() || null;

export function getBankIdentity(transaction = {}) {
  const metadata = transaction.metadata && typeof transaction.metadata === 'object' ? transaction.metadata : {};
  const recipient = metadata.recipient && typeof metadata.recipient === 'object' ? metadata.recipient : {};
  const transfer = metadata.transfer && typeof metadata.transfer === 'object' ? metadata.transfer : {};
  const bankObject = transaction.bank && typeof transaction.bank === 'object' ? transaction.bank : {};
  const recipientBankObject = transaction.recipientBank && typeof transaction.recipientBank === 'object' ? transaction.recipientBank : {};
  const metadataBank = metadata.bank && typeof metadata.bank === 'object' ? metadata.bank : {};
  const recipientBankMetadata = recipient.bank && typeof recipient.bank === 'object' ? recipient.bank : {};
  const transferBankMetadata = transfer.bank && typeof transfer.bank === 'object' ? transfer.bank : {};

  return {
    name: firstText(
      transaction.recipientBank, transaction.recipientBankName, transaction.bankName,
      transaction.destinationBank, typeof transaction.bank === 'string' ? transaction.bank : null,
      bankObject.name, recipientBankObject.name, metadata.recipientBank,
      metadata.recipientBankName, metadata.bankName, metadata.destinationBank,
      typeof metadata.bank === 'string' ? metadata.bank : null, recipient.bankName, recipient.bank, recipientBankMetadata.name, transfer.bankName, transfer.bank, transferBankMetadata.name, metadataBank.name,
    ),
    code: firstText(
      transaction.bankCode, transaction.recipientBankCode, transaction.destinationBankCode,
      bankObject.code, recipientBankObject.code, metadata.bankCode, metadata.recipientBankCode,
      metadata.destinationBankCode, recipient.bankCode, recipientBankMetadata.code, transfer.bankCode, transferBankMetadata.code, metadataBank.code,
    ),
    logoUrl: firstText(
      transaction.recipientBankLogo, transaction.bankLogoUrl, transaction.bankLogo,
      metadata.recipientBankLogo, metadata.bankLogoUrl, metadata.bankLogo,
      recipient.bankLogoUrl, recipientBankMetadata.logoUrl, transfer.bankLogoUrl, transferBankMetadata.logoUrl,
    ),
  };
}
