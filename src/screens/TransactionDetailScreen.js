import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  TouchableOpacity,
  ScrollView,
  Dimensions,
  Image,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import ViewShot from 'react-native-view-shot';
import QRCode from 'react-native-qrcode-svg';
import * as Sharing from 'expo-sharing';
import * as Print from 'expo-print';
import { Asset } from 'expo-asset';
import { colors } from '../theme/colors';
import { formatCurrency, formatDate } from '../utils/format';
import { useAlert } from '../context/AlertContext';
import { useWallet } from '../context/WalletContext';
import { normalizeTransactionStatus, TRANSACTION_STATUS_LABELS } from '../utils/transactionStatus';
import { mergeVtpassReceipt } from '../utils/vtpassReceipt';
import { maskReceiptIdentifier } from '../utils/receiptPrivacy';
import { buildReceiptTimeline } from '../utils/receiptTimeline';
import { canRefreshVtpassTransaction } from '../utils/vtpassStatusRefresh';
import { useTheme } from '../context/ThemeContext';
import { getBankIdentity, isTrustedBankLogoUrl, resolveNigerianBankLogo } from '../utils/bankBranding';
import { isInternalZannyTransfer, getInternalTransferRecipientName, getInternalTransferRecipientIdentifier } from '../utils/internalTransferReceipt';
import { apiPost } from '../services/apiClient';

const BRAND_LOGO = require('../../assets/icon.png');
const ReceiptCapture = Platform.OS === 'web' ? View : ViewShot;
const BRAND_LOGO_PRINT_URI = 'https://raw.githubusercontent.com/Zanny001/zannypay1-main/d0db4032715933a9b0d7872ffacd5b127bc36dfb/assets/icon.png';

const { width } = Dimensions.get('window');

const escapeHtml = (value) => String(value ?? '').replace(/[&<>\"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;', "'": '&#39;' }[char]));

async function fetchImageAsDataUri(uri) {
  if (!uri) return null;
  try {
    const response = await fetch(uri);
    if (!response.ok) return null;
    const blob = await response.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

// Human-readable transaction type derived from the real category/type the
// backend recorded — no fabricated fields, only what actually happened.
function describeTransactionType(txn) {
  const cat = (txn.category || '').toLowerCase();
  if (cat === 'transfer') return 'Money Transfer';
  if (cat === 'external_bank_transfer') return 'Bank Transfer';
  if (cat === 'bill_payment') return 'Bill Payment';
  if (cat === 'airtime') return 'Airtime Top-up';
  if (cat === 'data') return 'Data Bundle';
  if (cat === 'savings') return 'Savings';
  if (cat === 'flexi credit') return 'Flexi Credit';
  if (cat === 'funding') return 'Wallet Funding';
  if (cat === 'invoices') return 'Invoice';
  if (txn.type === 'invoice') return 'Invoice';
  return txn.category || 'Bill Payment';
}


function formatProviderName(value) {
  const normalized = String(value || '').trim().toLowerCase();
  if (!normalized) return null;
  if (/^mtn(?:[-_ ].*)?$/.test(normalized)) return 'MTN';
  if (/^airtel(?:[-_ ].*)?$/.test(normalized)) return 'Airtel';
  if (/^glo(?:[-_ ].*)?$/.test(normalized)) return 'Glo';
  if (/^(?:9mobile|etisalat)(?:[-_ ].*)?$/.test(normalized)) return '9mobile';
  return normalized.replace(/[-_]+/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function renderSerratedEdge(isTop, backgroundColor) {
  const notchCount = Math.floor((width - 40) / 16);
  return (
    <View style={[styles.serratedContainer, isTop ? styles.serratedTop : styles.serratedBottom]}>
      {Array.from({ length: notchCount }).map((_, i) => (
        <View key={i} style={[styles.serratedNotch, { backgroundColor }]} />
      ))}
    </View>
  );
}

export default function TransactionDetailScreen({ route, navigation }) {
  const { alert } = useAlert();
  const { theme, scheme } = useTheme();
  const { user, createDispute, fetchVtpassBillTransaction } = useWallet();
  const txn = route?.params?.txn && typeof route.params.txn === 'object' ? route.params.txn : null;
  const [displayTxn, setDisplayTxn] = useState(txn || {});
  const receiptRef = useRef(null);
  const qrRef = useRef(null);
  const [receiptVerification, setReceiptVerification] = useState(null);
  const [sharing, setSharing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusLoading, setStatusLoading] = useState(false);
  const [resolvedBankLogoUri, setResolvedBankLogoUri] = useState(null);
  const [bankLogoFailed, setBankLogoFailed] = useState(false);
  const [brandLogoFailed, setBrandLogoFailed] = useState(false);

  // React Navigation may reuse this receipt route for a different transaction.
  // Refresh the displayed data whenever the route payload changes.
  useEffect(() => {
    setDisplayTxn(txn || {});
  }, [txn]);

  useEffect(() => {
    let active = true;
    setReceiptVerification(null);
    if (!displayTxn?.id) return () => { active = false; };
    apiPost('/wallet/receipt-verifications', { transactionId: displayTxn.id })
      .then((result) => {
        if (active && result?.verificationUrl) setReceiptVerification(result);
      })
      .catch(() => {
        if (active) setReceiptVerification(null);
      });
    return () => { active = false; };
  }, [displayTxn?.id]);

  // Prisma Decimal fields serialize as strings over JSON — always coerce with Number().
  const amount = Number(displayTxn.amount ?? 0);
  const fee = Number(displayTxn.fee ?? 0);
  const hasCustomerFee = Number.isFinite(fee) && fee > 0;
  const isDebit = displayTxn.type === 'debit';

  const isCredit = displayTxn.type === 'credit';
  const isInvoice = displayTxn.type === 'invoice';

  const transactionTimestamp = displayTxn.createdAt || displayTxn.date;

  const normalizedStatus = normalizeTransactionStatus(displayTxn.status);
  const statusLabel = TRANSACTION_STATUS_LABELS[normalizedStatus];
  const statusColor = {
    completed: colors.success,
    pending: colors.warning,
    failed: colors.danger,
    reversed: colors.warning,
    refunded: colors.info,
  }[normalizedStatus];
  const statusDotColor = statusColor;
  const timelineEvents = buildReceiptTimeline(displayTxn, normalizedStatus, transactionTimestamp);

  const category = String(displayTxn.category || '').toLowerCase();
  const isExternalBankTransfer = category === 'external_bank_transfer';
  const isInternalTransfer = isInternalZannyTransfer(displayTxn);
  const hasVtpassReference = Boolean(displayTxn.providerRequestId || displayTxn.providerServiceId);
  const canRefreshProviderStatus = canRefreshVtpassTransaction(displayTxn);
  const isVtpassTransaction = hasVtpassReference ||
    ['airtime', 'data', 'bill_payment'].includes(category);
  const recipientName = isInternalTransfer
    ? (getInternalTransferRecipientName(displayTxn) || 'ZannyPay recipient')
    : (displayTxn.recipientName ||
      (isExternalBankTransfer ? String(displayTxn.title || '').replace(/^Bank transfer to\s*/i, '').trim() : '') || 'N/A');
  const bankIdentity = getBankIdentity(displayTxn);
  const recipientBank = isInternalTransfer ? 'ZannyPay' : (isExternalBankTransfer ? bankIdentity.name : null);
  const recipientAccountRaw = isInternalTransfer
    ? getInternalTransferRecipientIdentifier(displayTxn)
    : (isExternalBankTransfer
      ? (displayTxn.recipientAccount || displayTxn.accountNumber || null)
      : (displayTxn.customerIdentifier || displayTxn.customer || null));
  const recipientAccount = maskReceiptIdentifier(recipientAccountRaw);
  const payerAccount = maskReceiptIdentifier(user?.accountNumber);
  const providerName = formatProviderName(displayTxn.serviceProvider || displayTxn.providerServiceId ||
    (String(displayTxn.title || '').match(/^(MTN|AIRTEL|GLO|9MOBILE)\b/i)?.[1] || null));
  const providerService = displayTxn.product || displayTxn.title || describeTransactionType(displayTxn);
  const transactionType = describeTransactionType(displayTxn);
  const reference = displayTxn.reference || displayTxn.id;
  const providerReference = displayTxn.providerTransactionId || displayTxn.providerTransferId || null;
  const totalDebited = Number(displayTxn.totalDebited ?? (amount + fee));
  const rawBankLogoUri = bankIdentity.logoUrl;
  const bankCode = bankIdentity.code || String(displayTxn.subtitle || '').match(/^(\d{2,8})/)?.[1] || '';
  const bankLogoUri = isTrustedBankLogoUrl(rawBankLogoUri) ? rawBankLogoUri : resolvedBankLogoUri;
  const bankMonogram = isInternalTransfer ? 'ZP' : String(recipientBank || 'Bank').trim().slice(0, 2).toUpperCase();

  useEffect(() => {
    let active = true;
    setBankLogoFailed(false);
    setResolvedBankLogoUri(null);
    if (!isExternalBankTransfer || isTrustedBankLogoUrl(rawBankLogoUri) || (!recipientBank && !bankCode)) {
      setResolvedBankLogoUri(null);
      return () => { active = false; };
    }
    resolveNigerianBankLogo(recipientBank, bankCode).then((logoUri) => {
      if (active) setResolvedBankLogoUri(logoUri);
    });
    return () => { active = false; };
  }, [isExternalBankTransfer, recipientBank, bankCode, rawBankLogoUri]);

  // Requery pending VTpass transactions when their receipt is opened. This
  // keeps the receipt/history current without requiring the customer to know
  // that a provider response was delayed. The backend reuses the original
  // provider request ID and never submits a second purchase from this path.
  useEffect(() => {
    let active = true;
    if (!canRefreshProviderStatus || normalizedStatus !== 'pending' || !displayTxn.id) {
      return () => {
        active = false;
      };
    }

    setStatusLoading(true);
    fetchVtpassBillTransaction(displayTxn.id)
      .then((result) => {
        if (active && result?.ok && result.data) {
          setDisplayTxn((current) => mergeVtpassReceipt(current, result.data));
        }
      })
      .catch(() => {
        // Keep the last known pending receipt visible; manual refresh remains available.
      })
      .finally(() => {
        if (active) setStatusLoading(false);
      });

    return () => {
      active = false;
    };
  }, [displayTxn.id, fetchVtpassBillTransaction, canRefreshProviderStatus, normalizedStatus]);

  const checkVtpassStatus = async () => {
    setStatusLoading(true);
    try {
      const result = await fetchVtpassBillTransaction(displayTxn.id);
      if (!result?.ok || !result.data) {
        alert('Status unavailable', result?.error || 'We could not refresh this provider transaction. Try again shortly.', null, { type: 'error' });
        return;
      }
      setDisplayTxn((current) => mergeVtpassReceipt(current, result.data));
      alert(
        result.data.status === 'completed' ? 'Purchase completed'
          : result.data.status === 'failed' ? 'Purchase failed'
            : 'Purchase still processing',
        result.data.message || 'The latest VTpass status has been retrieved.',
        null,
        { type: result.data.status === 'completed' ? 'success' : result.data.status === 'failed' ? 'error' : 'info' },
      );
    } catch {
      alert('Status unavailable', 'We could not refresh this provider transaction. Try again shortly.', null, { type: 'error' });
    } finally {
      setStatusLoading(false);
    }
  };

  const buildReceiptHtml = ({ pdfBankLogoUri = bankLogoUri, brandLogoDataUri = null, bankLogoDataUri = null, qrDataUri = null } = {}) => {
    const receiptPalette = scheme === 'light'
      ? { page: '#F4F8FC', card: '#FFFFFF', text: '#10243A', muted: '#71869B', border: '#DCE7F1', accent: '#087FA8', soft: '#EAF2FA' }
      : { page: '#061426', card: '#0B1D33', text: '#F4F9FF', muted: '#9AAEC4', border: '#1B3B57', accent: '#20C9F3', soft: '#102943' };
    return `
    <html>
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <style>
          * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; color-adjust: exact !important; box-sizing: border-box; }
          html, body { min-height: 100%; background-color: ${receiptPalette.page} !important; }
          @page { margin: 10mm; size: auto; }
          body { font-family: -apple-system, Helvetica, Arial, sans-serif; background: ${receiptPalette.page} !important; padding: 0; margin: 0; color: ${receiptPalette.text}; }
          .card { width: 100%; max-width: 480px; margin: 0 auto; background: ${receiptPalette.card} !important; border: 1px solid ${receiptPalette.border}; border-radius: 20px; padding: 32px; color: ${receiptPalette.text}; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; break-inside: avoid; }
          .logo-row { display: flex; align-items: center; margin-bottom: 24px; }
          .brand-logo { width: 38px; height: 38px; object-fit: contain; border-radius: 9px; margin-right: 10px; }
          .logo-name { font-size: 16px; font-weight: 800; color: ${receiptPalette.text}; }
          .amount { text-align: center; font-size: 34px; font-weight: 800; color: ${receiptPalette.accent}; margin-bottom: 6px; }
          .status { text-align: center; color: ${receiptPalette.text}; font-size: 14px; margin-bottom: 4px; }
          .date { text-align: center; color: ${receiptPalette.muted}; font-size: 12px; margin-bottom: 20px; }
          .dashed { border-top: 1px dashed ${receiptPalette.border}; margin: 20px 0; }
          .row { display: flex; justify-content: space-between; gap: 14px; margin-bottom: 16px; font-size: 13px; overflow-wrap: anywhere; }
          .label { color: ${receiptPalette.muted}; }
          .value { color: ${receiptPalette.text}; font-weight: 600; text-align: right; }
          .bank-identity { display:flex; align-items:center; justify-content:flex-end; gap:8px; color:${receiptPalette.text}; font-weight:600; text-align:right; }
          .bank-logo { width:26px; height:26px; object-fit:contain; border-radius:7px; background:#fff; padding:2px; }
          .bank-mark { width:26px; height:26px; border-radius:7px; display:inline-flex; align-items:center; justify-content:center; background:${receiptPalette.soft}; color:${receiptPalette.accent}; font-size:10px; font-weight:800; }
          .brand-mark { width:38px; height:38px; border-radius:10px; display:inline-flex; align-items:center; justify-content:center; background:#06194A; color:#22B8E6; font-size:20px; font-weight:900; margin-right:10px; }
          .footer-text { text-align: center; color: ${receiptPalette.muted}; font-size: 11px; margin-top: 24px; }
          .qr-section { text-align: center; margin-top: 18px; padding-top: 16px; border-top: 1px dashed ${receiptPalette.border}; }
          .qr-image { width: 112px; height: 112px; background: #fff; padding: 6px; border-radius: 8px; }
          .qr-label { color: ${receiptPalette.accent}; font-size: 9px; font-weight: 800; letter-spacing: 1.2px; margin-top: 8px; }
          .qr-hint { color: ${receiptPalette.muted}; font-size: 9px; margin-top: 4px; }
        </style>
      </head>
      <body>
        <div class="card">
          <div class="logo-row"><img class="brand-logo" src="${escapeHtml(brandLogoDataUri || BRAND_LOGO_PRINT_URI)}" alt="ZannyPay" onerror="this.style.display='none';this.nextElementSibling.style.display='inline-flex'" /><span class="brand-mark" style="display:none">Z</span><div class="logo-name">ZannyPay</div></div>
          <div class="amount">${formatCurrency(amount)}</div>
          <div class="status">${escapeHtml(statusLabel)} Transaction</div>
          <div class="date">${escapeHtml(formatDate(transactionTimestamp))}</div>
          <div class="dashed"></div>
          <div class="row"><span class="label">Transaction Type</span><span class="value">${escapeHtml(transactionType)}</span></div>
          ${(isExternalBankTransfer || isInternalTransfer) ? `<div class="row"><span class="label">Beneficiary</span><span class="value">${escapeHtml(recipientName)}</span></div><div class="row"><span class="label">Destination bank</span><span class="bank-identity">${pdfBankLogoUri ? `<img class="bank-logo" src="${escapeHtml(bankLogoDataUri || pdfBankLogoUri)}" alt="" onerror="this.style.display='none';this.nextElementSibling.style.display='inline-flex'"/><span class="bank-mark" style="display:none">${escapeHtml(bankMonogram)}</span>` : `<span class="bank-mark">${escapeHtml(bankMonogram)}</span>`}${escapeHtml(recipientBank || 'Bank transfer')}</span></div>${recipientAccount ? `<div class="row"><span class="label">${isInternalTransfer ? "ZannyPay account / phone" : "Account number"}</span><span class="value">${escapeHtml(recipientAccount)}</span></div>` : ''}` : ''}
          ${isVtpassTransaction ? `<div class="row"><span class="label">Service provider</span><span class="value">${escapeHtml(providerName || 'Service provider')}</span></div><div class="row"><span class="label">Product / service</span><span class="value">${escapeHtml(providerService)}</span></div>${recipientAccount ? `<div class="row"><span class="label">Customer / recipient</span><span class="value">${escapeHtml(recipientAccount)}</span></div>` : ''}` : ''}
          <div class="row"><span class="label">Reference</span><span class="value">${escapeHtml(reference)}</span></div>
          ${providerReference ? `<div class="row"><span class="label">Provider reference</span><span class="value">${escapeHtml(providerReference)}</span></div>` : ''}
          ${displayTxn.providerStatus ? `<div class="row"><span class="label">Provider status</span><span class="value">${escapeHtml(displayTxn.providerStatus)}</span></div>` : ''}
          ${displayTxn.providerRequestId ? `<div class="row"><span class="label">Provider request ID</span><span class="value">${escapeHtml(displayTxn.providerRequestId)}</span></div>` : ''}
          ${displayTxn.providerLastCheckedAt ? `<div class="row"><span class="label">Last provider check</span><span class="value">${escapeHtml(formatDate(displayTxn.providerLastCheckedAt))}</span></div>` : ''}
          ${isDebit ? `<div class="row"><span class="label">Total debited</span><span class="value">${escapeHtml(formatCurrency(totalDebited))}</span></div>` : ''}
          ${displayTxn.purchasedCode ? `<div class="row"><span class="label">Purchased code</span><span class="value">${escapeHtml(displayTxn.purchasedCode)}</span></div>` : ''}
          ${hasCustomerFee ? `<div class="row"><span class="label">Service fee</span><span class="value">${escapeHtml(formatCurrency(fee))}</span></div>` : ''}
          <div class="row"><span class="label">Payer</span><span class="value">${escapeHtml(user?.name || '')}${payerAccount ? ` · ZannyPay ${escapeHtml(payerAccount)}` : ''}</span></div>
          <div class="dashed"></div>
          <div class="footer-text">Enjoy seamless, secure transfers with ZannyPay.</div>
          ${qrDataUri ? `<div class="qr-section"><img class="qr-image" src="${escapeHtml(qrDataUri)}" alt="Secure receipt verification QR code"/><div class="qr-label">SECURE RECEIPT VERIFICATION</div><div class="qr-hint">Scan to check the latest transaction status</div></div>` : ''}
        </div>
      </body>
    </html>
  `;
  };

  const handleShareImage = async () => {
    try {
      setSharing(true);
      if (Platform.OS === 'web') {
        alert('Image sharing unavailable', 'Use Save as PDF or open this receipt in the ZannyPay mobile app to share it as an image.', null, { type: 'info' });
        return;
      }
      const isAvailable = await Sharing.isAvailableAsync();
      if (!isAvailable) {
        alert('Sharing Unavailable', 'Sharing is not available on this device.', null, { type: 'error' });
        return;
      }
      if (bankLogoUri) await Image.prefetch(bankLogoUri).catch(() => false);
      const uri = await receiptRef.current.capture();
      await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Share Receipt' });
    } catch (error) {
      alert('Could Not Share', 'Something went wrong while creating the receipt image.', null, { type: 'error' });
    } finally {
      setSharing(false);
    }
  };

  const handleSaveDocument = async () => {
    try {
      setSaving(true);
      const pdfBankLogoUri = isInternalTransfer ? BRAND_LOGO_PRINT_URI : (bankLogoUri || (isExternalBankTransfer ? await resolveNigerianBankLogo(recipientBank, bankCode) : null));
      // Resolve the bundled brand asset locally before printing. Remote image
      // loading is unreliable in native print WebViews, so embed both logos as
      // data URIs in the HTML document whenever available.
      const brandAsset = Asset.fromModule(BRAND_LOGO);
      await brandAsset.downloadAsync();
      const [brandLogoDataUri, bankLogoDataUri] = await Promise.all([
        fetchImageAsDataUri(brandAsset.localUri || brandAsset.uri),
        fetchImageAsDataUri(pdfBankLogoUri),
      ]);
      let qrDataUri = null;
      if (receiptVerification?.verificationUrl && qrRef.current?.toDataURL) {
        try {
          qrDataUri = await new Promise((resolve) => {
            qrRef.current.toDataURL((data) => resolve(data ? `data:image/png;base64,${data}` : null));
          });
        } catch {
          qrDataUri = null;
        }
      }
      const { uri } = await Print.printToFileAsync({
        html: buildReceiptHtml({ pdfBankLogoUri, brandLogoDataUri, bankLogoDataUri, qrDataUri }),
        base64: false,
      });
      const isAvailable = await Sharing.isAvailableAsync();
      if (isAvailable) {
        await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: 'Save Receipt', UTI: 'com.adobe.pdf' });
      } else {
        alert('PDF Ready', `Saved to: ${uri}`, null, { type: 'success' });
      }
    } catch (error) {
      alert('Could Not Save', 'Something went wrong while generating the PDF.', null, { type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const submitDispute = async (reason) => {
    const res = await createDispute(displayTxn.id, reason);
    if (!res.ok) {
      alert('Could Not File Dispute', res.error, null, { type: 'error' });
      return;
    }
    if (res.alreadyExists) {
      alert('Already Filed', 'You already have an open dispute for this transaction. Our team is reviewing it.', null, { type: 'info' });
      return;
    }
    alert(
      'Dispute Filed',
      'Your dispute has been recorded and our team will follow up shortly. You can track its status from My Disputes.',
      [
        { text: 'View Disputes', onPress: () => navigation.navigate('Disputes') },
        { text: 'Done', style: 'cancel' },
      ],
      { type: 'success' }
    );
  };

  const handleDispute = () => {
    alert(
      'Report a Dispute',
      "What's the issue with this transaction?",
      [
        { text: 'Unauthorized transaction', onPress: () => submitDispute('Unauthorized transaction') },
        { text: 'Wrong amount', onPress: () => submitDispute('Wrong amount charged') },
        { text: 'Duplicate charge', onPress: () => submitDispute('Duplicate charge') },
        { text: 'Service not received', onPress: () => submitDispute('Service or goods not received') },
        { text: 'Cancel', style: 'cancel' },
      ]
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { backgroundColor: theme.background }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} accessibilityRole="button" accessibilityLabel="Go back">
          <Ionicons name="arrow-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>Transaction Receipt</Text>
        <TouchableOpacity onPress={() => navigation.navigate('Support')} accessibilityRole="button" accessibilityLabel="Contact support">
          <Ionicons name="headset-outline" size={24} color={theme.text} />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.receiptWrapper}>
          <ReceiptCapture ref={Platform.OS === 'web' ? undefined : receiptRef} {...(Platform.OS === 'web' ? {} : { options: { format: 'png', quality: 1 } })} style={[styles.receiptCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={styles.logoRow}>
              {!brandLogoFailed ? <Image source={BRAND_LOGO} style={styles.brandLogo} resizeMode="contain" accessibilityLabel="ZannyPay logo" onError={() => setBrandLogoFailed(true)} /> : <View style={styles.brandLogoFallback}><Text style={styles.brandLogoFallbackText}>Z</Text></View>}
              <Text style={[styles.logoName, { color: theme.text }]}>ZannyPay</Text>
            </View>

            <View style={styles.cardHeader}>
              <Text style={[styles.amount, { color: theme.primary }]}>
                {isInvoice ? '' : normalizedStatus === 'completed' || normalizedStatus === 'pending' || (normalizedStatus === 'refunded' && isCredit) ? (isCredit ? '+' : '-') : ''}
                {formatCurrency(amount)}
              </Text>
              <View style={[styles.statusBadge, { backgroundColor: `${statusColor}22` }]}>
                <Ionicons
                  name={
                    normalizedStatus === 'failed' ? 'close-circle'
                      : normalizedStatus === 'pending' ? 'time'
                        : normalizedStatus === 'reversed' ? 'refresh-circle'
                          : normalizedStatus === 'refunded' ? 'arrow-undo-circle'
                            : 'checkmark-circle'
                  }
                  size={14}
                  color={statusColor}
                />
                <Text style={[styles.statusText, { color: statusColor }]}>{statusLabel} Transaction</Text>
              </View>
              <Text style={[styles.dateText, { color: theme.textMuted }]}>{formatDate(transactionTimestamp)}</Text>
            </View>

            {!isInvoice && timelineEvents.length > 0 && (
              <View style={styles.timeline}>
                {timelineEvents.map((event, idx) => (
                  <React.Fragment key={event.key}>
                    <View style={styles.timelineStep}>
                      <View style={[styles.dot, { backgroundColor: statusDotColor }]} />
                      <Text style={[styles.stepTitle, { color: theme.text }]}>{event.label}</Text>
                      <Text style={[styles.stepDate, { color: theme.textMuted }]}>{formatDate(event.timestamp)}</Text>
                    </View>
                    {idx < timelineEvents.length - 1 && (
                      <View style={[styles.line, { backgroundColor: statusDotColor }]} />
                    )}
                  </React.Fragment>
                ))}
              </View>
            )}

            <View style={[styles.dashedLine, { borderColor: theme.border }]} />

            <View style={styles.detailsList}>
              <View style={[styles.detailRow, { borderBottomColor: theme.border }]}>
                <Text style={[styles.detailLabel, { color: theme.textMuted }]}>Transaction Type</Text>
                <Text style={[styles.detailValue, { color: theme.text }]}>{transactionType}</Text>
              </View>

              {(isExternalBankTransfer || isInternalTransfer) && (
                <>
                  <View style={[styles.detailRow, { borderBottomColor: theme.border }]}>
                    <Text style={[styles.detailLabel, { color: theme.textMuted }]}>Beneficiary</Text>
                    <Text selectable style={[styles.detailValue, { color: theme.text }]}>{recipientName}</Text>
                  </View>
                  <View style={[styles.detailRow, { borderBottomColor: theme.border }]}>
                    <Text style={[styles.detailLabel, { color: theme.textMuted }]}>Destination bank</Text>
                    <View style={styles.bankIdentity}>
                      {(isInternalTransfer || bankLogoUri) && !bankLogoFailed ? (
                        <Image source={isInternalTransfer ? BRAND_LOGO : { uri: bankLogoUri }} style={styles.bankLogo} resizeMode="contain" onError={() => setBankLogoFailed(true)} accessibilityLabel={`${recipientBank || 'Recipient bank'} logo`} />
                      ) : (
                        <View style={[styles.bankLogoFallback, { backgroundColor: theme.surfaceAlt }]}>
                          <Text style={[styles.bankMonogram, { color: theme.primary }]}>{bankMonogram}</Text>
                        </View>
                      )}
                      <Text style={[styles.detailValue, { color: theme.text }]}>{recipientBank || 'Bank transfer'}</Text>
                    </View>
                  </View>
                  {!!recipientAccount && (
                    <View style={[styles.detailRow, { borderBottomColor: theme.border }]}>
                      <Text style={[styles.detailLabel, { color: theme.textMuted }]}>{isInternalTransfer ? "ZannyPay account / phone" : "Account number"}</Text>
                      <Text selectable style={[styles.detailValue, { color: theme.text }]}>{recipientAccount}</Text>
                    </View>
                  )}
                </>
              )}
              {isVtpassTransaction && (
                <>
                  <View style={[styles.detailRow, { borderBottomColor: theme.border }]}>
                    <Text style={[styles.detailLabel, { color: theme.textMuted }]}>Service provider</Text>
                    <Text style={[styles.detailValue, { color: theme.text }]}>{providerName || 'Service provider'}</Text>
                  </View>
                  <View style={[styles.detailRow, { borderBottomColor: theme.border }]}>
                    <Text style={[styles.detailLabel, { color: theme.textMuted }]}>Product / service</Text>
                    <Text style={[styles.detailValue, { color: theme.text }]}>{providerService}</Text>
                  </View>
                  {!!recipientAccount && (
                    <View style={[styles.detailRow, { borderBottomColor: theme.border }]}>
                      <Text style={[styles.detailLabel, { color: theme.textMuted }]}>Recipient / account</Text>
                      <Text selectable style={[styles.detailValue, { color: theme.text }]}>{recipientAccount}</Text>
                    </View>
                  )}
                </>
              )}

              <View style={[styles.detailRow, { borderBottomColor: theme.border }]}>
                <Text style={[styles.detailLabel, { color: theme.textMuted }]}>Payer</Text>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={[styles.detailValue, { color: theme.text }]}>{user?.name}</Text>
                  {!!payerAccount && <Text style={[styles.subDetail, { color: theme.textMuted }]}>ZannyPay | {payerAccount}</Text>}
                </View>
              </View>

              {hasCustomerFee && (
                <View style={[styles.detailRow, { borderBottomColor: theme.border }]}>
                  <Text style={[styles.detailLabel, { color: theme.textMuted }]}>Service fee</Text>
                  <Text style={[styles.detailValue, { color: theme.text }]}>{formatCurrency(fee)}</Text>
                </View>
              )}

              <View style={[styles.detailRow, { borderBottomColor: theme.border }]}>
                <Text style={[styles.detailLabel, { color: theme.textMuted }]}>Reference ID</Text>
                <Text style={[styles.detailValue, { color: theme.text, fontSize: 11 }]}>{reference}</Text>
              </View>
              {!!displayTxn.providerStatus && (
                <View style={[styles.detailRow, { borderBottomColor: theme.border }]}>
                  <Text style={[styles.detailLabel, { color: theme.textMuted }]}>Provider Status</Text>
                  <Text style={[styles.detailValue, { color: theme.text }]}>{displayTxn.providerStatus}</Text>
                </View>
              )}
              {!!providerReference && (
                <View style={[styles.detailRow, { borderBottomColor: theme.border }]}>
                  <Text style={[styles.detailLabel, { color: theme.textMuted }]}>Provider Reference</Text>
                  <Text selectable style={[styles.detailValue, { color: theme.text }]}>{providerReference}</Text>
                </View>
              )}
              {!!displayTxn.providerRequestId && (
                <View style={[styles.detailRow, { borderBottomColor: theme.border }]}>
                  <Text style={[styles.detailLabel, { color: theme.textMuted }]}>Provider Request ID</Text>
                  <Text selectable style={[styles.detailValue, { color: theme.text }]}>{displayTxn.providerRequestId}</Text>
                </View>
              )}
              {isDebit && (
                <View style={[styles.detailRow, { borderBottomColor: theme.border }]}>
                  <Text style={[styles.detailLabel, { color: theme.textMuted }]}>Total debited</Text>
                  <Text style={[styles.detailValue, { color: theme.text }]}>{formatCurrency(totalDebited)}</Text>
                </View>
              )}
              {!!displayTxn.purchasedCode && (
                <View style={[styles.detailRow, { borderBottomColor: theme.border }]}>
                  <Text style={[styles.detailLabel, { color: theme.textMuted }]}>Purchased Code</Text>
                  <Text selectable style={[styles.detailValue, { color: theme.text }]}>{displayTxn.purchasedCode}</Text>
                </View>
              )}
              <View style={[styles.detailRow, { borderBottomColor: theme.border }]}>
                <Text style={[styles.detailLabel, { color: theme.textMuted }]}>Transaction time</Text>
                <Text style={[styles.detailValue, { color: theme.text }]}>{formatDate(transactionTimestamp)}</Text>
              </View>
              {!!displayTxn.providerLastCheckedAt && (
                <View style={[styles.detailRow, { borderBottomColor: theme.border }]}>
                  <Text style={[styles.detailLabel, { color: theme.textMuted }]}>Last provider check</Text>
                  <Text style={[styles.detailValue, { color: theme.text }]}>{formatDate(displayTxn.providerLastCheckedAt)}</Text>
                </View>
              )}
            </View>

            <Text style={[styles.receiptFooterText, { color: theme.textMuted }]}>Enjoy seamless, secure transfers with ZannyPay.</Text>
            {receiptVerification?.verificationUrl ? (
              <View style={styles.receiptQrSection}>
                <View style={styles.receiptQrFrame}>
                  <QRCode value={receiptVerification.verificationUrl} size={112} color="#06194A" backgroundColor="#FFFFFF" getRef={(ref) => { qrRef.current = ref; }} />
                </View>
                <Text style={[styles.receiptQrLabel, { color: theme.primary }]}>SECURE RECEIPT VERIFICATION</Text>
                <Text style={[styles.receiptQrHint, { color: theme.textMuted }]}>Scan to check the latest transaction status</Text>
              </View>
            ) : null}
          </ReceiptCapture>

          {renderSerratedEdge(true, theme.background)}
          {renderSerratedEdge(false, theme.background)}
        </View>
        {isVtpassTransaction && canRefreshProviderStatus && normalizedStatus === 'pending' && (
          <TouchableOpacity style={[styles.statusRefreshButton, { borderColor: theme.border }]} onPress={checkVtpassStatus} disabled={statusLoading}>
            <Ionicons name="refresh" size={17} color="#35D6F5" />
            <Text style={[styles.statusRefreshText, { color: theme.primary }]}>{statusLoading ? 'Checking provider…' : 'Refresh provider status'}</Text>
          </TouchableOpacity>
        )}
      </ScrollView>

      <View style={[styles.footer, { backgroundColor: theme.surface, borderTopColor: theme.border }]}>
        <TouchableOpacity style={styles.footerBtn} onPress={handleShareImage} disabled={sharing}>
          <Ionicons name="share-social-outline" size={20} color={theme.primary} />
          <Text style={[styles.footerBtnText, { color: theme.primary }]} >{sharing ? 'Preparing…' : 'Share as Image'}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.footerBtn} onPress={handleSaveDocument} disabled={saving}>
          <Ionicons name="download-outline" size={20} color={theme.primary} />
          <Text style={[styles.footerBtnText, { color: theme.primary }]} >{saving ? 'Generating…' : 'Save as PDF'}</Text>
        </TouchableOpacity>
        {!isInvoice && (
          <TouchableOpacity style={styles.footerBtn} onPress={handleDispute}>
            <Ionicons name="alert-circle-outline" size={20} color={theme.primary} />
            <Text style={[styles.footerBtnText, { color: theme.primary }]} >Dispute</Text>
          </TouchableOpacity>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#06194A' },
  header: { flexDirection: 'row', justifyContent: 'space-between', padding: 20, alignItems: 'center' },
  headerTitle: { color: '#fff', fontSize: 18, fontWeight: '600' },
  scrollContent: { padding: 20 },

  receiptWrapper: { position: 'relative' },
  receiptCard: { backgroundColor: '#0B1D33', borderRadius: 22, paddingHorizontal: 22, paddingVertical: 30, borderWidth: 1, borderColor: '#1B3B57' },
  serratedContainer: { flexDirection: 'row', position: 'absolute', left: 0, right: 0, justifyContent: 'space-around', overflow: 'hidden' },
  serratedTop: { top: -6 },
  serratedBottom: { bottom: -6 },
  serratedNotch: { width: 12, height: 12, borderRadius: 6, backgroundColor: '#061426' },

  logoRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 24 },
  brandLogo: { width: 38, height: 38, borderRadius: 9, marginRight: 10 },
  brandLogoFallback: { width: 38, height: 38, borderRadius: 10, marginRight: 10, backgroundColor: '#06194A', alignItems: 'center', justifyContent: 'center' },
  brandLogoFallbackText: { color: '#22B8E6', fontSize: 20, fontWeight: '900' },
  logoName: { color: '#fff', fontSize: 16, fontWeight: '800' },
  bankIdentity: { flex: 1.15, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 8 },
  bankLogo: { width: 28, height: 28, borderRadius: 8, backgroundColor: '#fff' },
  bankLogoFallback: { width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  bankMonogram: { fontSize: 10, fontWeight: '800' },

  cardHeader: { alignItems: 'center', marginBottom: 26 },
  amount: { color: '#22B8E6', fontSize: 34, fontWeight: '800', marginBottom: 12, letterSpacing: -0.7 },
  statusBadge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20, marginBottom: 8 },
  statusText: { marginLeft: 6, fontSize: 12, fontWeight: 'bold' },
  dateText: { color: '#A9C1E3', fontSize: 12, marginTop: 4 },

  timeline: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 26, paddingHorizontal: 10 },
  timelineStep: { alignItems: 'center', width: 104 },
  dot: { width: 14, height: 14, borderRadius: 7, marginBottom: 8 },
  stepTitle: { color: '#fff', fontSize: 10, textAlign: 'center' },
  stepDate: { color: '#A9C1E3', fontSize: 8, textAlign: 'center', marginTop: 3 },
  line: { flex: 1, height: 2, marginTop: 6 },

  dashedLine: { height: 1, borderStyle: 'dashed', borderWidth: 1, borderColor: '#1B3B57', borderRadius: 1, marginBottom: 18 },

  detailsList: {},
  detailRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 14, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#1B3B57' },
  detailLabel: { flex: 0.85, color: '#9AAEC4', fontSize: 12 },
  detailValue: { flex: 1.15, color: '#F4F9FF', fontSize: 12, fontWeight: '700', textAlign: 'right', flexWrap: 'wrap' },
  subDetail: { color: '#A9C1E3', fontSize: 11, marginTop: 4 },

  receiptFooterText: { color: '#A9C1E3', fontSize: 11, textAlign: 'center', marginTop: 24 },
  receiptQrSection: { alignItems: 'center', marginTop: 18, paddingTop: 16, borderTopWidth: 1, borderStyle: 'dashed', borderColor: '#1B3B57' },
  receiptQrFrame: { backgroundColor: '#FFFFFF', padding: 6, borderRadius: 9 },
  receiptQrLabel: { fontSize: 9, fontWeight: '900', letterSpacing: 1.1, marginTop: 9 },
  receiptQrHint: { fontSize: 9, marginTop: 4, textAlign: 'center' },

  statusRefreshButton: { minHeight: 46, marginTop: 20, borderWidth: 1, borderColor: '#28516F', borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  statusRefreshText: { color: '#35D6F5', fontSize: 13, fontWeight: '700' },
  footer: { flexDirection: 'row', padding: 16, borderTopWidth: 1, borderTopColor: '#1B3B57', backgroundColor: '#0B1D33' },
  footerBtn: { flex: 1, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', paddingVertical: 15 },
  footerBtnText: { color: '#35D6F5', fontSize: 13, fontWeight: 'bold', marginLeft: 6 },
});
