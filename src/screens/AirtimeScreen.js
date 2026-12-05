import React, { useEffect, useMemo, useState } from 'react';
import * as Contacts from 'expo-contacts';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, ScrollView, ActivityIndicator, Modal, Share } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useWallet } from '../context/WalletContext';
import { useAlert } from '../context/AlertContext';
import { buildVtpassTransactionSnapshot } from '../utils/vtpassTransactionSnapshot';

const PROVIDERS = [
  { label: 'MTN', airtime: 'mtn', data: 'mtn-data' },
  { label: 'Airtel', airtime: 'airtel', data: 'airtel-data' },
  { label: 'Glo', airtime: 'glo', data: 'glo-data' },
  { label: '9mobile', airtime: 'etisalat', data: 'etisalat-data' },
];

const unwrap = (value) => value?.content?.content ?? value?.content ?? value?.data?.content ?? value?.data ?? value;
const asArray = (value) => Array.isArray(value) ? value : [];

export default function AirtimeScreen({ navigation, route }) {
  const { alert } = useAlert();
  const { theme } = useTheme();
  const { balance, fetchVtpassBillStatus, fetchVtpassServices, fetchVtpassVariations, purchaseVtpassBill, fetchVtpassBillTransaction } = useWallet();
  const [activeTab, setActiveTab] = useState(route?.params?.initialTab === 'Data Bundle' ? 'Data Bundle' : 'Airtime');
  const [provider, setProvider] = useState(PROVIDERS[0].label);
  const [phone, setPhone] = useState('');
  const [amount, setAmount] = useState('');
  const [services, setServices] = useState([]);
  const [variations, setVariations] = useState([]);
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [catalogueLoading, setCatalogueLoading] = useState(false);
  const [catalogueError, setCatalogueError] = useState('');
  const [contacts, setContacts] = useState([]);
  const [contactsLoading, setContactsLoading] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [pin, setPin] = useState('');
  const [showPinModal, setShowPinModal] = useState(false);
  const [purchaseLoading, setPurchaseLoading] = useState(false);
  const [statusLoading, setStatusLoading] = useState(false);
  const [purchaseResult, setPurchaseResult] = useState(null);
  const [purchaseEnabled, setPurchaseEnabled] = useState(false);
  const [purchaseGateLoading, setPurchaseGateLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    fetchVtpassBillStatus()
      .then((result) => {
        if (!alive) return;
        setPurchaseEnabled(result.ok && result.enabled === true);
      })
      .catch(() => {
        if (alive) setPurchaseEnabled(false);
      })
      .finally(() => {
        if (alive) setPurchaseGateLoading(false);
      });
    return () => { alive = false; };
  }, [fetchVtpassBillStatus]);

  const providerConfig = PROVIDERS.find((item) => item.label === provider) || PROVIDERS[0];
  const identifier = activeTab === 'Airtime' ? 'airtime' : 'data';
  const serviceId = providerConfig[identifier];
  const selectedService = services.find((item) => item.serviceID === serviceId);

  useEffect(() => {
    let alive = true;
    setCatalogueLoading(true);
    setCatalogueError('');
    setServices([]);
    setVariations([]);
    setSelectedPlan(null);
    setAmount('');
    (async () => {
      let result;
      try {
        result = await fetchVtpassServices(identifier);
      } catch (error) {
        if (alive) {
          setCatalogueError(error?.message || 'VTpass catalogue is unavailable. Check the backend provider configuration.');
          setCatalogueLoading(false);
        }
        return;
      }
      if (!alive) return;
      if (!result?.ok) {
        setCatalogueError(result?.error || 'Unable to load the provider catalogue.');
        setCatalogueLoading(false);
        return;
      }
      const list = asArray(unwrap(result.data));
      setServices(list.filter((item) => item && item.serviceID));
      setCatalogueLoading(false);
    })();
    return () => { alive = false; };
  }, [identifier, fetchVtpassServices, reloadKey]);

  useEffect(() => {
    let alive = true;
    setVariations([]);
    setSelectedPlan(null);
    setAmount('');
    if (activeTab !== 'Data Bundle' || !selectedService?.serviceID) return () => { alive = false; };
    setCatalogueLoading(true);
    setCatalogueError('');
    (async () => {
      let result;
      try {
        result = await fetchVtpassVariations(selectedService.serviceID);
      } catch (error) {
        if (alive) {
          setCatalogueError(error?.message || 'VTpass data plans are unavailable. Check the backend provider configuration.');
          setCatalogueLoading(false);
        }
        return;
      }
      if (!alive) return;
      if (!result?.ok) {
        setCatalogueError(result?.error || 'Unable to load data plans.');
        setCatalogueLoading(false);
        return;
      }
      const raw = unwrap(result.data);
      const plans = asArray(raw?.variations ?? raw?.content?.variations ?? raw);
      const counts = plans.reduce((map, plan) => {
        const code = String(plan?.variation_code || '');
        if (code) map[code] = (map[code] || 0) + 1;
        return map;
      }, {});
      setVariations(plans.filter((plan) =>
        plan?.variation_code &&
        counts[String(plan.variation_code)] === 1 &&
        Number.isFinite(Number(plan.variation_amount)) &&
        Number(plan.variation_amount) > 0
      ));
      setCatalogueLoading(false);
    })();
    return () => { alive = false; };
  }, [activeTab, selectedService?.serviceID, fetchVtpassVariations]);

  const airtimeBounds = useMemo(() => ({
    min: Number(selectedService?.minimum ?? selectedService?.minimium_amount ?? selectedService?.minimum_amount),
    max: Number(selectedService?.maximum ?? selectedService?.maximum_amount),
  }), [selectedService]);

  const normalizedPhone = phone.replace(/[^0-9]/g, '');
  const validPhone = normalizedPhone.length >= 10 && normalizedPhone.length <= 15;
  const validAirtimeAmount = Number(amount) >= airtimeBounds.min &&
    Number(amount) <= airtimeBounds.max && Number(amount) > 0;
  const selectedAmount = Number(amount);
  const validAmount = Number.isFinite(selectedAmount) && selectedAmount >= 1 &&
    (activeTab === 'Airtime' ? validAirtimeAmount : Boolean(selectedPlan));

  const openPurchaseConfirmation = () => {
    if (!serviceAvailable) {
      alert('Service unavailable', 'This provider is not currently available in the VTpass catalogue.', null, { type: 'warning' });
      return;
    }
    if (!validPhone) {
      alert('Check recipient number', 'Enter a valid mobile number before continuing.', null, { type: 'warning' });
      return;
    }
    if (!validAmount) {
      alert('Check amount or plan', activeTab === 'Airtime'
        ? 'Enter an airtime amount within the provider range.'
        : 'Select an available data plan.', null, { type: 'warning' });
      return;
    }
    if (selectedAmount > Number(balance || 0)) {
      alert('Insufficient wallet balance', 'Your available wallet balance is not enough for this purchase.', null, { type: 'warning' });
      return;
    }
    setPin('');
    setShowPinModal(true);
  };

  const confirmPurchase = async () => {
    if (!/^[0-9]{4,6}$/.test(pin)) {
      alert('Invalid PIN', 'Enter your 4–6 digit transaction PIN.', null, { type: 'warning' });
      return;
    }
    setPurchaseLoading(true);
    const result = await purchaseVtpassBill({
      identifier,
      serviceID: serviceId,
      ...(activeTab === 'Data Bundle' ? { variation_code: selectedPlan?.variation_code } : {}),
      billersCode: normalizedPhone,
      phone: normalizedPhone,
      amount: selectedAmount,
      pin,
    });
    setPurchaseLoading(false);
    setShowPinModal(false);
    setPin('');
    if (result?.ok && result.data) {
      setPurchaseResult(result.data);
      const receiptTxn = buildVtpassTransactionSnapshot(result.data, {
        category: activeTab === 'Airtime' ? 'airtime' : 'data',
        title: `${provider} ${activeTab}`,
        amount: selectedAmount,
      });
      if (receiptTxn) {
        navigation.navigate('TransactionDetail', { txn: receiptTxn });
        return;
      }
      if (result.data.status === 'completed') {
        alert('Purchase successful', result.data.message || 'Your purchase has been completed.', null, { type: 'success' });
      } else if (result.data.status === 'failed') {
        alert('Purchase failed', result.data.message || 'The provider confirmed the purchase failed. Your wallet has been refunded.', null, { type: 'error' });
      } else {
        alert('Purchase processing', 'Your wallet payment is being checked with the provider. Do not submit this purchase again.', null, { type: 'info' });
      }
    } else {
      setPurchaseResult(result?.pending ? {
        status: 'pending',
        transactionId: result.transactionId || null,
        message: result.error,
      } : null);
      alert(result?.pending ? 'Previous purchase still pending' : 'Purchase not completed',
        result?.error || 'We could not confirm the purchase. Check your transaction history before trying again.',
        null, { type: result?.pending ? 'info' : 'error' });
    }
  };

  const checkPurchaseStatus = async () => {
    setStatusLoading(true);
    const result = await fetchVtpassBillTransaction(purchaseResult?.transactionId || null);
    setStatusLoading(false);
    if (!result?.ok) {
      alert('Unable to check status', result?.error || 'Please try again shortly.', null, { type: 'error' });
      return;
    }
    setPurchaseResult(result.data);
    const receiptTxn = buildVtpassTransactionSnapshot(result.data, {
      category: activeTab === 'Airtime' ? 'airtime' : 'data',
      title: `${provider} ${activeTab}`,
      amount: selectedAmount,
    });
    if (receiptTxn) {
      navigation.navigate('TransactionDetail', { txn: receiptTxn });
      return;
    }
    if (result.data?.status === 'completed') {
      alert('Purchase successful', result.data.message || 'The provider confirmed your purchase.', null, { type: 'success' });
    } else if (result.data?.status === 'failed') {
      alert('Purchase failed', result.data.message || 'The provider confirmed failure and the wallet was refunded.', null, { type: 'error' });
    } else {
      alert('Still processing', 'The provider has not confirmed a final result yet. Do not submit another purchase.', null, { type: 'info' });
    }
  };

  const openContactPicker = async () => {
    try {
      setContactsLoading(true);
      const permission = await Contacts.requestPermissionsAsync();
      if (!permission.granted) {
        alert('Contacts permission needed', 'Allow contacts access to choose a phone number, or enter it manually.', null, { type: 'info' });
        return;
      }
      const result = await Contacts.getContactsAsync({
        fields: [Contacts.Fields.PhoneNumbers],
        sort: Contacts.SortTypes.FirstName,
        pageSize: 250,
      });
      setContacts((result.data || [])
        .filter((contact) => contact.phoneNumbers?.some((item) => item.number))
        .map((contact) => ({
          id: contact.id,
          name: contact.name || 'Unnamed contact',
          number: contact.phoneNumbers.find((item) => item.number)?.number,
        })));
      alert('Contacts loaded', 'Select a contact in your phone contacts or enter the recipient number manually. Wallet purchases remain disabled.', null, { type: 'info' });
    } catch (error) {
      alert('Unable to open contacts', 'You can still enter the recipient phone number manually.', null, { type: 'error' });
    } finally {
      setContactsLoading(false);
    }
  };

  const chooseContact = (contact) => setPhone(String(contact.number || '').replace(/[()\\s-]/g, ''));

  const formatNaira = (value) => {
    const number = Number(value);
    return Number.isFinite(number) ? '₦' + number.toLocaleString('en-NG', { maximumFractionDigits: 2 }) : '—';
  };

  const shareReceipt = async () => {
    if (!purchaseResult) return;
    const statusLabel = purchaseResult.status === 'completed' ? 'Completed' : purchaseResult.status === 'failed' ? 'Failed' : 'Pending';
    const receiptText = [
      'ZannyPay · Transaction receipt',
      `Status: ${statusLabel}`,
      `Service: ${purchaseResult.product || `${provider} ${activeTab}`}`,
      `Amount: ${formatNaira(purchaseResult.amount ?? selectedAmount)}`,
      `Recipient: ${purchaseResult.customer || `••••${normalizedPhone.slice(-4)}`}`,
      purchaseResult.reference ? `Reference: ${purchaseResult.reference}` : null,
      purchaseResult.providerRequestId ? `Provider request: ${purchaseResult.providerRequestId}` : null,
      purchaseResult.providerTransactionId ? `Provider transaction: ${purchaseResult.providerTransactionId}` : null,
      purchaseResult.providerStatus ? `Provider status: ${purchaseResult.providerStatus}` : null,
      purchaseResult.providerLastCheckedAt ? `Last provider check: ${new Date(purchaseResult.providerLastCheckedAt).toLocaleString('en-NG')}` : null,
      purchaseResult.createdAt ? `Date: ${new Date(purchaseResult.createdAt).toLocaleString('en-NG')}` : null,
      purchaseResult.message || null,
      'This receipt reflects the latest status confirmed by ZannyPay.'
    ].filter(Boolean).join('\\n');
    try {
      await Share.share({ message: receiptText, title: 'ZannyPay transaction receipt' });
    } catch {
      alert('Unable to share receipt', 'Please try again or copy the transaction reference.', null, { type: 'error' });
    }
  };

  const copyPurchasedCode = async () => {
    if (!purchaseResult?.purchasedCode) return;
    try {
      await Clipboard.setStringAsync(String(purchaseResult.purchasedCode));
      alert('Code copied', 'Your provider code has been copied to the clipboard.', null, { type: 'success' });
    } catch {
      alert('Unable to copy code', 'Please select and copy the code manually.', null, { type: 'error' });
    }
  };

  const serviceAvailable = Boolean(selectedService);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>Mobile Top-up</Text>
        <View style={styles.backBtn} />
      </View>

      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={[styles.notice, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Ionicons name="shield-checkmark-outline" size={21} color={theme.primary} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.noticeTitle, { color: theme.text }]}>VTpass catalogue · purchases protected</Text>
            <Text style={[styles.noticeText, { color: theme.textMuted }]}>
              Plans and airtime limits are loaded from the authenticated backend. Wallet purchases stay disabled until the provider environment, fulfilment and reconciliation checks are verified.
            </Text>
          </View>
        </View>

        <View style={[styles.tabContainer, { backgroundColor: theme.surface }]}>
          {['Airtime', 'Data Bundle'].map((tab) => (
            <TouchableOpacity key={tab} style={[styles.tab, activeTab === tab && { backgroundColor: theme.surfaceAlt }]} onPress={() => setActiveTab(tab)}>
              <Text style={[styles.tabText, { color: activeTab === tab ? theme.primary : theme.textMuted }]}>{tab}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={[styles.label, { color: theme.textMuted }]}>Network Provider</Text>
        <View style={styles.providerRow}>
          {PROVIDERS.map((item) => (
            <TouchableOpacity key={item.label}
              style={[styles.providerChip, { borderColor: theme.border, backgroundColor: theme.surface }, provider === item.label && { backgroundColor: theme.primary, borderColor: theme.primary }]}
              onPress={() => setProvider(item.label)}>
              <Text style={{ color: provider === item.label ? '#fff' : theme.text, fontWeight: '700' }}>{item.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={[styles.inputCard, { backgroundColor: theme.surface }]}>
          <Text style={[styles.label, { color: theme.textMuted, marginTop: 0 }]}>Recipient Mobile Number</Text>
          <View style={styles.inputRow}>
            <TextInput style={[styles.input, { color: theme.text }]} placeholder="0800 000 0000"
              placeholderTextColor={theme.textMuted} keyboardType="phone-pad" value={phone} onChangeText={setPhone} />
            <TouchableOpacity onPress={openContactPicker} disabled={contactsLoading} style={styles.contactButton}
              accessibilityRole="button" accessibilityLabel="Load contacts">
              <Ionicons name={contactsLoading ? 'hourglass-outline' : 'person-circle-outline'} size={28} color={theme.primary} />
            </TouchableOpacity>
          </View>
          {contacts.length > 0 && (
            <View style={styles.contactList}>
              {contacts.slice(0, 8).map((contact) => (
                <TouchableOpacity key={contact.id} onPress={() => chooseContact(contact)} style={[styles.contactChoice, { borderColor: theme.border }]}>
                  <Text style={{ color: theme.text, fontWeight: '600' }}>{contact.name}</Text>
                  <Text style={{ color: theme.textMuted }}>{contact.number}</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>

        {catalogueLoading ? (
          <View style={styles.stateRow}><ActivityIndicator color={theme.primary} /><Text style={[styles.stateText, { color: theme.textMuted }]}>Loading VTpass catalogue…</Text></View>
        ) : catalogueError ? (
          <View style={[styles.stateCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Text style={[styles.stateText, { color: theme.text }]}>{catalogueError}</Text>
            <TouchableOpacity onPress={() => setReloadKey((value) => value + 1)}><Text style={{ color: theme.primary, fontWeight: '700', marginTop: 10 }}>Retry by switching tab and back</Text></TouchableOpacity>
          </View>
        ) : !serviceAvailable ? (
          <View style={[styles.stateCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Text style={[styles.stateTitle, { color: theme.text }]}>{provider} {activeTab} is not listed</Text>
            <Text style={[styles.stateText, { color: theme.textMuted }]}>VTpass has not returned this service in the current catalogue. No estimated plans or prices are shown.</Text>
          </View>
        ) : activeTab === 'Airtime' ? (
          <View>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>Airtime Amount</Text>
            <Text style={[styles.boundsText, { color: theme.textMuted }]}>
              Provider range: {formatNaira(airtimeBounds.min)} – {formatNaira(airtimeBounds.max)}
            </Text>
            <TextInput style={[styles.amountInput, { color: theme.text, backgroundColor: theme.surface, borderColor: theme.border }]}
              placeholder="Enter amount in naira" placeholderTextColor={theme.textMuted}
              keyboardType="decimal-pad" value={amount} onChangeText={setAmount} />
            {!!amount && !validAirtimeAmount && (
              <Text style={styles.validationText}>Enter an amount within the provider's published range.</Text>
            )}
          </View>
        ) : (
          <View>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>Available Data Plans</Text>
            {variations.length === 0 ? (
              <Text style={[styles.stateText, { color: theme.textMuted }]}>No uniquely selectable plans were returned for this network.</Text>
            ) : (
              <View style={styles.planGrid}>
                {variations.map((plan) => {
                  const selected = selectedPlan?.variation_code === plan.variation_code;
                  return (
                    <TouchableOpacity key={plan.variation_code}
                      style={[styles.planCard, { backgroundColor: theme.surface, borderColor: selected ? theme.primary : theme.border }]}
                      onPress={() => { setSelectedPlan(plan); setAmount(String(plan.variation_amount)); }}>
                      <Text style={[styles.planName, { color: selected ? theme.primary : theme.text }]}>{plan.name || 'Data bundle'}</Text>
                      <Text style={[styles.planPrice, { color: theme.text }]}>{formatNaira(plan.variation_amount)}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </View>
        )}

        <View style={[styles.balanceCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Text style={[styles.balanceLabel, { color: theme.textMuted }]}>Available wallet balance</Text>
          <Text style={[styles.balanceValue, { color: theme.text }]}>{formatNaira(balance)}</Text>
        </View>

        {purchaseResult && (
          <View style={[styles.resultCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={styles.resultHeader}>
              <Ionicons
                name={purchaseResult.status === 'completed' ? 'checkmark-circle' : purchaseResult.status === 'failed' ? 'close-circle' : 'time-outline'}
                size={20}
                color={purchaseResult.status === 'completed' ? theme.success : purchaseResult.status === 'failed' ? '#DC2626' : theme.primary}
              />
              <Text style={[styles.resultTitle, { color: theme.text }]}>
                {purchaseResult.status === 'completed' ? 'Purchase completed' : purchaseResult.status === 'failed' ? 'Purchase failed' : 'Purchase pending'}
              </Text>
            </View>
            <Text style={[styles.stateText, { color: theme.textMuted }]}>{purchaseResult.message || 'Transaction status is being confirmed.'}</Text>
            <View style={[styles.receiptDetails, { borderTopColor: theme.border }]}>
              <View style={styles.receiptRow}>
                <Text style={[styles.receiptLabel, { color: theme.textMuted }]}>Service</Text>
                <Text style={[styles.receiptValue, { color: theme.text }]}>{purchaseResult.product || `${provider} ${activeTab}`}</Text>
              </View>
              <View style={styles.receiptRow}>
                <Text style={[styles.receiptLabel, { color: theme.textMuted }]}>Amount</Text>
                <Text style={[styles.receiptValue, { color: theme.text }]}>{formatNaira(purchaseResult.amount ?? selectedAmount)}</Text>
              </View>
              <View style={styles.receiptRow}>
                <Text style={[styles.receiptLabel, { color: theme.textMuted }]}>Recipient</Text>
                <Text style={[styles.receiptValue, { color: theme.text }]}>{purchaseResult.customer || `••••${normalizedPhone.slice(-4)}`}</Text>
              </View>
              {!!purchaseResult.reference && (
                <View style={styles.receiptRow}>
                  <Text style={[styles.receiptLabel, { color: theme.textMuted }]}>Reference</Text>
                  <Text selectable style={[styles.receiptValue, { color: theme.text }]}>{purchaseResult.reference}</Text>
                </View>
              )}
              {!!purchaseResult.providerRequestId && (
                <View style={styles.receiptRow}>
                  <Text style={[styles.receiptLabel, { color: theme.textMuted }]}>Provider request</Text>
                  <Text selectable style={[styles.receiptValue, { color: theme.text }]}>{purchaseResult.providerRequestId}</Text>
                </View>
              )}
              {!!purchaseResult.providerStatus && (
                <View style={styles.receiptRow}>
                  <Text style={[styles.receiptLabel, { color: theme.textMuted }]}>Provider status</Text>
                  <Text style={[styles.receiptValue, { color: theme.text }]}>{purchaseResult.providerStatus}</Text>
                </View>
              )}
              {!!purchaseResult.providerLastCheckedAt && (
                <View style={styles.receiptRow}>
                  <Text style={[styles.receiptLabel, { color: theme.textMuted }]}>Last provider check</Text>
                  <Text style={[styles.receiptValue, { color: theme.text }]}>{new Date(purchaseResult.providerLastCheckedAt).toLocaleString('en-NG')}</Text>
                </View>
              )}
              {!!purchaseResult.providerTransactionId && (
                <View style={styles.receiptRow}>
                  <Text style={[styles.receiptLabel, { color: theme.textMuted }]}>Provider ID</Text>
                  <Text selectable style={[styles.receiptValue, { color: theme.text }]}>{purchaseResult.providerTransactionId}</Text>
                </View>
              )}
              {!!purchaseResult.createdAt && (
                <View style={styles.receiptRow}>
                  <Text style={[styles.receiptLabel, { color: theme.textMuted }]}>Date</Text>
                  <Text style={[styles.receiptValue, { color: theme.text }]}>{new Date(purchaseResult.createdAt).toLocaleString('en-NG')}</Text>
                </View>
              )}
            </View>
            {!!purchaseResult.purchasedCode && (
              <View style={[styles.codeCard, { backgroundColor: theme.surfaceAlt }]}>
                <Text style={[styles.receiptLabel, { color: theme.textMuted }]}>Provider code / token</Text>
                <Text selectable style={[styles.receiptValue, { color: theme.text, marginTop: 6 }]}>{purchaseResult.purchasedCode}</Text>
                <TouchableOpacity onPress={copyPurchasedCode} style={styles.copyCodeButton}>
                  <Ionicons name="copy-outline" size={15} color={theme.primary} />
                  <Text style={[styles.statusButtonText, { color: theme.primary }]}>Copy code</Text>
                </TouchableOpacity>
              </View>
            )}
            <TouchableOpacity onPress={shareReceipt} style={[styles.statusButton, { borderColor: theme.primary }]}>
              <Ionicons name="share-outline" size={16} color={theme.primary} />
              <Text style={[styles.statusButtonText, { color: theme.primary }]}>
                {purchaseResult.status === 'completed' || purchaseResult.status === 'failed' ? 'Share receipt' : 'Share transaction details'}
              </Text>
            </TouchableOpacity>
            {purchaseResult.status === 'pending' && (
              <TouchableOpacity onPress={checkPurchaseStatus} disabled={statusLoading} style={[styles.statusButton, { borderColor: theme.primary }]}>
                {statusLoading ? <ActivityIndicator color={theme.primary} /> : <Ionicons name="refresh" size={16} color={theme.primary} />}
                <Text style={[styles.statusButtonText, { color: theme.primary }]}>Check transaction status</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {purchaseGateLoading ? (
          <View style={styles.stateRow}><ActivityIndicator color={theme.primary} /><Text style={[styles.stateText, { color: theme.textMuted }]}>Checking payment availability…</Text></View>
        ) : purchaseEnabled ? (
          <>
            <TouchableOpacity
              onPress={openPurchaseConfirmation}
              disabled={catalogueLoading || purchaseLoading || !serviceAvailable || !validPhone || !validAmount}
              style={[styles.purchaseButton, { backgroundColor: theme.primary, opacity: catalogueLoading || purchaseLoading || !serviceAvailable || !validPhone || !validAmount ? 0.45 : 1 }]}
              accessibilityRole="button"
              accessibilityLabel={activeTab === 'Airtime' ? 'Continue to airtime payment' : 'Continue to data bundle payment'}>
              {purchaseLoading ? <ActivityIndicator color="#fff" /> : <Ionicons name="lock-closed-outline" size={18} color="#fff" />}
              <Text style={styles.purchaseButtonText}>Continue · {formatNaira(selectedAmount || 0)}</Text>
            </TouchableOpacity>
            <Text style={[styles.paymentFootnote, { color: theme.textMuted }]}>Your PIN is verified securely by ZannyPay. If the provider is still processing, your transaction remains pending until confirmed. Never retry a pending purchase.</Text>
          </>
        ) : (
          <View style={[styles.disabledAction, { backgroundColor: theme.surfaceAlt, borderColor: theme.border }]}>
            <Ionicons name="shield-checkmark-outline" size={18} color={theme.textMuted} />
            <Text style={[styles.disabledActionText, { color: theme.textMuted }]}>Sandbox purchases are paused until the backend purchase and reconciliation checks are verified. No charge will be made while purchases are paused.</Text>
          </View>
        )}

        <Modal visible={showPinModal} transparent animationType="fade" onRequestClose={() => { if (!purchaseLoading) { setShowPinModal(false); setPin(''); } }}>
          <View style={styles.modalOverlay}>
            <View style={[styles.pinModalCard, { backgroundColor: theme.surface }]}>
              <View style={styles.pinModalIcon}><Ionicons name="shield-checkmark-outline" size={24} color={theme.primary} /></View>
              <Text style={[styles.pinModalTitle, { color: theme.text }]}>Confirm mobile top-up</Text>
              <Text style={[styles.pinModalSubtitle, { color: theme.textMuted }]}>
                {activeTab} · {provider}{'\n'}{formatNaira(selectedAmount)} to {phone}
              </Text>
              <TextInput
                style={[styles.pinInput, { backgroundColor: theme.surfaceAlt, borderColor: theme.border, color: theme.text }]}
                placeholder="Enter transaction PIN"
                placeholderTextColor={theme.textMuted}
                keyboardType="number-pad"
                secureTextEntry
                maxLength={6}
                value={pin}
                onChangeText={(value) => setPin(value.replace(/[^0-9]/g, '').slice(0, 6))}
                autoFocus
                editable={!purchaseLoading}
              />
              <TouchableOpacity onPress={confirmPurchase} disabled={purchaseLoading || !/^[0-9]{4,6}$/.test(pin)} style={[styles.confirmButton, { backgroundColor: theme.primary, opacity: purchaseLoading || !/^[0-9]{4,6}$/.test(pin) ? 0.5 : 1 }]}>
                {purchaseLoading ? <ActivityIndicator color="#fff" /> : <Text style={styles.confirmButtonText}>Confirm & Pay</Text>}
              </TouchableOpacity>
              <TouchableOpacity style={styles.cancelButton} disabled={purchaseLoading} onPress={() => { setShowPinModal(false); setPin(''); }}>
                <Text style={{ color: theme.textMuted, fontWeight: '700' }}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingTop: 20 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingBottom: 15 },
  backBtn: { width: 40, height: 40, justifyContent: 'center' },
  headerTitle: { fontSize: 20, fontWeight: '800' },
  scroll: { padding: 20, paddingBottom: 36 },
  notice: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, borderWidth: 1, borderRadius: 16, padding: 16, marginBottom: 18 },
  noticeTitle: { fontSize: 14, fontWeight: '800', marginBottom: 5 },
  noticeText: { fontSize: 12, lineHeight: 18 },
  tabContainer: { flexDirection: 'row', borderRadius: 16, padding: 6, marginBottom: 20 },
  tab: { flex: 1, paddingVertical: 14, alignItems: 'center', borderRadius: 12 },
  tabText: { fontSize: 15, fontWeight: '700' },
  label: { fontSize: 13, fontWeight: '600', marginBottom: 10, marginTop: 16 },
  providerRow: { flexDirection: 'row', flexWrap: 'wrap' },
  providerChip: { borderWidth: 1, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 10, marginRight: 8, marginBottom: 10 },
  inputCard: { borderRadius: 20, padding: 20, marginTop: 6, marginBottom: 20 },
  inputRow: { flexDirection: 'row', alignItems: 'center' },
  contactButton: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', marginLeft: 8 },
  input: { flex: 1, fontSize: 18, fontWeight: '700', padding: 0 },
  contactList: { marginTop: 10 },
  contactChoice: { borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: 9 },
  sectionTitle: { fontSize: 16, fontWeight: '800', marginBottom: 8 },
  boundsText: { fontSize: 12, marginBottom: 12 },
  amountInput: { borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14, borderWidth: 1, fontSize: 18, fontWeight: '700' },
  validationText: { color: '#DC2626', fontSize: 12, marginTop: 8 },
  planGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  planCard: { width: '48%', borderWidth: 1, borderRadius: 14, padding: 14, marginBottom: 12, minHeight: 86, justifyContent: 'center' },
  planName: { fontSize: 13, fontWeight: '700' },
  planPrice: { fontSize: 15, fontWeight: '800', marginTop: 8 },
  stateRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, padding: 24 },
  stateCard: { borderWidth: 1, borderRadius: 14, padding: 16, marginTop: 10 },
  stateTitle: { fontSize: 14, fontWeight: '800', marginBottom: 6 },
  stateText: { fontSize: 12, lineHeight: 18 },
  balanceCard: { borderWidth: 1, borderRadius: 14, padding: 14, marginTop: 22 },
  balanceLabel: { fontSize: 12, fontWeight: '600' },
  balanceValue: { fontSize: 20, fontWeight: '800', marginTop: 5 },
  purchaseButton: { minHeight: 54, borderRadius: 15, marginTop: 16, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  purchaseButtonText: { color: '#fff', fontSize: 15, fontWeight: '800' },
  paymentFootnote: { fontSize: 11, lineHeight: 16, textAlign: 'center', marginTop: 10 },
  resultCard: { borderWidth: 1, borderRadius: 14, padding: 15, marginTop: 16 },
  resultHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  resultTitle: { fontSize: 14, fontWeight: '800' },
  referenceText: { fontSize: 11, marginTop: 8 },
  receiptDetails: { borderTopWidth: StyleSheet.hairlineWidth, marginTop: 12, paddingTop: 10, gap: 9 },
  receiptRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 14 },
  receiptLabel: { fontSize: 11, fontWeight: '600' },
  receiptValue: { flex: 1, fontSize: 12, fontWeight: '700', textAlign: 'right' },
  codeCard: { borderRadius: 12, padding: 12, marginTop: 12 },
  copyCodeButton: { flexDirection: 'row', alignItems: 'center', gap: 7, alignSelf: 'flex-start', marginTop: 10 },
  statusButton: { minHeight: 40, borderWidth: 1, borderRadius: 10, marginTop: 12, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  statusButtonText: { fontSize: 12, fontWeight: '800' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.58)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  pinModalCard: { width: '100%', maxWidth: 420, borderRadius: 22, padding: 24, alignItems: 'stretch' },
  pinModalIcon: { width: 48, height: 48, borderRadius: 24, alignSelf: 'center', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(16,185,129,0.12)', marginBottom: 12 },
  pinModalTitle: { fontSize: 18, fontWeight: '800', textAlign: 'center' },
  pinModalSubtitle: { fontSize: 13, lineHeight: 20, textAlign: 'center', marginTop: 8 },
  pinInput: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14, fontSize: 20, fontWeight: '700', textAlign: 'center', letterSpacing: 8, marginTop: 20 },
  confirmButton: { minHeight: 50, borderRadius: 12, marginTop: 16, alignItems: 'center', justifyContent: 'center' },
  confirmButtonText: { color: '#fff', fontSize: 14, fontWeight: '800' },
  cancelButton: { minHeight: 42, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  disabledAction: { flexDirection: 'row', alignItems: 'center', gap: 9, borderWidth: 1, borderRadius: 14, padding: 14, marginTop: 16 },
  disabledActionText: { flex: 1, fontSize: 12, lineHeight: 17, fontWeight: '600' },
});
