import React, { useEffect, useMemo, useState } from 'react';
import * as Contacts from 'expo-contacts';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, ScrollView, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useWallet } from '../context/WalletContext';
import { useAlert } from '../context/AlertContext';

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
  const { fetchVtpassServices, fetchVtpassVariations } = useWallet();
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
      const result = await fetchVtpassServices(identifier);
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
      const result = await fetchVtpassVariations(selectedService.serviceID);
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

  const serviceAvailable = Boolean(selectedService);
  const validAirtimeAmount = Number(amount) >= airtimeBounds.min &&
    Number(amount) <= airtimeBounds.max && Number(amount) > 0;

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
            <Text style={[styles.noticeTitle, { color: theme.text }]}>Live VTpass catalogue · sandbox only</Text>
            <Text style={[styles.noticeText, { color: theme.textMuted }]}>
              Plans and airtime limits are loaded from the authenticated backend. Wallet purchases are disabled until sandbox fulfilment and reconciliation are verified.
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

        <View style={[styles.disabledAction, { backgroundColor: theme.surfaceAlt, borderColor: theme.border }]}>
          <Ionicons name="lock-closed-outline" size={17} color={theme.textMuted} />
          <Text style={[styles.disabledActionText, { color: theme.textMuted }]}>
            {activeTab === 'Data Bundle' && selectedPlan
              ? 'Selected plan is preview-only. Payments are disabled.'
              : 'Wallet purchases are disabled. No PIN or payment request will be sent.'}
          </Text>
        </View>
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
  disabledAction: { flexDirection: 'row', alignItems: 'center', gap: 9, borderWidth: 1, borderRadius: 14, padding: 14, marginTop: 22 },
  disabledActionText: { flex: 1, fontSize: 12, lineHeight: 17, fontWeight: '600' },
});
