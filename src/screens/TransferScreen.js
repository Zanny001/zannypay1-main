import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  Image,
  TextInput,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  Modal,
  ActivityIndicator,
  FlatList,
  Animated,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import GradientButton from '../components/GradientButton';
import TransferAmountKeypad from '../components/TransferAmountKeypad';
import SuccessModal from '../components/SuccessModal';
import { colors } from '../theme/colors';
import { useTheme } from '../context/ThemeContext';
import { useWallet } from '../context/WalletContext';
import { formatCurrency, formatDate } from '../utils/format';
import { useAlert } from '../context/AlertContext';
import { apiGet } from '../services/apiClient';
import { maskReceiptIdentifier } from '../utils/receiptPrivacy';

const QUICK_AMOUNTS = [500, 1000, 2000, 5000, 10000];

export default function TransferScreen({ navigation, route }) {
  const { alert } = useAlert();
  const { theme } = useTheme();
  const { balance, isBalanceHidden, toggleBalanceHidden, transferMoney, getPendingTransferAttempt, verifyPendingTransfer, transactions, resolveRecipient, beneficiaries, fetchBeneficiaries } = useWallet();

  // 'bank' = external transfer, 'zanny' = internal ZannyPay-to-ZannyPay transfer
  const [tab, setTab] = useState('bank');
  const [subTab, setSubTab] = useState('recent');

  const [account, setAccount] = useState('');
  const [bank, setBank] = useState('');
  const [bankCode, setBankCode] = useState('');
  const [banks, setBanks] = useState([]);
  const [bankLookupError, setBankLookupError] = useState(null);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [pin, setPin] = useState('');

  const [bankModalVisible, setBankModalVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showPinModal, setShowPinModal] = useState(false);
  const [showReview, setShowReview] = useState(false);
  const [successInfo, setSuccessInfo] = useState(null); // { message, txn } while the success modal is shown
  const [loading, setLoading] = useState(false);
  const [transferStage, setTransferStage] = useState('preparing');
  const [pendingTransfer, setPendingTransfer] = useState(null);
  const [checkingTransfer, setCheckingTransfer] = useState(false);

  const scrollRef = useRef(null);

  // Animated tab underline
  const tabAnim = useRef(new Animated.Value(0)).current;
  // Animated fade for whichever list (recent/saved) is showing
  const listFade = useRef(new Animated.Value(1)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!loading) {
      pulseAnim.setValue(1);
      return undefined;
    }
    const pulse = Animated.loop(Animated.sequence([
      Animated.timing(pulseAnim, { toValue: 1.12, duration: 650, useNativeDriver: true }),
      Animated.timing(pulseAnim, { toValue: 1, duration: 650, useNativeDriver: true }),
    ]));
    pulse.start();
    return () => pulse.stop();
  }, [loading, pulseAnim]);

  // Real saved recipients (from the backend-persisted Beneficiary model —
  // see WalletContext) and real recent transfers (derived from actual
  // transaction history). This used to read its own separate local copy
  // straight out of AsyncStorage, which drifted out of sync the moment
  // BeneficiariesScreen moved onto the backend API — now it shares the
  // exact same `beneficiaries` the rest of the app uses, so adding or
  // removing a recipient anywhere is reflected here immediately too.
  const [resolvedRecipient, setResolvedRecipient] = useState(null);
  const recipientIsVerified = tab === 'bank' ? resolvedRecipient?.verified === true : Boolean(resolvedRecipient);
  const [resolving, setResolving] = useState(false);
  const resolveDebounceRef = useRef(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      fetchBeneficiaries();
      getPendingTransferAttempt().then((attempt) => {
        if (active && (attempt?.reference || attempt?.key)) {
          setPendingTransfer((current) => current || {
            reference: attempt.reference || null,
            key: attempt.key,
            retryAllowed: false,
            message: 'A previous bank transfer is awaiting confirmation. Check its status before starting another transfer.',
          });
        }
      }).catch(() => {
        // Keep the transfer form available if local recovery data is unavailable.
      });
      return () => { active = false; };
    }, [fetchBeneficiaries, getPendingTransferAttempt])
  );

  // On web, private browser storage is intentionally disabled. Recover any
  // payout already recorded by the backend from the authenticated transaction
  // feed instead; the server remains authoritative after reload or relogin.
  useEffect(() => {
    if (pendingTransfer) return;
    const pending = (transactions || []).find((txn) => {
      const category = String(txn.category || '').toLowerCase();
      const transactionStatus = String(txn.status || '').toLowerCase();
      const providerStatus = String(txn.providerStatus || '').toLowerCase();
      // A local pending reservation remains unresolved even when Paystack
      // has not yet returned a provider status (providerStatus='initiating').
      // Prefer surfacing recovery over allowing a second payout.
      const unresolvedLocally = ['pending', 'processing'].includes(transactionStatus);
      const unresolvedWithProvider = [
        'initiating',
        'pending',
        'processing',
        'otp',
        'received',
      ].includes(providerStatus);
      return txn.type === 'debit' &&
        category === 'external_bank_transfer' &&
        (unresolvedLocally || unresolvedWithProvider) &&
        (txn.reference || txn.idempotencyKey);
    });
    if (pending) {
      setPendingTransfer({
        reference: pending.reference || null,
        key: pending.idempotencyKey || null,
        retryAllowed: false,
        message: 'A previous bank transfer is awaiting provider confirmation. Check its status before starting another transfer.',
      });
    }
  }, [transactions, pendingTransfer]);


  const recentTransfers = useMemo(() => {
    const transferTxns = (transactions || []).filter(
      (t) => t.type === 'debit' &&
        ['transfer', 'external_bank_transfer'].includes((t.category || '').toLowerCase()) &&
        t.recipientAccount
    );
    const seen = new Set();
    const items = [];
    for (const t of transferTxns) {
      if (seen.has(t.recipientAccount)) continue;
      seen.add(t.recipientAccount);
      items.push({
        id: t.id,
        name: (t.title || '').replace(/^(?:Transfer to |Bank transfer to )/i, ''),
        acc: t.recipientAccount,
        bank: t.bank || null,
        date: formatDate(t.createdAt).split(' · ')[0],
      });
      if (items.length >= 6) break;
    }
    return items;
  }, [transactions]);

  // Load the authoritative Nigerian bank directory from Paystack. Bank
  // codes are provider identifiers; display labels must never be used as
  // substitutes when resolving an account.
  useEffect(() => {
    let active = true;
    apiGet('/wallet/banks')
      .then((response) => {
        if (active) setBanks(Array.isArray(response?.banks) ? response.banks : []);
      })
      .catch((error) => {
        if (active) setBankLookupError(error.message || 'Bank directory unavailable.');
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!bank || bankCode || !banks.length) return;
    const match = banks.find((item) => item.name.toLowerCase() === bank.toLowerCase());
    if (match) setBankCode(match.code);
  }, [bank, bankCode, banks]);

  // Resolve the destination name through Paystack for external bank
  // accounts. Internal ZannyPay recipients continue using the user lookup.
  // A transfer must not proceed to a bank unless this verification succeeds.
  useEffect(() => {
    let active = true;
    setResolvedRecipient(null);
    setBankLookupError(null);
    setResolving(false);
    if (resolveDebounceRef.current) clearTimeout(resolveDebounceRef.current);

    const cleaned = (account || '').trim();
    if (tab === 'bank') {
      if (cleaned.length !== 10 || !bankCode) return () => { active = false; };
      resolveDebounceRef.current = setTimeout(async () => {
        if (active) setResolving(true);
        try {
          const result = await apiGet(
            `/wallet/resolve-bank-account?accountNumber=${encodeURIComponent(cleaned)}&bankCode=${encodeURIComponent(bankCode)}`,
          );
          if (active) {
            setResolvedRecipient({
              name: result.accountName,
              accountNumber: result.accountNumber,
              bankName: result.bankName,
              verified: result.verified === true,
            });
          }
        } catch (error) {
          if (active) setBankLookupError(error.message || 'Could not verify this bank account.');
        } finally {
          if (active) setResolving(false);
        }
      }, 300);
    } else {
      if (cleaned.length < 10) return () => { active = false; };
      resolveDebounceRef.current = setTimeout(async () => {
        if (active) setResolving(true);
        try {
          const result = await resolveRecipient(cleaned);
          if (active && result.ok) {
            setResolvedRecipient(result.recipient);
          } else if (active) {
            setBankLookupError(result?.error || 'No matching ZannyPay account was found.');
          }
        } catch (error) {
          if (active) setBankLookupError(error.message || 'Could not verify this ZannyPay recipient.');
        } finally {
          if (active) setResolving(false);
        }
      }, 300);
    }

    return () => {
      active = false;
      clearTimeout(resolveDebounceRef.current);
    };
  }, [account, bankCode, tab, resolveRecipient]);

  useEffect(() => {
    Animated.spring(tabAnim, {
      toValue: tab === 'bank' ? 0 : 1,
      useNativeDriver: true,
      friction: 8,
    }).start();
  }, [tab, tabAnim]);

  useEffect(() => {
    listFade.setValue(0);
    Animated.timing(listFade, {
      toValue: 1,
      duration: 250,
      useNativeDriver: true,
    }).start();
  }, [subTab, listFade]);

  useEffect(() => {
    const params = route?.params;
    if (params?.initialTab === 'bank' || params?.initialTab === 'zanny') {
      setTab(params.initialTab);
      setBank(params.initialTab === 'zanny' ? 'ZannyPay' : '');
      setBankCode('');
    }
    if (params?.prefillAccount) {
      setAccount(params.prefillAccount);
      if (params.prefillBank) {
        setBank(params.prefillBank);
        setTab('bank');
      } else if (!params.initialTab) {
        setTab('zanny');
      }
    }
    // Used by the QR "Scan to Pay" flow — a requested-amount code (see
    // QRPayScreen's "My Code" tab) prefills the amount too, not just who
    // to pay, so scanning a code with a set price is genuinely one-tap
    // faster than a manual transfer.
    if (params?.prefillAmount) {
      setAmount(String(params.prefillAmount));
    }
  }, [route?.params]);

  const filteredBanks = banks.filter((item) =>
    item.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const savedForCurrentTab = useMemo(() => {
    if (tab === 'zanny') return beneficiaries.filter((b) => !b.bank || b.bank === 'ZannyPay');
    return beneficiaries.filter((b) => b.bank && b.bank !== 'ZannyPay');
  }, [beneficiaries, tab]);

  const handleTabSwitch = (newTab) => {
    setTab(newTab);
    setSubTab('recent');
    setBankCode('');
    setResolvedRecipient(null);
    setBankLookupError(null);
    if (newTab === 'bank' && bank === 'ZannyPay') setBank('');
    if (newTab === 'zanny') setBank('ZannyPay');
  };

  const focusAmountField = () => {
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  };

  const handlePickRecent = (item) => {
    setTab(item.bank ? 'bank' : 'zanny');
    setAccount(item.acc);
    setBank(item.bank || '');
    setBankCode('');
    focusAmountField();
  };

  const handlePickSaved = (item) => {
    setTab(item.bank && item.bank !== 'ZannyPay' ? 'bank' : 'zanny');
    setAccount(item.accountNumber);
    setBank(item.bank && item.bank !== 'ZannyPay' ? item.bank : '');
    setBankCode('');
    focusAmountField();
  };

  const handleInitiateTransfer = () => {
    if (pendingTransfer && !pendingTransfer.retryAllowed) {
      alert('Transfer awaiting confirmation', 'Check the existing transfer status first. Do not start another payout while this one is unresolved.');
      return;
    }
    if (!account || !amount) {
      alert('Missing Info', 'Please enter an account number and amount.');
      return;
    }
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0 || numericAmount > 10000000 || !/^\d+(?:\.\d{0,2})?$/.test(String(amount))) {
      alert('Invalid Amount', 'Enter an amount greater than zero, up to ₦10,000,000, with no more than two decimal places.');
      return;
    }
    if (tab === 'bank' && !bank) {
      alert('Missing Info', 'Please select a destination bank.');
      return;
    }
    if (tab === 'bank' && (!resolvedRecipient?.verified || resolving)) {
      alert('Verify Account', 'Select a bank and enter a valid 10-digit account number. Wait for the account name to be confirmed before continuing.');
      return;
    }
    if (tab === 'zanny' && (!resolvedRecipient || resolving)) {
      alert('Verify Recipient', 'Enter a valid ZannyPay account number or phone number and wait for the recipient name to be confirmed before continuing.');
      return;
    }
    if (parseFloat(amount) > balance) {
      alert('Insufficient Funds', 'You do not have enough balance for this transfer.');
      return;
    }
    setShowReview(true);
  };

  const handleConfirmTransfer = async () => {
    if (pendingTransfer && !pendingTransfer.retryAllowed) {
      setShowPinModal(false);
      alert('Transfer awaiting confirmation', 'The existing payout is not confirmed yet. Check its status instead of submitting another transfer.');
      return;
    }
    if (pin.length !== 4) {
      alert('Invalid PIN', 'Please enter your 4-digit transaction PIN.');
      return;
    }

    setLoading(true);
    setTransferStage('preparing');
    let res;
    try {
      res = await transferMoney({
        recipientAccount: account,
        bank: tab === 'zanny' ? 'ZannyPay' : bank,
        bankCode: tab === 'bank' ? bankCode : undefined,
        recipientName: resolvedRecipient?.name,
        amount,
        note,
        pin,
        onProgress: setTransferStage,
      });
    } catch (error) {
      res = { ok: false, error: error?.message || 'The transfer could not be confirmed.' };
    } finally {
      setLoading(false);
      setTransferStage('preparing');
    }
    setShowPinModal(false);
    setPin('');

    if (res.pending) {
      if (res.reference || res.recoveryKey) setPendingTransfer({ reference: res.reference || null, key: res.recoveryKey || null, retryAllowed: false, message: res.message || 'Your bank transfer is still being confirmed.' });
      const referenceText = res.reference ? ` Reference: ${res.reference}.` : '';
      alert(
        'Transfer Processing',
        `${res.message || 'Your bank transfer is still being confirmed.'}${referenceText} Do not submit this payment again. Check your transaction history for updates.`,
      );
      return;
    }

    if (!res.ok) {
      if (res.terminal) setPendingTransfer(null);
      alert(
        res.uncertain ? 'Transfer Status Unconfirmed' : 'Transfer Failed',
        res.error || 'The transfer could not be confirmed.',
      );
      return;
    }

    setSuccessInfo({ message: `Sent ${formatCurrency(amount)} to ${resolvedRecipient?.name || account}.`, txn: res.txn });
  };

  const handleCheckPendingTransfer = async () => {
    if ((!pendingTransfer?.reference && !pendingTransfer?.key) || checkingTransfer) return;
    setCheckingTransfer(true);
    try {
      const result = await verifyPendingTransfer({ reference: pendingTransfer.reference, key: pendingTransfer.key });
      if (!result.ok) throw new Error(result.error || 'Transfer status could not be checked.');
      const status = result.status;
      if (status === 'completed' || status === 'success') {
        setPendingTransfer(null);
        alert('Transfer successful', 'Paystack has confirmed this transfer. Your transaction history has been refreshed.');
      } else if (status === 'failed' || status === 'reversed') {
        setPendingTransfer(null);
        alert(status === 'reversed' ? 'Transfer reversed' : 'Transfer failed', 'Paystack has confirmed the final transfer status. Your wallet and transaction history have been refreshed.');
      } else if (status === 'not_found') {
        setPendingTransfer((current) => current ? {
          ...current,
          retryAllowed: true,
          message: 'The server has not recorded this attempt yet. You may retry only the exact same bank, account, amount and note so ZannyPay reuses the original recovery key.',
        } : current);
        alert('Transfer not yet recorded', 'No payout record exists yet. You may retry only the exact same transfer details; the original recovery key will be reused. Do not create a different payout.');
      } else {
        setPendingTransfer((current) => current ? { ...current, message: 'Paystack has not confirmed a final status yet. Do not submit this transfer again.' } : current);
        alert('Transfer still processing', 'No final provider confirmation is available yet. Do not send the payment again; check the status later.');
      }
    } catch (error) {
      alert('Unable to verify transfer', error.message || 'Transfer status could not be checked. Your existing transfer remains unchanged.');
    } finally {
      setCheckingTransfer(false);
    }
  };

  const renderRecentItem = (item) => (
    <TouchableOpacity key={item.id} style={styles.contactItem} onPress={() => handlePickRecent(item)}>
      <View style={[styles.contactAvatar, { backgroundColor: theme.surfaceAlt }]}>
        <Text style={[styles.contactAvatarText, { color: theme.text }]}>{item.name.charAt(0)}</Text>
      </View>
      <View style={styles.contactInfo}>
        <Text style={[styles.contactName, { color: theme.text }]} numberOfLines={1}>{item.name}</Text>
        <Text style={[styles.contactDetails, { color: theme.textMuted }]}>{item.acc}{item.bank ? `  •  ${item.bank}` : ''}</Text>
        {item.date ? <Text style={[styles.contactDate, { color: theme.textMuted }]}>Last transfer on {item.date}</Text> : null}
      </View>
      <MaterialCommunityIcons name="bank-transfer" size={18} color={theme.textMuted} />
    </TouchableOpacity>
  );

  const renderSavedItem = (item) => (
    <TouchableOpacity key={item.id} style={styles.contactItem} onPress={() => handlePickSaved(item)}>
      <View style={[styles.contactAvatar, { backgroundColor: theme.surfaceAlt }]}>
        <Text style={[styles.contactAvatarText, { color: theme.text }]}>{item.name.charAt(0)}</Text>
      </View>
      <View style={styles.contactInfo}>
        <Text style={[styles.contactName, { color: theme.text }]} numberOfLines={1}>{item.name}</Text>
        <Text style={[styles.contactDetails, { color: theme.textMuted }]}>{item.accountNumber}{item.bank ? `  •  ${item.bank}` : ''}</Text>
      </View>
      <Ionicons name="flash-outline" size={18} color={theme.primary} />
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>
          {tab === 'bank' ? 'Transfer to Bank' : 'Transfer to ZannyPay'}
        </Text>
        <TouchableOpacity onPress={() => navigation.navigate('History')}>
          <Ionicons name="receipt-outline" size={22} color={theme.text} />
        </TouchableOpacity>
      </View>

      {/* Animated Tabs */}
      <View style={[styles.tabContainer, { borderBottomColor: theme.border }]}>
        <TouchableOpacity style={styles.tabBtn} onPress={() => handleTabSwitch('bank')}>
          <Text style={[styles.tabText, { color: tab === 'bank' ? theme.primary : theme.textMuted }]}>To Bank</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.tabBtn} onPress={() => handleTabSwitch('zanny')}>
          <Text style={[styles.tabText, { color: tab === 'zanny' ? theme.primary : theme.textMuted }]}>To ZannyPay</Text>
        </TouchableOpacity>
        <Animated.View
          style={[
            styles.tabIndicator,
            {
              backgroundColor: theme.primary,
              left: tabAnim.interpolate({ inputRange: [0, 1], outputRange: ['5%', '55%'] }),
            },
          ]}
        />
      </View>

      <ScrollView ref={scrollRef} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {pendingTransfer ? (
          <View style={[styles.pendingTransferCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={styles.pendingTransferHeader}>
              <Ionicons name="time-outline" size={20} color={theme.warning || theme.primary} />
              <Text style={[styles.pendingTransferTitle, { color: theme.text }]}>Bank transfer awaiting confirmation</Text>
            </View>
            <Text style={[styles.pendingTransferMessage, { color: theme.textMuted }]}>{pendingTransfer.message}</Text>
            <Text style={[styles.pendingTransferReference, { color: theme.textMuted }]}>Reference: {pendingTransfer.reference || 'Provider reference not yet available'}</Text>
            <TouchableOpacity
              style={[styles.pendingTransferButton, { backgroundColor: theme.primary, opacity: checkingTransfer ? 0.65 : 1 }]}
              onPress={handleCheckPendingTransfer}
              disabled={checkingTransfer}
              accessibilityRole="button"
              accessibilityLabel="Check bank transfer status"
            >
              {checkingTransfer ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.pendingTransferButtonText}>Check transfer status</Text>}
            </TouchableOpacity>
          </View>
        ) : null}

        <View style={styles.balanceRow}>
          <Text style={[styles.balanceText, { color: theme.textMuted }]}>Available balance</Text>
          <View style={styles.balanceValueRow}>
            <Text style={[styles.balanceText, { color: theme.primary, fontWeight: '800' }]}>
              {isBalanceHidden ? '₦ ••••••' : formatCurrency(balance)}
            </Text>
            <TouchableOpacity onPress={() => toggleBalanceHidden?.()} accessibilityLabel={isBalanceHidden ? 'Show balance' : 'Hide balance'}>
              <Ionicons name={isBalanceHidden ? 'eye-off-outline' : 'eye-outline'} size={18} color={theme.textMuted} />
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.transferSteps}>
          <View style={styles.transferStep}>
            <View style={[styles.transferStepCircle, { backgroundColor: theme.primary }]}>
              <Text style={styles.transferStepNumber}>1</Text>
            </View>
            <Text style={[styles.transferStepLabel, { color: theme.text }]}>Recipient</Text>
          </View>
          <View style={[styles.transferStepLine, { backgroundColor: recipientIsVerified ? theme.primary : theme.border }]} />
          <View style={styles.transferStep}>
            <View style={[styles.transferStepCircle, { backgroundColor: recipientIsVerified ? theme.primary : theme.surfaceAlt }]}>
              <Text style={[styles.transferStepNumber, { color: recipientIsVerified ? '#06194A' : theme.textMuted }]}>2</Text>
            </View>
            <Text style={[styles.transferStepLabel, { color: recipientIsVerified ? theme.text : theme.textMuted }]}>Amount</Text>
          </View>
        </View>

        <Text style={[styles.label, { color: theme.text }]}>Account Number</Text>
        <TextInput
          style={[styles.input, { backgroundColor: theme.surface, borderColor: theme.border, color: theme.text }]}
          placeholder={tab === 'bank' ? '0000000000' : 'Account No. or Phone No.'}
          placeholderTextColor={theme.textMuted}
          keyboardType="number-pad"
          value={account}
          onChangeText={(value) => {
            const cleaned = value.replace(/\D/g, '').slice(0, tab === 'bank' ? 10 : 13);
            setResolvedRecipient(null);
            setBankLookupError(null);
            setAccount(cleaned);
            // A 10-digit Nigerian account number does not encode its bank.
            // Present the registered bank directory immediately so the user
            // can choose the correct institution before name resolution.
            if (tab === 'bank' && cleaned.length === 10 && !bankCode) {
              setSearchQuery('');
              setBankModalVisible(true);
            }
          }}
          maxLength={tab === 'bank' ? 10 : 13}
        />

        {resolving && (
          <View style={styles.resolveBanner}>
            <ActivityIndicator size="small" color={theme.textMuted} />
            <Text style={[styles.resolveText, { color: theme.textMuted }]}>Looking up recipient…</Text>
          </View>
        )}
        {!resolving && bankLookupError && (
          <View style={[styles.resolveBanner, { backgroundColor: `${theme.danger || '#dc2626'}15` }]}>
            <Ionicons name="alert-circle" size={16} color={theme.danger || '#dc2626'} />
            <Text style={[styles.resolveText, { color: theme.danger || '#dc2626' }]}>{bankLookupError}</Text>
          </View>
        )}
        {!resolving && resolvedRecipient?.verified === true && tab === 'bank' && (
          <View style={[styles.verifiedRecipientCard, { backgroundColor: theme.surface, borderColor: theme.primary }]}>
            <View style={styles.verifiedRecipientHeader}>
              <Ionicons name="shield-checkmark" size={19} color={theme.primary} />
              <Text style={[styles.verifiedRecipientEyebrow, { color: theme.primary }]}>ACCOUNT NAME VERIFIED</Text>
            </View>
            <Text style={[styles.verifiedRecipientName, { color: theme.text }]}>{resolvedRecipient.name}</Text>
            <Text style={[styles.verifiedRecipientMeta, { color: theme.textMuted }]}>
              {resolvedRecipient.accountNumber}  ·  {resolvedRecipient.bankName || bank}
            </Text>
            <Text style={[styles.verifiedRecipientFootnote, { color: theme.textMuted }]}>
              Confirm this name and account number carefully before any withdrawal.
            </Text>
          </View>
        )}

        {!resolving && tab === 'zanny' && resolvedRecipient && (
          <View style={[styles.verifiedRecipientCard, { backgroundColor: theme.surface, borderColor: theme.primary }]}>
            <View style={styles.verifiedRecipientHeader}>
              <Ionicons name="shield-checkmark" size={19} color={theme.primary} />
              <Text style={[styles.verifiedRecipientEyebrow, { color: theme.primary }]}>ZANNYPAY RECIPIENT VERIFIED</Text>
            </View>
            <Text style={[styles.verifiedRecipientName, { color: theme.text }]}>{resolvedRecipient.name || 'ZannyPay recipient'}</Text>
            <Text style={[styles.verifiedRecipientMeta, { color: theme.textMuted }]}>
              ZannyPay account · {(resolvedRecipient.businessAccountNumber === account && resolvedRecipient.businessAccountNumber) || resolvedRecipient.accountNumber || maskReceiptIdentifier(resolvedRecipient.phone || account) || 'Verified account'}
            </Text>
            <Text style={[styles.verifiedRecipientFootnote, { color: theme.textMuted }]}>
              Check the recipient name before confirming this transfer.
            </Text>
          </View>
        )}

        {tab === 'bank' ? (
          <>
            <Text style={[styles.label, { color: theme.text }]}>Select Bank</Text>
            <TouchableOpacity
              style={[styles.dropdownTrigger, { backgroundColor: theme.surface, borderColor: theme.border }]}
              onPress={() => setBankModalVisible(true)}
            >
              <Text style={{ color: bank ? theme.text : theme.textMuted, fontWeight: '600' }}>
                {bank || 'Choose a bank'}
              </Text>
              <Ionicons name="chevron-forward" size={20} color={theme.textMuted} />
            </TouchableOpacity>
          </>
        ) : (
          <View style={[styles.zannyStaticSelect, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={[styles.zannyStaticIcon, { backgroundColor: theme.primary }]}>
              <Text style={styles.zannyStaticIconText}>Z</Text>
            </View>
            <Text style={[styles.zannyStaticText, { color: theme.text }]}>ZannyPay</Text>
          </View>
        )}

        {recipientIsVerified ? (
          <>
            <Text style={[styles.label, { color: theme.text }]}>Amount</Text>
            <TransferAmountKeypad amount={amount} onChange={setAmount} theme={theme} disabled={loading || showPinModal} />
            <View style={styles.quickAmountRow}>
              {QUICK_AMOUNTS.map((preset) => (
                <TouchableOpacity
                  key={preset}
                  style={[styles.quickAmountChip, { backgroundColor: theme.surfaceAlt, borderColor: theme.border }]}
                  onPress={() => setAmount(String(preset))}
                >
                  <Text style={[styles.quickAmountText, { color: theme.text }]}>{preset.toLocaleString()}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={[styles.label, { color: theme.text }]}>Add a Note (Optional)</Text>
            <TextInput
              style={[styles.input, { backgroundColor: theme.surface, borderColor: theme.border, color: theme.text }]}
              placeholder="What is this for?"
              placeholderTextColor={theme.textMuted}
              value={note}
              onChangeText={setNote}
            />

            <GradientButton title="Review transfer" onPress={handleInitiateTransfer} style={{ marginTop: 30 }} />
          </>
        ) : (
          <View style={[styles.nextStepCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Ionicons name="shield-checkmark-outline" size={22} color={theme.primary} />
            <View style={styles.nextStepCopy}>
              <Text style={[styles.nextStepTitle, { color: theme.text }]}>Verify recipient to continue</Text>
              <Text style={[styles.nextStepText, { color: theme.textMuted }]}>
                We will confirm the destination name before unlocking amount entry.
              </Text>
            </View>
          </View>
        )}

        {tab === 'bank' && (
          <View style={[styles.payoutNotice, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Ionicons name="information-circle-outline" size={18} color={theme.textMuted} />
            <Text style={[styles.payoutNoticeText, { color: theme.textMuted }]}>
              Account-name verification is available. External transfers depend on active Paystack payout access and provider approval. If a transfer is pending, check its status before retrying; never submit a second payout for the same payment.
            </Text>
          </View>
        )}

        {/* Sub Tabs */}
        <View style={styles.subTabContainer}>
          <View style={styles.subTabLeft}>
            <TouchableOpacity onPress={() => setSubTab('recent')}>
              <Text style={[styles.subTabText, { color: subTab === 'recent' ? theme.primary : theme.textMuted }]}>Recent</Text>
              {subTab === 'recent' && <View style={[styles.subTabIndicator, { backgroundColor: theme.primary }]} />}
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setSubTab('saved')}>
              <Text style={[styles.subTabText, { color: subTab === 'saved' ? theme.primary : theme.textMuted }]}>Saved Recipients</Text>
              {subTab === 'saved' && <View style={[styles.subTabIndicator, { backgroundColor: theme.primary }]} />}
            </TouchableOpacity>
          </View>
          <TouchableOpacity onPress={() => navigation.navigate('Beneficiaries')}>
            <Ionicons name="add-circle-outline" size={22} color={theme.primary} />
          </TouchableOpacity>
        </View>

        <Animated.View style={{ opacity: listFade }}>
          <View style={styles.listContainer}>
            {subTab === 'recent' && recentTransfers.length > 0 && recentTransfers.map(renderRecentItem)}
            {subTab === 'recent' && recentTransfers.length === 0 && (
              <Text style={{ color: theme.textMuted, textAlign: 'center', marginTop: 30 }}>No transfers yet</Text>
            )}
            {subTab === 'saved' && savedForCurrentTab.length > 0 && savedForCurrentTab.map(renderSavedItem)}
            {subTab === 'saved' && savedForCurrentTab.length === 0 && (
              <Text style={{ color: theme.textMuted, textAlign: 'center', marginTop: 30 }}>No saved recipients yet</Text>
            )}
            {subTab === 'recent' && recentTransfers.length > 0 && (
              <TouchableOpacity style={styles.viewAllBtn} onPress={() => navigation.navigate('History')}>
                <Text style={[styles.viewAllText, { color: theme.textMuted }]}>View All </Text>
                <Ionicons name="chevron-forward" size={12} color={theme.textMuted} />
              </TouchableOpacity>
            )}
          </View>
        </Animated.View>
      </ScrollView>

      {/* Select Bank Modal */}
      <Modal
        visible={bankModalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setBankModalVisible(false)}
      >
        <SafeAreaView style={[styles.modalContainer, { backgroundColor: theme.background }]}>
          <View style={[styles.modalHeader, { borderBottomColor: theme.border }]}>
            <TouchableOpacity onPress={() => setBankModalVisible(false)}>
              <Ionicons name="close" size={26} color={theme.text} />
            </TouchableOpacity>
            <Text style={[styles.modalTitle, { color: theme.text }]}>Select Bank</Text>
            <View style={{ width: 26 }} />
          </View>

          <View style={[styles.searchContainer, { backgroundColor: theme.surface }]}>
            <Ionicons name="search" size={20} color={theme.textMuted} style={styles.searchIcon} />
            <TextInput
              style={[styles.searchInput, { color: theme.text }]}
              placeholder="Search Bank"
              placeholderTextColor={theme.textMuted}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
          </View>

          <FlatList
            data={filteredBanks}
            keyExtractor={(item) => item.code}
            showsVerticalScrollIndicator={false}
            ListHeaderComponent={() => (
              <TouchableOpacity
                style={[styles.modalBankRow, { borderBottomColor: theme.surface }]}
                onPress={() => {
                  setResolvedRecipient(null);
                  setBankLookupError(null);
                  setTab('zanny');
                  setBank('ZannyPay');
                  setBankCode('');
                  setBankModalVisible(false);
                  setSearchQuery('');
                }}
              >
                <View style={[styles.modalBankIcon, { backgroundColor: theme.primary }]}>
                  <Text style={[styles.modalBankIconText, { color: '#FFFFFF' }]}>Z</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.modalBankText, { color: theme.text }]}>ZannyPay</Text>
                  <Text style={{ color: theme.textMuted, fontSize: 11, marginTop: 2 }}>Internal wallet transfer</Text>
                </View>
              </TouchableOpacity>
            )}
            renderItem={({ item }) => (
              <TouchableOpacity
                style={[styles.modalBankRow, { borderBottomColor: theme.surface }]}
                onPress={() => {
                  setResolvedRecipient(null);
                  setBankLookupError(null);
                  setBank(item.name);
                  setBankCode(item.code);
                  setBankModalVisible(false);
                  setSearchQuery('');
                }}
              >
                <View style={[styles.modalBankIcon, { backgroundColor: theme.surfaceAlt, overflow: 'hidden' }]}>
                  {item.logoUrl ? (
                    <Image source={{ uri: item.logoUrl }} style={{ width: 30, height: 30 }} resizeMode="contain" />
                  ) : (
                    <Text style={[styles.modalBankIconText, { color: theme.text }]}>{item.name.split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join('').toUpperCase()}</Text>
                  )}
                </View>
                <Text style={[styles.modalBankText, { color: theme.text }]} >{item.name}</Text>
              </TouchableOpacity>
            )}
            ListEmptyComponent={() => (
              <Text style={[styles.noBankText, { color: theme.textMuted }]}>No banks found</Text>
            )}
          />
        </SafeAreaView>
      </Modal>

      {/* Full-screen transfer review — all displayed values reflect the wallet debit contract. */}
      <Modal
        visible={showReview}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setShowReview(false)}
      >
        <SafeAreaView style={[styles.reviewContainer, { backgroundColor: theme.background }]}>
          <View style={[styles.reviewHeader, { borderBottomColor: theme.border }]}>
            <TouchableOpacity onPress={() => setShowReview(false)} style={styles.reviewBackButton} accessibilityLabel="Back to edit transfer">
              <Ionicons name="arrow-back" size={22} color={theme.text} />
            </TouchableOpacity>
            <Text style={[styles.reviewHeaderTitle, { color: theme.text }]}>Review transfer</Text>
            <View style={styles.reviewBackButton} />
          </View>
          <ScrollView contentContainerStyle={styles.reviewContent}>
            <View style={[styles.reviewStatus, { backgroundColor: theme.primary + '18' }]}>
              <Ionicons name="shield-checkmark" size={18} color={theme.primary} />
              <Text style={[styles.reviewStatusText, { color: theme.primary }]}>Recipient details verified</Text>
            </View>
            <Text style={[styles.reviewEyebrow, { color: theme.textMuted }]}>YOU ARE SENDING TO</Text>
            <View style={[styles.reviewRecipientCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <View style={[styles.reviewRecipientAvatar, { backgroundColor: theme.primary + '20' }]}>
                <Text style={[styles.reviewRecipientInitial, { color: theme.primary }]}>
                  {(resolvedRecipient?.name || 'Z').trim().charAt(0).toUpperCase()}
                </Text>
              </View>
              <View style={styles.reviewRecipientCopy}>
                <Text style={[styles.reviewRecipientName, { color: theme.text }]}>{resolvedRecipient?.name || 'Verified recipient'}</Text>
                <Text style={[styles.reviewRecipientMeta, { color: theme.textMuted }]}>
                  {tab === 'bank' ? (resolvedRecipient?.bankName || bank) : 'ZannyPay'}
                </Text>
                <Text style={[styles.reviewRecipientMeta, { color: theme.textMuted }]}>
                  {maskReceiptIdentifier(account) || account}
                </Text>
              </View>
              <Ionicons name="checkmark-circle" size={21} color={theme.primary} />
            </View>

            <Text style={[styles.reviewEyebrow, { color: theme.textMuted, marginTop: 28 }]}>PAYMENT SUMMARY</Text>
            <View style={[styles.reviewAmountCard, { backgroundColor: '#06194A' }]}>
              <Text style={styles.reviewAmountLabel}>Transfer amount</Text>
              <Text style={styles.reviewAmountValue}>{formatCurrency(Number(amount || 0))}</Text>
              <View style={styles.reviewLine} />
              <View style={styles.reviewSummaryRow}>
                <Text style={styles.reviewSummaryLabel}>Transfer fee</Text>
                <Text style={styles.reviewSummaryValue}>{formatCurrency(0)}</Text>
              </View>
              <View style={[styles.reviewSummaryRow, styles.reviewTotalRow]}>
                <Text style={styles.reviewTotalLabel}>Total debit</Text>
                <Text style={styles.reviewTotalValue}>{formatCurrency(Number(amount || 0))}</Text>
              </View>
            </View>
            <Text style={[styles.reviewFeeNote, { color: theme.textMuted }]}>
              ZannyPay currently covers the provider payout fee. Your wallet is debited by the transfer amount shown above.
            </Text>
            {note?.trim() ? (
              <View style={[styles.reviewNoteCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <Text style={[styles.reviewEyebrow, { color: theme.textMuted }]}>TRANSFER NOTE</Text>
                <Text style={[styles.reviewNoteText, { color: theme.text }]}>{note.trim()}</Text>
              </View>
            ) : null}
            <View style={styles.reviewSafety}>
              <Ionicons name="lock-closed-outline" size={16} color={theme.primary} />
              <Text style={[styles.reviewSafetyText, { color: theme.textMuted }]}>
                Check the recipient and amount carefully. You will authorise this transfer with your secure transaction PIN.
              </Text>
            </View>
          </ScrollView>
          <View style={[styles.reviewFooter, { backgroundColor: theme.background, borderTopColor: theme.border }]}>
            <GradientButton
              title="Continue to secure PIN"
              onPress={() => { setShowReview(false); setShowPinModal(true); }}
              style={{ marginTop: 0 }}
            />
            <TouchableOpacity onPress={() => setShowReview(false)} style={styles.reviewEditButton}>
              <Text style={[styles.reviewEditText, { color: theme.textMuted }]}>Edit transfer details</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </Modal>

      {/* PIN Confirmation Modal */}
      <Modal visible={showPinModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={[styles.pinModalCard, { backgroundColor: theme.surfaceAlt }]}>
            <Text style={[styles.pinModalTitle, { color: theme.text }]}>Confirm Transfer</Text>
            <Text style={[styles.pinModalSubtitle, { color: theme.textMuted }]}>
              You are sending <Text style={{ fontWeight: '800', color: theme.primary }}>{formatCurrency(amount)}</Text> to {account}
            </Text>

            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: theme.surface,
                  borderColor: theme.primary,
                  color: theme.text,
                  textAlign: 'center',
                  fontSize: 24,
                  letterSpacing: 12,
                  marginTop: 10,
                },
              ]}
              placeholder="••••"
              placeholderTextColor={theme.border}
              keyboardType="number-pad"
              secureTextEntry
              maxLength={4}
              value={pin}
              onChangeText={setPin}
              autoFocus
            />

            <GradientButton title="Confirm & Send" onPress={handleConfirmTransfer} loading={loading} style={{ marginTop: 25 }} />

            <TouchableOpacity style={styles.cancelBtn} disabled={loading} onPress={() => { setShowPinModal(false); setPin(''); }}>
              <Text style={[styles.cancelBtnText, { color: theme.textMuted }]}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={loading} animationType="fade" presentationStyle="fullScreen" onRequestClose={() => {}}>
        <SafeAreaView style={styles.pulseScreen}>
          <View style={styles.pulseBrand}>
            <View style={styles.pulseLogo}><Text style={styles.pulseLogoText}>Z</Text></View>
            <Text style={styles.pulseBrandName}>ZannyPay</Text>
            <Text style={styles.pulseBrandTag}>SIGNATURE TRANSFER</Text>
          </View>
          <View style={styles.pulseCenter}>
            <Animated.View style={[styles.pulseHalo, { transform: [{ scale: pulseAnim }] }]}>
              <View style={styles.pulseCore}>
                <Ionicons name="flash" size={30} color="#FFFFFF" />
              </View>
            </Animated.View>
            <Text style={styles.pulseHeadline} accessibilityLiveRegion="polite">
              {transferStage === 'sending'
                ? 'Sending securely'
                : transferStage === 'checking'
                  ? 'Confirming your transfer'
                  : transferStage === 'refreshing'
                    ? 'Finalising your wallet'
                    : 'Securing your transfer'}
            </Text>
            <Text style={styles.pulseDescription}>
              {transferStage === 'sending'
                ? 'Your payment instruction is being submitted securely.'
                : transferStage === 'checking'
                  ? 'We are waiting for the provider to confirm the transfer.'
                  : transferStage === 'refreshing'
                    ? 'The confirmed transaction and available balance are being refreshed.'
                    : 'Your request is protected against duplicate payments.'}
            </Text>
            <View style={styles.pulseSteps}>
              {(tab === 'bank'
                ? [
                    { key: 'sending', label: 'Submitting transfer', rank: 1 },
                    { key: 'checking', label: 'Provider confirmation', rank: 2 },
                    { key: 'refreshing', label: 'Wallet finalisation', rank: 3 },
                  ]
                : [
                    { key: 'sending', label: 'Submitting secure transfer', rank: 1 },
                    { key: 'refreshing', label: 'Wallet finalisation', rank: 2 },
                  ]
              ).map((step) => {
                const currentRank = tab === 'bank'
                  ? (transferStage === 'sending' ? 1 : transferStage === 'checking' ? 2 : transferStage === 'refreshing' ? 3 : 0)
                  : (transferStage === 'sending' ? 1 : transferStage === 'refreshing' ? 2 : 0);
                const complete = currentRank > step.rank;
                const active = currentRank === step.rank;
                return (
                  <View key={step.key} style={styles.pulseStep}>
                    <View style={[styles.pulseStepIcon, complete && styles.pulseStepComplete, active && styles.pulseStepActive]}>
                      {complete
                        ? <Ionicons name="checkmark" size={14} color="#06194A" />
                        : active
                          ? <ActivityIndicator size="small" color="#06194A" />
                          : <View style={styles.pulseStepDot} />}
                    </View>
                    <Text style={[styles.pulseStepLabel, (complete || active) && styles.pulseStepLabelActive]}>{step.label}</Text>
                  </View>
                );
              })}
            </View>
          </View>
          <View style={styles.pulseFooter}>
            <Ionicons name="shield-checkmark-outline" size={17} color="#22B8E6" />
            <Text style={styles.pulseFooterText}>Please keep this screen open. Do not submit this transfer again.</Text>
          </View>
        </SafeAreaView>
      </Modal>

      <SuccessModal
        visible={!!successInfo}
        title="Transfer Successful"
        message={successInfo?.message}
        buttonLabel="Done"
        onClose={() => { setSuccessInfo(null); navigation.navigate('Main'); }}
        secondaryLabel="View Receipt"
        onSecondary={() => { const txn = successInfo?.txn; setSuccessInfo(null); navigation.navigate('TransactionDetail', { txn }); }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingTop: 10 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingBottom: 10 },
  backBtn: { width: 40, height: 40, justifyContent: 'center' },
  headerTitle: { fontSize: 18, fontWeight: '700' },

  tabContainer: { flexDirection: 'row', marginHorizontal: 20, borderBottomWidth: 1, position: 'relative' },
  tabBtn: { flex: 1, paddingVertical: 14, alignItems: 'center' },
  tabText: { fontSize: 15, fontWeight: '600' },
  tabIndicator: { position: 'absolute', bottom: 0, width: '40%', height: 2, borderRadius: 1 },

  scroll: { padding: 24 },
  pendingTransferCard: { borderWidth: 1, borderRadius: 16, padding: 16, marginBottom: 18 },
  pendingTransferHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pendingTransferTitle: { fontSize: 14, fontWeight: '800', flex: 1 },
  pendingTransferMessage: { fontSize: 12, lineHeight: 18, marginTop: 8 },
  pendingTransferReference: { fontSize: 11, marginTop: 6 },
  pendingTransferButton: { minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginTop: 12, paddingHorizontal: 14 },
  pendingTransferButtonText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  balanceText: { textAlign: 'center', fontSize: 14, marginBottom: 20, fontWeight: '600' },
  balanceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 },
  balanceValueRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  transferSteps: { flexDirection: 'row', alignItems: 'center', marginBottom: 20, paddingHorizontal: 4 },
  transferStep: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  transferStepCircle: { width: 25, height: 25, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  transferStepNumber: { color: '#06194A', fontSize: 11, fontWeight: '900' },
  transferStepLabel: { fontSize: 11, fontWeight: '800' },
  transferStepLine: { flex: 1, height: 2, marginHorizontal: 12, borderRadius: 2 },
  nextStepCard: { borderWidth: 1, borderRadius: 16, padding: 15, flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8 },
  nextStepCopy: { flex: 1 },
  nextStepTitle: { fontSize: 13, fontWeight: '800' },
  nextStepText: { fontSize: 11, lineHeight: 16, marginTop: 4 },

  label: { fontSize: 13, fontWeight: '700', marginBottom: 10, marginTop: 20 },
  quickAmountRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  quickAmountChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, borderWidth: 1 },
  quickAmountText: { fontSize: 13, fontWeight: '600' },
  input: { borderRadius: 16, paddingHorizontal: 20, paddingVertical: 16, fontSize: 16, borderWidth: 1, fontWeight: '600' },
  resolveBanner: { flexDirection: 'row', alignItems: 'center', marginTop: 10, paddingVertical: 8, paddingHorizontal: 4 },
  resolveText: { fontSize: 13, marginLeft: 8 },
  verifiedRecipientCard: { borderWidth: 1, borderRadius: 16, padding: 16, marginTop: 14 },
  verifiedRecipientHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  verifiedRecipientEyebrow: { fontSize: 11, fontWeight: '800', letterSpacing: 0.8 },
  verifiedRecipientName: { fontSize: 18, fontWeight: '800', marginTop: 10 },
  verifiedRecipientMeta: { fontSize: 13, fontWeight: '600', marginTop: 5 },
  verifiedRecipientFootnote: { fontSize: 11, marginTop: 8, lineHeight: 16 },
  payoutNotice: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, borderWidth: 1, borderRadius: 12, padding: 12, marginTop: 18 },
  payoutNoticeText: { flex: 1, fontSize: 12, lineHeight: 18 },
  dropdownTrigger: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderRadius: 16, paddingHorizontal: 20, paddingVertical: 16, borderWidth: 1 },

  zannyStaticSelect: { flexDirection: 'row', alignItems: 'center', borderRadius: 16, paddingHorizontal: 20, paddingVertical: 16, borderWidth: 1 },
  zannyStaticIcon: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginRight: 10 },
  zannyStaticIconText: { color: '#fff', fontSize: 12, fontWeight: '900' },
  zannyStaticText: { fontSize: 16, fontWeight: '500' },

  promoBanner: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 20, marginBottom: 15 },
  promoText: { fontSize: 12, marginRight: 5 },
  promoHighlight: { fontWeight: 'bold' },

  monitorBanner: { flexDirection: 'row', alignItems: 'center', padding: 15, borderRadius: 12, marginBottom: 25 },
  monitorText: { flex: 1, fontSize: 13, marginLeft: 10, fontWeight: '500' },

  subTabContainer: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  subTabLeft: { flexDirection: 'row', gap: 20 },
  subTabText: { fontSize: 14, fontWeight: '600', marginBottom: 6 },
  subTabIndicator: { height: 2, width: 20, borderRadius: 1 },

  listContainer: { paddingBottom: 20 },
  contactItem: { flexDirection: 'row', alignItems: 'center', marginBottom: 22 },
  contactAvatar: { width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center', marginRight: 15 },
  contactAvatarText: { fontSize: 18, fontWeight: 'bold' },
  contactInfo: { flex: 1, justifyContent: 'center' },
  contactName: { fontSize: 14, fontWeight: '600', marginBottom: 4 },
  contactDetails: { fontSize: 12, marginBottom: 2 },
  contactDate: { fontSize: 11 },

  viewAllBtn: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 10 },
  viewAllText: { fontSize: 12 },

  modalContainer: { flex: 1 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, borderBottomWidth: 1 },
  modalTitle: { fontSize: 16, fontWeight: '700' },
  searchContainer: { flexDirection: 'row', alignItems: 'center', margin: 20, borderRadius: 10, paddingHorizontal: 12 },
  searchIcon: { marginRight: 8 },
  searchInput: { flex: 1, height: 45, fontSize: 15 },
  modalBankRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 16, paddingHorizontal: 20, borderBottomWidth: 1 },
  modalBankIcon: { width: 32, height: 32, borderRadius: 16, justifyContent: 'center', alignItems: 'center', marginRight: 15 },
  modalBankIconText: { fontSize: 14, fontWeight: 'bold' },
  modalBankText: { fontSize: 15, fontWeight: '500' },
  noBankText: { textAlign: 'center', marginTop: 40, fontSize: 15 },

  reviewContainer: { flex: 1 },
  reviewHeader: { minHeight: 58, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1 },
  reviewBackButton: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  reviewHeaderTitle: { fontSize: 17, fontWeight: '800' },
  reviewContent: { paddingHorizontal: 22, paddingTop: 22, paddingBottom: 28 },
  reviewStatus: { minHeight: 38, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: 25 },
  reviewStatusText: { fontSize: 12, fontWeight: '800' },
  reviewEyebrow: { fontSize: 10, fontWeight: '800', letterSpacing: 1, marginBottom: 10 },
  reviewRecipientCard: { borderWidth: 1, borderRadius: 17, padding: 15, flexDirection: 'row', alignItems: 'center' },
  reviewRecipientAvatar: { width: 46, height: 46, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  reviewRecipientInitial: { fontSize: 17, fontWeight: '900' },
  reviewRecipientCopy: { flex: 1, marginHorizontal: 12 },
  reviewRecipientName: { fontSize: 15, fontWeight: '800', marginBottom: 4 },
  reviewRecipientMeta: { fontSize: 11, marginTop: 3 },
  reviewAmountCard: { borderRadius: 20, padding: 20 },
  reviewAmountLabel: { color: '#B8D9F5', fontSize: 11, fontWeight: '700' },
  reviewAmountValue: { color: '#FFFFFF', fontSize: 29, fontWeight: '900', marginTop: 8 },
  reviewLine: { height: 1, backgroundColor: '#FFFFFF25', marginVertical: 18 },
  reviewSummaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 },
  reviewSummaryLabel: { color: '#B8D9F5', fontSize: 12 },
  reviewSummaryValue: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  reviewTotalRow: { borderTopWidth: 1, borderTopColor: '#FFFFFF25', paddingTop: 15, marginTop: 17 },
  reviewTotalLabel: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  reviewTotalValue: { color: '#FFFFFF', fontSize: 18, fontWeight: '900' },
  reviewFeeNote: { fontSize: 11, lineHeight: 17, marginTop: 10 },
  reviewNoteCard: { borderWidth: 1, borderRadius: 15, padding: 15, marginTop: 22 },
  reviewNoteText: { fontSize: 13, lineHeight: 19, fontWeight: '600' },
  reviewSafety: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, marginTop: 24 },
  reviewSafetyText: { flex: 1, fontSize: 11, lineHeight: 17 },
  reviewFooter: { paddingHorizontal: 22, paddingTop: 15, paddingBottom: 22, borderTopWidth: 1 },
  reviewEditButton: { alignItems: 'center', paddingVertical: 14 },
  reviewEditText: { fontSize: 12, fontWeight: '800' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
  pinModalCard: { borderTopLeftRadius: 30, borderTopRightRadius: 30, padding: 30, paddingBottom: 50 },
  pinModalTitle: { fontSize: 22, fontWeight: '800', textAlign: 'center' },
  pinModalSubtitle: { fontSize: 15, textAlign: 'center', marginTop: 10, marginBottom: 25 },
  pulseScreen: { flex: 1, backgroundColor: '#06194A', paddingHorizontal: 28, paddingTop: 30, paddingBottom: 28, justifyContent: 'space-between' },
  pulseBrand: { alignItems: 'center' },
  pulseLogo: { width: 42, height: 42, borderRadius: 14, backgroundColor: '#22B8E6', alignItems: 'center', justifyContent: 'center' },
  pulseLogoText: { color: '#06194A', fontSize: 23, fontWeight: '900' },
  pulseBrandName: { color: '#FFFFFF', fontSize: 17, fontWeight: '900', marginTop: 10, letterSpacing: 0.3 },
  pulseBrandTag: { color: '#8FB8D8', fontSize: 9, fontWeight: '800', letterSpacing: 2, marginTop: 4 },
  pulseCenter: { alignItems: 'center', justifyContent: 'center', flex: 1 },
  pulseHalo: { width: 116, height: 116, borderRadius: 58, borderWidth: 2, borderColor: '#22B8E680', alignItems: 'center', justifyContent: 'center', marginBottom: 34 },
  pulseCore: { width: 76, height: 76, borderRadius: 38, backgroundColor: '#22B8E6', alignItems: 'center', justifyContent: 'center' },
  pulseHeadline: { color: '#FFFFFF', fontSize: 23, fontWeight: '900', textAlign: 'center' },
  pulseDescription: { color: '#B8D9F5', fontSize: 13, lineHeight: 20, textAlign: 'center', marginTop: 10, maxWidth: 300 },
  pulseSteps: { width: '100%', maxWidth: 320, marginTop: 34, gap: 14 },
  pulseStep: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pulseStepIcon: { width: 25, height: 25, borderRadius: 13, borderWidth: 1, borderColor: '#55728F', alignItems: 'center', justifyContent: 'center' },
  pulseStepComplete: { backgroundColor: '#22B8E6', borderColor: '#22B8E6' },
  pulseStepActive: { backgroundColor: '#22B8E6', borderColor: '#22B8E6' },
  pulseStepDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#8FB8D8' },
  pulseStepLabel: { color: '#8FB8D8', fontSize: 12, fontWeight: '600' },
  pulseStepLabelActive: { color: '#FFFFFF', fontWeight: '800' },
  pulseFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 },
  pulseFooterText: { color: '#B8D9F5', fontSize: 11, lineHeight: 17, flex: 1, textAlign: 'center' },
  zannyPulseCard: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 18, padding: 14, marginTop: 18, gap: 12 },
  zannyPulseOrb: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#06194A', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#22B8E6' },
  zannyPulseCopy: { flex: 1 },
  zannyPulseTitle: { fontSize: 13, fontWeight: '800' },
  zannyPulseSubtitle: { fontSize: 11, lineHeight: 16, marginTop: 3 },
  cancelBtn: { marginTop: 20, padding: 15, alignItems: 'center' },
  cancelBtnText: { fontWeight: '700', fontSize: 16 },
});
