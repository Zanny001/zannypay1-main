import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, TextInput, StyleSheet, SafeAreaView, ScrollView, TouchableOpacity, Modal, ActivityIndicator, Share } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useWallet } from '../context/WalletContext';
import { useAlert } from '../context/AlertContext';
import { buildVtpassTransactionSnapshot } from '../utils/vtpassTransactionSnapshot';
import { isVtpassBillerConfirmed } from '../utils/vtpassBillerVerification';
import { requiresVtpassVariation } from '../utils/vtpassProductSelection';
import CampaignSlot from '../experiences/components/CampaignSlot';

const CATEGORIES = [
  { key: 'electricity', label: 'Electricity', icon: 'flash-outline', hint: 'Prepaid and postpaid meters' },
  { key: 'tv', label: 'TV subscription', icon: 'tv-outline', hint: 'Decoder subscriptions' },
  { key: 'internet', label: 'Internet', icon: 'wifi-outline', hint: 'Internet service plans' },
  { key: 'water', label: 'Water', icon: 'water-outline', hint: 'Water utility services' },
  { key: 'education', label: 'Education', icon: 'school-outline', hint: 'Exams and education services' },
  { key: 'insurance', label: 'Insurance', icon: 'shield-checkmark-outline', hint: 'Available insurance products' },
];

const unwrap = (value) => value?.content?.content ?? value?.content ?? value?.data?.content ?? value?.data ?? value;
const asArray = (value) => Array.isArray(value) ? value : [];
const isFixed = (plan) => plan?.fixedPrice === true || ['yes', 'true'].includes(String(plan?.fixedPrice).toLowerCase());
const needsVerification = (serviceId = '') => /(electric|dstv|gotv|startimes)/i.test(serviceId);
const money = (value) => {
  const amount = Number(value);
  return Number.isFinite(amount) ? '₦' + amount.toLocaleString('en-NG', { maximumFractionDigits: 2 }) : '—';
};

export default function BillsScreen({ navigation, route }) {
  const { alert } = useAlert();
  const { theme } = useTheme();
  const {
    balance, fetchVtpassBillStatus, fetchVtpassServices, fetchVtpassVariations,
    verifyVtpassCustomer, purchaseVtpassBill, fetchVtpassBillTransaction,
  } = useWallet();

  const [category, setCategory] = useState(route?.params?.initialCategory || null);
  const [services, setServices] = useState([]);
  const [service, setService] = useState(null);
  const [variations, setVariations] = useState([]);
  const [plan, setPlan] = useState(null);
  const [catalogueLoading, setCatalogueLoading] = useState(false);
  const [catalogueError, setCatalogueError] = useState('');
  const [billersCode, setBillersCode] = useState('');
  const [phone, setPhone] = useState('');
  const [customerType, setCustomerType] = useState('prepaid');
  const [verifiedCustomer, setVerifiedCustomer] = useState(null);
  const [verifyLoading, setVerifyLoading] = useState(false);
  const [amount, setAmount] = useState('');
  const [gateLoading, setGateLoading] = useState(true);
  const [purchaseEnabled, setPurchaseEnabled] = useState(false);
  const [purchaseEnvironment, setPurchaseEnvironment] = useState('checking');
  const [pinVisible, setPinVisible] = useState(false);
  const [pin, setPin] = useState('');
  const [purchaseLoading, setPurchaseLoading] = useState(false);
  const [statusLoading, setStatusLoading] = useState(false);
  const [purchaseResult, setPurchaseResult] = useState(null);

  const activeCategory = CATEGORIES.find((item) => item.key === category);
  const fixedPrice = plan ? isFixed(plan) : false;
  const selectedAmount = Number(fixedPrice ? plan?.variation_amount : amount);
  const amountBounds = useMemo(() => ({
    min: Number(service?.minimum ?? service?.minimium_amount ?? service?.minimum_amount),
    max: Number(service?.maximum ?? service?.maximum_amount),
  }), [service]);
  const flexibleAmountWithinBounds = Number.isFinite(amountBounds.min) &&
    Number.isFinite(amountBounds.max) &&
    amountBounds.min > 0 &&
    amountBounds.max >= amountBounds.min &&
    selectedAmount >= amountBounds.min &&
    selectedAmount <= amountBounds.max;
  const verificationRequired = needsVerification(service?.serviceID);
  const variationRequired = requiresVtpassVariation(category, service?.serviceID, service?.product_type);
  const canVerify = Boolean(service?.serviceID && billersCode.trim().length >= 3 && (!/electric/i.test(service.serviceID) || customerType));

  useEffect(() => {
    let alive = true;
    fetchVtpassBillStatus().then((result) => {
      if (!alive) return;
      setPurchaseEnabled(result.ok && result.enabled === true);
      setPurchaseEnvironment(result.ok ? (result.environment || 'unknown') : 'unavailable');
      setGateLoading(false);
    });
    return () => { alive = false; };
  }, [fetchVtpassBillStatus]);

  useEffect(() => {
    if (!category) return undefined;
    let alive = true;
    setCatalogueLoading(true);
    setCatalogueError('');
    setServices([]);
    setService(null);
    setVariations([]);
    setPlan(null);
    setAmount('');
    setVerifiedCustomer(null);
    (async () => {
      const result = await fetchVtpassServices(category);
      if (!alive) return;
      if (!result?.ok) {
        setCatalogueError(result.error || 'We could not load this provider catalogue.');
        setCatalogueLoading(false);
        return;
      }
      const rows = asArray(unwrap(result.data)).filter((item) => item?.serviceID);
      setServices(rows);
      setCatalogueLoading(false);
      if (rows.length === 0) setCatalogueError('No providers are currently available for this category in the VTpass catalogue.');
    })();
    return () => { alive = false; };
  }, [category, fetchVtpassServices]);

  useEffect(() => {
    if (!service?.serviceID) return undefined;
    let alive = true;
    setVariations([]);
    setPlan(null);
    setAmount('');
    setVerifiedCustomer(null);
    setCatalogueLoading(true);
    (async () => {
      const result = await fetchVtpassVariations(service.serviceID);
      if (!alive) return;
      if (!result?.ok) {
        setCatalogueError(result.error || 'We could not load products for this provider.');
        setCatalogueLoading(false);
        return;
      }
      const raw = unwrap(result.data);
      const rows = asArray(raw?.variations ?? raw?.content?.variations ?? raw);
      const counts = rows.reduce((map, item) => {
        const code = String(item?.variation_code || '');
        if (code) map[code] = (map[code] || 0) + 1;
        return map;
      }, {});
      setVariations(rows.filter((item) =>
        item?.variation_code && counts[String(item.variation_code)] === 1 &&
        Number.isFinite(Number(item.variation_amount)) && Number(item.variation_amount) >= 0
      ));
      setCatalogueLoading(false);
    })();
    return () => { alive = false; };
  }, [service?.serviceID, fetchVtpassVariations]);

  const canContinue = useMemo(() => {
    const codeValid = billersCode.trim().length >= 3 && billersCode.trim().length <= 64;
    const amountValid = Number.isFinite(selectedAmount) && selectedAmount > 0 &&
      (fixedPrice || flexibleAmountWithinBounds);
    const planValid = !variationRequired || Boolean(plan?.variation_code);
    const verifyValid = !verificationRequired || Boolean(verifiedCustomer);
    return Boolean(service?.serviceID && codeValid && amountValid && planValid && verifyValid && selectedAmount <= Number(balance || 0));
  }, [service, billersCode, selectedAmount, plan, fixedPrice, flexibleAmountWithinBounds, verificationRequired, verifiedCustomer, variationRequired, balance]);

  const verifyCustomer = async () => {
    if (!canVerify) {
      alert('Check account details', 'Enter the meter, decoder or customer number before verification.', null, { type: 'warning' });
      return;
    }
    setVerifyLoading(true);
    const result = await verifyVtpassCustomer({
      serviceID: service.serviceID,
      billersCode: billersCode.trim(),
      ...( /electric/i.test(service.serviceID) ? { type: customerType } : {}),
    });
    setVerifyLoading(false);
    if (!result?.ok) {
      setVerifiedCustomer(null);
      alert('Verification unsuccessful', result?.error || 'We could not verify this customer account.', null, { type: 'error' });
      return;
    }
    const data = unwrap(result.data);
    const details = data?.Customer_Name || data?.customer_name || data?.name || data?.account_name || data?.customerName;
    if (!isVtpassBillerConfirmed(result.data?.code)) {
      setVerifiedCustomer(null);
      alert('Verification unsuccessful', result.data?.response_description || 'The provider did not confirm this account.', null, { type: 'error' });
      return;
    }
    setVerifiedCustomer({ name: details || 'Account verified', data });
    alert('Account verified', details || 'The provider confirmed this account.', null, { type: 'success' });
  };

  const beginPurchase = () => {
    if (!service || (variationRequired && !plan?.variation_code) || !billersCode.trim() || !(selectedAmount > 0)) {
      alert('Complete the payment details', 'Choose a provider and product, then enter the customer account number.', null, { type: 'warning' });
      return;
    }
    if (verificationRequired && !verifiedCustomer) {
      alert('Verify customer first', 'Confirm the meter or decoder details with the provider before continuing.', null, { type: 'warning' });
      return;
    }
    if (selectedAmount > Number(balance || 0)) {
      alert('Insufficient wallet balance', 'Your available wallet balance is not enough for this payment.', null, { type: 'warning' });
      return;
    }
    setPin('');
    setPinVisible(true);
  };

  const confirmPurchase = async () => {
    if (!/^[0-9]{4,6}$/.test(pin)) {
      alert('Invalid PIN', 'Enter your 4–6 digit transaction PIN.', null, { type: 'warning' });
      return;
    }
    setPurchaseLoading(true);
    const result = await purchaseVtpassBill({
      identifier: category,
      serviceID: service.serviceID,
      ...(plan?.variation_code ? { variation_code: plan.variation_code } : {}),
      billersCode: billersCode.trim(),
      ...(phone.trim() ? { phone: phone.trim() } : {}),
      ...( /electric/i.test(service.serviceID) ? { customerType } : {}),
      amount: selectedAmount,
      pin,
    });
    setPurchaseLoading(false);
    setPinVisible(false);
    setPin('');
    if (result?.ok && result.data) {
      setPurchaseResult(result.data);
      const receiptTxn = buildVtpassTransactionSnapshot(result.data, {
        category: 'bill_payment',
        title: service?.name || activeCategory?.label || 'Bill payment',
        amount: selectedAmount,
      });
      if (receiptTxn) {
        navigation.navigate('TransactionDetail', { txn: receiptTxn });
        return;
      }
      alert(result.data.status === 'completed' ? 'Payment successful' : result.data.status === 'failed' ? 'Payment failed' : 'Payment processing',
        result.data.message || 'The provider status has been recorded.', null,
        { type: result.data.status === 'completed' ? 'success' : result.data.status === 'failed' ? 'error' : 'info' });
    } else {
      setPurchaseResult(result?.pending ? { status: 'pending', transactionId: result.transactionId || null, message: result.error } : null);
      alert(result?.pending ? 'Previous payment pending' : 'Payment not completed',
        result?.error || 'Check transaction history before trying again.', null,
        { type: result?.pending ? 'info' : 'error' });
    }
  };

  const checkStatus = async () => {
    setStatusLoading(true);
    const result = await fetchVtpassBillTransaction(purchaseResult?.transactionId || null);
    setStatusLoading(false);
    if (!result?.ok) {
      alert('Status unavailable', result?.error || 'Try again shortly.', null, { type: 'error' });
      return;
    }
    setPurchaseResult(result.data);
    const receiptTxn = buildVtpassTransactionSnapshot(result.data, {
      category: 'bill_payment',
      title: service?.name || activeCategory?.label || 'Bill payment',
      amount: selectedAmount,
    });
    if (receiptTxn) {
      navigation.navigate('TransactionDetail', { txn: receiptTxn });
      return;
    }
    alert(result.data.status === 'completed' ? 'Payment completed' : result.data.status === 'failed' ? 'Payment failed' : 'Still processing',
      result.data.message || 'The latest provider status has been retrieved.', null,
      { type: result.data.status === 'completed' ? 'success' : result.data.status === 'failed' ? 'error' : 'info' });
  };

  const shareReceipt = async () => {
    if (!purchaseResult) return;
    const status = purchaseResult.status === 'completed' ? 'Completed' : purchaseResult.status === 'failed' ? 'Failed' : 'Pending';
    const details = [
      'ZannyPay · Bill payment receipt',
      `Status: ${status}`,
      `Service: ${purchaseResult.product || service?.name || activeCategory?.label || 'Bill payment'}`,
      `Amount: ${money(purchaseResult.amount ?? selectedAmount)}`,
      `Customer: ${purchaseResult.customer || 'Protected'}`,
      purchaseResult.reference ? `Reference: ${purchaseResult.reference}` : null,
      purchaseResult.providerRequestId ? `Provider request: ${purchaseResult.providerRequestId}` : null,
      purchaseResult.providerTransactionId ? `Provider ID: ${purchaseResult.providerTransactionId}` : null,
      purchaseResult.providerStatus ? `Provider status: ${purchaseResult.providerStatus}` : null,
      purchaseResult.providerLastCheckedAt ? `Last provider check: ${new Date(purchaseResult.providerLastCheckedAt).toLocaleString('en-NG')}` : null,
      purchaseResult.createdAt ? `Date: ${new Date(purchaseResult.createdAt).toLocaleString('en-NG')}` : null,
      purchaseResult.message,
    ].filter(Boolean).join('\\n');
    try {
      await Share.share({ message: details, title: 'ZannyPay bill payment receipt' });
    } catch {
      alert('Unable to share receipt', 'Please try again later.', null, { type: 'error' });
    }
  };

  const resetToCategories = () => {
    setCategory(null);
    setServices([]);
    setService(null);
    setVariations([]);
    setPlan(null);
    setBillersCode('');
    setPhone('');
    setVerifiedCustomer(null);
    setPurchaseResult(null);
  };

  if (!category) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
            <Ionicons name="arrow-back" size={23} color={theme.text} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: theme.text }]}>Pay bills</Text>
          <View style={styles.backButton} />
        </View>
        <ScrollView contentContainerStyle={styles.content}>
          <View style={[styles.hero, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={styles.heroIcon}><Ionicons name="receipt-outline" size={25} color={theme.primary} /></View>
            <Text style={[styles.heroTitle, { color: theme.text }]}>Bills, handled beautifully.</Text>
            <Text style={[styles.heroText, { color: theme.textMuted }]}>Choose a category to load verified providers and products directly from VTpass. Unavailable services are never presented as purchasable.</Text>
            <View style={styles.balanceRow}>
              <Text style={[styles.balanceLabel, { color: theme.textMuted }]}>Available wallet balance</Text>
              <Text style={[styles.balanceValue, { color: theme.text }]}>{money(balance)}</Text>
            </View>
          </View>
          <View style={styles.categoryGrid}>
            {CATEGORIES.map((item) => (
              <TouchableOpacity key={item.key} style={[styles.categoryCard, { backgroundColor: theme.surface, borderColor: theme.border }]} onPress={() => setCategory(item.key)}>
                <View style={[styles.categoryIcon, { backgroundColor: theme.surfaceAlt }]}>
                  <Ionicons name={item.icon} size={22} color={theme.primary} />
                </View>
                <Text style={[styles.categoryTitle, { color: theme.text }]}>{item.label}</Text>
                <Text style={[styles.categoryHint, { color: theme.textMuted }]}>{item.hint}</Text>
                <View style={styles.categoryFooter}>
                  <Text style={[styles.categoryAction, { color: theme.primary }]}>View providers</Text>
                  <Ionicons name="arrow-forward" size={14} color={theme.primary} />
                </View>
              </TouchableOpacity>
            ))}
          </View>
          <View style={[styles.securityNote, { backgroundColor: theme.surfaceAlt }]}>
            <Ionicons name="shield-checkmark-outline" size={18} color={theme.primary} />
            <Text style={[styles.securityText, { color: theme.textMuted }]}>{purchaseEnabled ? 'Provider wallet payments are available in the verified environment.' : purchaseEnvironment === 'live' ? 'Live wallet purchases remain paused until production verification and release approval are complete.' : purchaseEnvironment === 'sandbox' ? 'Sandbox purchases are paused until fulfilment and reconciliation checks are verified.' : 'Payment availability could not be confirmed. Wallet purchases remain disabled.'}</Text>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={resetToCategories} style={styles.backButton}>
          <Ionicons name="arrow-back" size={23} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>{activeCategory?.label || 'Bill payment'}</Text>
        <View style={styles.backButton} />
      </View>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <CampaignSlot pageKey="BILLS" slotKey="BILLS_INLINE" />
        <View style={[styles.notice, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Ionicons name="shield-checkmark-outline" size={19} color={theme.primary} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.noticeTitle, { color: theme.text }]}>Provider catalogue · {purchaseEnvironment}</Text>
            <Text style={[styles.noticeText, { color: theme.textMuted }]}>Provider names, plans and prices are sourced from the authenticated VTpass catalogue. No estimated prices are used.</Text>
          </View>
        </View>

        <Text style={[styles.sectionTitle, { color: theme.text }]}>Select provider</Text>
        {catalogueLoading && !service ? <View style={styles.loading}><ActivityIndicator color={theme.primary} /><Text style={{ color: theme.textMuted }}>Loading providers and products…</Text></View> : null}
        {catalogueError ? <View style={[styles.emptyCard, { backgroundColor: theme.surface, borderColor: theme.border }]}><Text style={[styles.bodyText, { color: theme.textMuted }]}>{catalogueError}</Text><TouchableOpacity onPress={() => { const next = category; setCategory(null); setTimeout(() => setCategory(next), 0); }}><Text style={[styles.retryText, { color: theme.primary }]}>Retry catalogue</Text></TouchableOpacity></View> : null}
        {services.length > 0 && (
          <View style={styles.providerList}>
            {services.map((item) => (
              <TouchableOpacity key={item.serviceID} onPress={() => { setService(item); setPurchaseResult(null); }} style={[styles.providerCard, { backgroundColor: theme.surface, borderColor: service?.serviceID === item.serviceID ? theme.primary : theme.border }]}>
                <View style={[styles.providerIcon, { backgroundColor: theme.surfaceAlt }]}><Ionicons name="business-outline" size={19} color={theme.primary} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.providerName, { color: theme.text }]}>{item.name || item.serviceID}</Text>
                  <Text style={[styles.bodyText, { color: theme.textMuted }]}>{item.serviceID}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
              </TouchableOpacity>
            ))}
          </View>
        )}

        {service && (
          <>
            <Text style={[styles.sectionTitle, { color: theme.text, marginTop: 22 }]}>Choose a product</Text>
            {catalogueLoading ? <View style={styles.loading}><ActivityIndicator color={theme.primary} /><Text style={{ color: theme.textMuted }}>Loading products…</Text></View> : null}
            {variations.length === 0 && !catalogueLoading ? <Text style={[styles.bodyText, { color: theme.textMuted }]}>{variationRequired ? 'No uniquely selectable products were returned for this provider.' : 'This provider accepts a direct amount without a product variation.'}</Text> : (
              <View style={styles.planList}>
                {variations.map((item) => (
                  <TouchableOpacity key={item.variation_code} onPress={() => { setPlan(item); setAmount(isFixed(item) ? String(item.variation_amount) : ''); }} style={[styles.planCard, { backgroundColor: theme.surface, borderColor: plan?.variation_code === item.variation_code ? theme.primary : theme.border }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.planName, { color: theme.text }]}>{item.name || item.variation_name || 'Provider product'}</Text>
                      <Text style={[styles.bodyText, { color: theme.textMuted }]}>{isFixed(item) ? 'Fixed price' : 'Enter amount'}</Text>
                    </View>
                    <Text style={[styles.planPrice, { color: theme.text }]}>{money(item.variation_amount)}</Text>
                    <Ionicons name={plan?.variation_code === item.variation_code ? 'checkmark-circle' : 'ellipse-outline'} size={19} color={theme.primary} />
                  </TouchableOpacity>
                ))}
              </View>
            )}

            <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>Customer / account number</Text>
            <TextInput value={billersCode} onChangeText={(value) => { setBillersCode(value); setVerifiedCustomer(null); }} keyboardType="number-pad" placeholder="Enter meter, decoder or customer number" placeholderTextColor={theme.textMuted} style={[styles.input, { backgroundColor: theme.surface, borderColor: theme.border, color: theme.text }]} />

            {/electric/i.test(service.serviceID) && (
              <>
                <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>Meter type</Text>
                <View style={styles.segmentRow}>
                  {['prepaid', 'postpaid'].map((type) => (
                    <TouchableOpacity key={type} onPress={() => { setCustomerType(type); setVerifiedCustomer(null); }} style={[styles.segment, { backgroundColor: customerType === type ? theme.primary : theme.surface, borderColor: theme.border }]}>
                      <Text style={{ color: customerType === type ? '#fff' : theme.text, fontWeight: '700', textTransform: 'capitalize' }}>{type}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </>
            )}

            {!fixedPrice && (plan || !variationRequired) && (
              <>
                <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>Amount (₦)</Text>
                <TextInput value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="Enter amount" placeholderTextColor={theme.textMuted} style={[styles.input, { backgroundColor: theme.surface, borderColor: theme.border, color: theme.text }]} />
                <Text style={[styles.bodyText, { color: theme.textMuted, marginTop: 6 }]}>
                  {Number.isFinite(amountBounds.min) && Number.isFinite(amountBounds.max) && amountBounds.min > 0 && amountBounds.max >= amountBounds.min
                    ? `Allowed amount: ${money(amountBounds.min)} – ${money(amountBounds.max)}`
                    : 'This provider has not published a valid amount range. This product cannot be purchased until its limits are available.'}
                </Text>
              </>
            )}
            <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>Contact phone (optional)</Text>
            <TextInput value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="0800 000 0000" placeholderTextColor={theme.textMuted} style={[styles.input, { backgroundColor: theme.surface, borderColor: theme.border, color: theme.text }]} />

            {verificationRequired && (
              <View style={[styles.verificationCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.providerName, { color: theme.text }]}>{verifiedCustomer ? verifiedCustomer.name : 'Customer verification required'}</Text>
                  <Text style={[styles.bodyText, { color: theme.textMuted }]}>{verifiedCustomer ? 'Provider confirmed this account' : 'Verify the account before making payment.'}</Text>
                </View>
                <TouchableOpacity onPress={verifyCustomer} disabled={!canVerify || verifyLoading} style={[styles.verifyButton, { backgroundColor: theme.primary, opacity: !canVerify || verifyLoading ? 0.5 : 1 }]}>
                  {verifyLoading ? <ActivityIndicator color="#fff" /> : <Text style={styles.verifyButtonText}>{verifiedCustomer ? 'Verify again' : 'Verify'}</Text>}
                </TouchableOpacity>
              </View>
            )}

            <View style={[styles.summaryCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Text style={[styles.balanceLabel, { color: theme.textMuted }]}>Payment summary</Text>
              <View style={styles.summaryRow}><Text style={[styles.bodyText, { color: theme.textMuted }]}>Product</Text><Text style={[styles.summaryValue, { color: theme.text }]}>{plan?.name || plan?.variation_name || 'Not selected'}</Text></View>
              <View style={styles.summaryRow}><Text style={[styles.bodyText, { color: theme.textMuted }]}>Amount</Text><Text style={[styles.summaryAmount, { color: theme.text }]}>{money(selectedAmount)}</Text></View>
              <View style={styles.summaryRow}><Text style={[styles.bodyText, { color: theme.textMuted }]}>Wallet balance</Text><Text style={[styles.summaryValue, { color: theme.text }]}>{money(balance)}</Text></View>
            </View>

            {purchaseResult && (
              <View style={[styles.resultCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <Text style={[styles.resultTitle, { color: theme.text }]}>{purchaseResult.status === 'completed' ? 'Payment completed' : purchaseResult.status === 'failed' ? 'Payment failed' : 'Payment pending'}</Text>
                <Text style={[styles.bodyText, { color: theme.textMuted, marginTop: 6 }]}>{purchaseResult.message || 'The provider status is being checked.'}</Text>
                <Text style={[styles.bodyText, { color: theme.textMuted, marginTop: 8 }]}>Service: {purchaseResult.product || service?.name || activeCategory?.label || 'Bill payment'}</Text>
                <Text style={[styles.bodyText, { color: theme.textMuted, marginTop: 5 }]}>Customer: {purchaseResult.customer || 'Protected'}</Text>
                <Text style={[styles.bodyText, { color: theme.textMuted, marginTop: 5 }]}>Amount: {money(purchaseResult.amount ?? selectedAmount)}</Text>
                {!!purchaseResult.reference && <Text selectable style={[styles.bodyText, { color: theme.textMuted, marginTop: 5 }]}>Reference: {purchaseResult.reference}</Text>}
                {!!purchaseResult.providerRequestId && <Text selectable style={[styles.bodyText, { color: theme.textMuted, marginTop: 5 }]}>Provider request: {purchaseResult.providerRequestId}</Text>}
                {!!purchaseResult.providerTransactionId && <Text selectable style={[styles.bodyText, { color: theme.textMuted, marginTop: 5 }]}>Provider ID: {purchaseResult.providerTransactionId}</Text>}
                {!!purchaseResult.providerStatus && <Text style={[styles.bodyText, { color: theme.textMuted, marginTop: 5 }]}>Provider status: {purchaseResult.providerStatus}</Text>}
                {!!purchaseResult.providerLastCheckedAt && <Text style={[styles.bodyText, { color: theme.textMuted, marginTop: 5 }]}>Last provider check: {new Date(purchaseResult.providerLastCheckedAt).toLocaleString('en-NG')}</Text>}
                {!!purchaseResult.purchasedCode && <Text selectable style={[styles.tokenText, { color: theme.text }]}>{purchaseResult.purchasedCode}</Text>}
                <TouchableOpacity onPress={shareReceipt} style={[styles.secondaryButton, { borderColor: theme.primary }]}><Ionicons name="share-outline" size={16} color={theme.primary} /><Text style={[styles.secondaryButtonText, { color: theme.primary }]}>Share receipt</Text></TouchableOpacity>
                {purchaseResult.status === 'pending' && <TouchableOpacity onPress={checkStatus} disabled={statusLoading} style={[styles.secondaryButton, { borderColor: theme.border }]}>{statusLoading ? <ActivityIndicator color={theme.primary} /> : <Ionicons name="refresh" size={16} color={theme.primary} />}<Text style={[styles.secondaryButtonText, { color: theme.primary }]}>Check status</Text></TouchableOpacity>}
              </View>
            )}

            {gateLoading ? <View style={styles.loading}><ActivityIndicator color={theme.primary} /><Text style={{ color: theme.textMuted }}>Checking payment availability…</Text></View> : purchaseEnabled ? (
              <TouchableOpacity onPress={beginPurchase} disabled={!canContinue || purchaseLoading} style={[styles.primaryButton, { backgroundColor: theme.primary, opacity: !canContinue || purchaseLoading ? 0.45 : 1 }]}><Text style={styles.primaryButtonText}>Continue · {money(selectedAmount)}</Text></TouchableOpacity>
            ) : (
              <View style={[styles.securityNote, { backgroundColor: theme.surfaceAlt }]}><Ionicons name="lock-closed-outline" size={17} color={theme.textMuted} /><Text style={[styles.securityText, { color: theme.textMuted }]}>{purchaseEnvironment === 'live' ? 'Live wallet purchases remain disabled until production verification and release approval are complete.' : purchaseEnvironment === 'sandbox' ? 'Sandbox purchases are paused until fulfilment and reconciliation checks are verified.' : 'Payment availability could not be confirmed. Wallet purchases remain disabled.'}</Text></View>
            )}
          </>
        )}
      </ScrollView>

      <Modal visible={pinVisible} transparent animationType="fade" onRequestClose={() => { if (!purchaseLoading) { setPinVisible(false); setPin(''); } }}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: theme.surface }]}>
            <View style={styles.modalIcon}><Ionicons name="shield-checkmark-outline" size={24} color={theme.primary} /></View>
            <Text style={[styles.modalTitle, { color: theme.text }]}>Confirm bill payment</Text>
            <Text style={[styles.bodyText, { color: theme.textMuted, textAlign: 'center', marginTop: 7 }]}>{service?.name} · {money(selectedAmount)}</Text>
            <TextInput value={pin} onChangeText={(value) => setPin(value.replace(/[^0-9]/g, '').slice(0, 6))} keyboardType="number-pad" secureTextEntry maxLength={6} placeholder="Transaction PIN" placeholderTextColor={theme.textMuted} editable={!purchaseLoading} style={[styles.pinInput, { backgroundColor: theme.surfaceAlt, borderColor: theme.border, color: theme.text }]} />
            <TouchableOpacity onPress={confirmPurchase} disabled={purchaseLoading || !/^[0-9]{4,6}$/.test(pin)} style={[styles.primaryButton, { backgroundColor: theme.primary, opacity: purchaseLoading || !/^[0-9]{4,6}$/.test(pin) ? 0.5 : 1 }]}>{purchaseLoading ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryButtonText}>Confirm & pay</Text>}</TouchableOpacity>
            <TouchableOpacity onPress={() => { setPinVisible(false); setPin(''); }} disabled={purchaseLoading} style={styles.cancelButton}><Text style={{ color: theme.textMuted, fontWeight: '700' }}>Cancel</Text></TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingTop: 20 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingBottom: 14 },
  backButton: { width: 40, height: 40, justifyContent: 'center' },
  headerTitle: { fontSize: 20, fontWeight: '800' },
  content: { padding: 20, paddingBottom: 40 },
  hero: { borderWidth: 1, borderRadius: 22, padding: 20, marginBottom: 22 },
  heroIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: 'rgba(16,185,129,0.12)', alignItems: 'center', justifyContent: 'center' },
  heroTitle: { fontSize: 20, fontWeight: '800', marginTop: 15 },
  heroText: { fontSize: 13, lineHeight: 19, marginTop: 7 },
  balanceRow: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(128,128,128,0.25)', marginTop: 18, paddingTop: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  balanceLabel: { fontSize: 12, fontWeight: '600' },
  balanceValue: { fontSize: 18, fontWeight: '800' },
  categoryGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12 },
  categoryCard: { width: '48%', borderWidth: 1, borderRadius: 18, padding: 15, minHeight: 155 },
  categoryIcon: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  categoryTitle: { fontSize: 14, fontWeight: '800', marginTop: 12 },
  categoryHint: { fontSize: 11, lineHeight: 15, marginTop: 5 },
  categoryFooter: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 'auto', paddingTop: 12 },
  categoryAction: { fontSize: 11, fontWeight: '800' },
  securityNote: { flexDirection: 'row', alignItems: 'center', gap: 9, borderRadius: 13, padding: 13, marginTop: 18 },
  securityText: { flex: 1, fontSize: 11, lineHeight: 16 },
  notice: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, borderWidth: 1, borderRadius: 15, padding: 14, marginBottom: 18 },
  noticeTitle: { fontSize: 13, fontWeight: '800' },
  noticeText: { fontSize: 11, lineHeight: 16, marginTop: 4 },
  sectionTitle: { fontSize: 15, fontWeight: '800', marginBottom: 10 },
  loading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, padding: 20 },
  emptyCard: { borderWidth: 1, borderRadius: 14, padding: 15 },
  bodyText: { fontSize: 12, lineHeight: 18 },
  retryText: { fontSize: 12, fontWeight: '800', marginTop: 10 },
  providerList: { gap: 9 },
  providerCard: { borderWidth: 1, borderRadius: 14, padding: 13, flexDirection: 'row', alignItems: 'center', gap: 12 },
  providerIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  providerName: { fontSize: 13, fontWeight: '800' },
  planList: { gap: 8, marginBottom: 10 },
  planCard: { borderWidth: 1, borderRadius: 13, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 9 },
  planName: { fontSize: 12, fontWeight: '700' },
  planPrice: { fontSize: 13, fontWeight: '800' },
  fieldLabel: { fontSize: 12, fontWeight: '700', marginTop: 15, marginBottom: 8 },
  input: { minHeight: 48, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, fontSize: 14 },
  segmentRow: { flexDirection: 'row', gap: 10 },
  segment: { flex: 1, borderWidth: 1, borderRadius: 11, minHeight: 43, alignItems: 'center', justifyContent: 'center' },
  verificationCard: { borderWidth: 1, borderRadius: 14, padding: 13, flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 16 },
  verifyButton: { borderRadius: 10, paddingHorizontal: 14, minHeight: 38, justifyContent: 'center' },
  verifyButtonText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  summaryCard: { borderWidth: 1, borderRadius: 15, padding: 15, marginTop: 18, gap: 10 },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  summaryValue: { fontSize: 12, fontWeight: '700', flex: 1, textAlign: 'right' },
  summaryAmount: { fontSize: 18, fontWeight: '800' },
  primaryButton: { minHeight: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginTop: 16, paddingHorizontal: 14 },
  primaryButtonText: { color: '#fff', fontSize: 14, fontWeight: '800' },
  resultCard: { borderWidth: 1, borderRadius: 15, padding: 15, marginTop: 18 },
  resultTitle: { fontSize: 14, fontWeight: '800' },
  tokenText: { fontSize: 13, fontWeight: '800', marginTop: 10 },
  secondaryButton: { borderWidth: 1, borderRadius: 11, minHeight: 42, marginTop: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  secondaryButtonText: { fontSize: 12, fontWeight: '800' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.58)', alignItems: 'center', justifyContent: 'center', padding: 22 },
  modalCard: { width: '100%', maxWidth: 420, borderRadius: 22, padding: 22 },
  modalIcon: { width: 48, height: 48, borderRadius: 16, alignSelf: 'center', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(16,185,129,0.12)' },
  modalTitle: { fontSize: 17, fontWeight: '800', textAlign: 'center', marginTop: 12 },
  pinInput: { minHeight: 52, borderWidth: 1, borderRadius: 12, marginTop: 18, paddingHorizontal: 14, textAlign: 'center', letterSpacing: 7, fontSize: 19 },
  cancelButton: { minHeight: 42, alignItems: 'center', justifyContent: 'center', marginTop: 7 },
});
