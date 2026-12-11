import React, { useMemo, useState, useCallback, useEffect } from 'react';
import {
  SafeAreaView, View, Text, TextInput, TouchableOpacity, ScrollView,
  StyleSheet, StatusBar,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useTheme } from '../context/ThemeContext';
import { useWallet } from '../context/WalletContext';
import { formatCurrency } from '../utils/format';

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'bank', label: 'Bank' },
  { key: 'zanny', label: 'ZannyPay' },
  { key: 'favorites', label: 'Favourites' },
];

function initials(name = '') {
  return String(name).trim().split(/\s+/).slice(0, 2).map((part) => part[0] || '').join('').toUpperCase() || 'Z';
}

export default function TransferStudioScreen({ navigation, route }) {
  const { theme, scheme } = useTheme();
  const { balance, transactions, beneficiaries, fetchBeneficiaries, isBalanceHidden, toggleBalanceHidden } = useWallet();
  const [screen, setScreen] = useState('home');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');

  useEffect(() => {
    if (route?.params?.prefillAccount) {
      navigation.navigate('TransferLegacy', {
        ...route.params,
        initialTab: route.params.prefillBank ? 'bank' : 'zanny',
      });
    }
  }, [navigation, route?.params]);

  useFocusEffect(useCallback(() => {
    fetchBeneficiaries?.();
  }, [fetchBeneficiaries]));

  const recentRecipients = useMemo(() => {
    const seen = new Set();
    const favoriteAccounts = new Set((beneficiaries || []).filter((item) => item.isFavorite).map((item) => String(item.accountNumber || '')));
    return (transactions || [])
      .filter((txn) => txn.type === 'debit' && ['transfer', 'external_bank_transfer'].includes(String(txn.category || '').toLowerCase()) && txn.recipientAccount)
      .sort((a, b) => new Date(b.createdAt || b.date || 0) - new Date(a.createdAt || a.date || 0))
      .reduce((items, txn) => {
        const key = String(txn.recipientAccount);
        if (seen.has(key)) return items;
        seen.add(key);
        items.push({
          id: txn.id || key,
          name: String(txn.recipientName || txn.title || 'Recipient').replace(/^(?:Bank )?transfer to\s*/i, ''),
          accountNumber: key,
          bank: txn.bank || (String(txn.category || '').toLowerCase() === 'external_bank_transfer' ? '' : 'ZannyPay'),
          transferType: String(txn.category || '').toLowerCase() === 'external_bank_transfer' ? 'bank' : 'zanny',
          isFavorite: favoriteAccounts.has(key),
          lastPaidAt: txn.createdAt || txn.date,
        });
        return items;
      }, [])
      .slice(0, 6);
  }, [transactions, beneficiaries]);

  const filteredRecentRecipients = useMemo(() => {
    const text = query.trim().toLowerCase();
    return recentRecipients.filter((item) => {
      const isZanny = item.transferType === 'zanny' || String(item.bank || '').toLowerCase() === 'zannypay';
      const matchesFilter = filter === 'all' || (filter === 'favorites' ? item.isFavorite : filter === 'zanny' ? isZanny : !isZanny);
      const matchesQuery = !text || [item.name, item.accountNumber, item.bank].some((value) => String(value || '').toLowerCase().includes(text));
      return matchesFilter && matchesQuery;
    });
  }, [recentRecipients, filter, query]);

  const savedRecipients = useMemo(() => {
    const normalized = (beneficiaries || []).map((item) => ({
      ...item,
      bank: item.bank || 'ZannyPay',
      accountNumber: item.accountNumber,
    }));
    const text = query.trim().toLowerCase();
    return normalized.filter((item) => {
      const isZanny = String(item.bank).toLowerCase() === 'zannypay';
      const matchesFilter = filter === 'all' || (filter === 'favorites' ? Boolean(item.isFavorite) : filter === 'zanny' ? isZanny : !isZanny);
      const matchesQuery = !text || [item.name, item.accountNumber, item.bank].some((value) => String(value || '').toLowerCase().includes(text));
      return matchesFilter && matchesQuery;
    }).sort((a, b) => Number(Boolean(b.isFavorite)) - Number(Boolean(a.isFavorite)) || String(a.name).localeCompare(String(b.name)));
  }, [beneficiaries, filter, query]);

  const palette = {
    background: theme.background,
    surface: theme.surface,
    surfaceAlt: theme.surfaceAlt,
    text: theme.text,
    muted: theme.textMuted,
    border: theme.border,
    primary: theme.primary,
  };

  const startTransfer = (type, recipient = null) => {
    const params = {
      initialTab: type === 'zanny' ? 'zanny' : 'bank',
      ...(recipient ? {
        prefillAccount: recipient.accountNumber,
        prefillBank: type === 'zanny' ? null : recipient.bank,
        prefillName: recipient.name,
      } : {}),
    };
    navigation.navigate('TransferLegacy', params);
  };

  const renderRecipient = (item, compact = false) => {
    const isZanny = item.transferType === 'zanny' || String(item.bank || '').toLowerCase() === 'zannypay';
    const destinationLabel = item.bank || (item.transferType === 'bank' ? 'Bank transfer' : 'ZannyPay');
    return (
    <TouchableOpacity
      key={String(item.id || item.accountNumber)}
      activeOpacity={0.78}
      style={[styles.recipientRow, compact && styles.compactRecipient, { borderColor: palette.border, backgroundColor: palette.surface }]}
      onPress={() => startTransfer(isZanny ? 'zanny' : 'bank', item)}
      accessibilityRole="button"
      accessibilityLabel={`Transfer to ${item.name}, ${destinationLabel}`}
    >
      <View style={[styles.avatar, { backgroundColor: palette.surfaceAlt }]}>
        <Text style={[styles.avatarText, { color: palette.primary }]}>{initials(item.name)}</Text>
      </View>
      <View style={styles.recipientCopy}>
        <Text numberOfLines={1} style={[styles.recipientName, { color: palette.text }]}>{item.name || 'Recipient'}</Text>
        <Text numberOfLines={1} style={[styles.recipientMeta, { color: palette.muted }]}>
          {destinationLabel} · {item.accountNumber}
        </Text>
      </View>
      {item.isFavorite ? <Ionicons name="star" size={15} color="#F2B84B" /> : null}
      <Ionicons name="chevron-forward" size={17} color={palette.muted} />
    </TouchableOpacity>
    );
  };

  if (screen === 'hub') {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: palette.background }]}>
        <StatusBar barStyle={scheme === 'light' ? 'dark-content' : 'light-content'} />
        <View style={styles.header}>
          <TouchableOpacity onPress={() => setScreen('home')} style={styles.iconButton} accessibilityLabel="Back to transfer home">
            <Ionicons name="arrow-back" size={22} color={palette.text} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: palette.text }]}>Recipients</Text>
          <TouchableOpacity onPress={() => navigation.navigate('Beneficiaries')} style={styles.manageButton} accessibilityRole="button" accessibilityLabel="Manage saved recipients">
            <Text style={[styles.manageButtonText, { color: palette.primary }]}>Manage</Text>
          </TouchableOpacity>
        </View>
        <View style={[styles.searchBox, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Ionicons name="search" size={18} color={palette.muted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search name, account or bank"
            placeholderTextColor={palette.muted}
            style={[styles.searchInput, { color: palette.text }]}
            returnKeyType="search"
            accessibilityLabel="Search saved recipients"
          />
          {query ? <TouchableOpacity onPress={() => setQuery('')}><Ionicons name="close-circle" size={18} color={palette.muted} /></TouchableOpacity> : null}
        </View>
        <View style={styles.filterRow}>
          {FILTERS.map((item) => (
            <TouchableOpacity key={item.key} onPress={() => setFilter(item.key)} style={[styles.filterChip, { borderColor: palette.border, backgroundColor: filter === item.key ? palette.primary : palette.surface }]}>
              <Text style={{ color: filter === item.key ? '#06194A' : palette.muted, fontWeight: '700', fontSize: 12 }}>{item.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <ScrollView contentContainerStyle={styles.hubContent} keyboardShouldPersistTaps="handled">
          <Text style={[styles.sectionTitle, { color: palette.text }]}>Saved recipients</Text>
          {savedRecipients.length ? savedRecipients.map((item) => renderRecipient(item)) : (
            <View style={[styles.emptyCard, { borderColor: palette.border, backgroundColor: palette.surface }]}>
              <Ionicons name="people-outline" size={26} color={palette.primary} />
              <Text style={[styles.emptyTitle, { color: palette.text }]}>{query ? 'No matching recipients' : 'No saved recipients yet'}</Text>
              <Text style={[styles.emptyText, { color: palette.muted }]}>Recipients you save will appear here for quicker transfers.</Text>
            </View>
          )}
          <Text style={[styles.sectionTitle, { color: palette.text, marginTop: 24 }]}>Recent recipients</Text>
          {filteredRecentRecipients.length ? filteredRecentRecipients.map((item) => renderRecipient(item)) : (
            <Text style={[styles.emptyText, { color: palette.muted, marginTop: 8 }]}>{query || filter !== 'all' ? 'No matching recent recipients.' : 'Your recent transfer recipients will appear here.'}</Text>
          )}
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: palette.background }]}>
      <StatusBar barStyle={scheme === 'light' ? 'dark-content' : 'light-content'} />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.iconButton} accessibilityLabel="Close transfers">
          <Ionicons name="arrow-back" size={22} color={palette.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: palette.text }]}>Transfer</Text>
        <TouchableOpacity onPress={() => navigation.navigate('History')} style={styles.iconButton} accessibilityLabel="Transaction history">
          <Ionicons name="receipt-outline" size={21} color={palette.text} />
        </TouchableOpacity>
      </View>
      <ScrollView contentContainerStyle={styles.homeContent} showsVerticalScrollIndicator={false}>
        <View style={[styles.balanceCard, { backgroundColor: '#06194A' }]}>
          <View style={styles.balanceTop}>
            <Text style={styles.balanceLabel}>Available balance</Text>
            <TouchableOpacity onPress={() => toggleBalanceHidden?.()} accessibilityLabel={isBalanceHidden ? 'Show balance' : 'Hide balance'}>
              <Ionicons name={isBalanceHidden ? 'eye-off-outline' : 'eye-outline'} size={19} color="#B8D9F5" />
            </TouchableOpacity>
          </View>
          <Text style={styles.balanceValue}>{isBalanceHidden ? '₦ ••••••' : formatCurrency(balance)}</Text>
          <View style={styles.balanceAccent} />
          <Text style={styles.balanceFoot}>Your money, moving with confidence.</Text>
        </View>

        <Text style={[styles.sectionTitle, { color: palette.text }]}>Where would you like to send?</Text>
        <TouchableOpacity style={[styles.destinationCard, { backgroundColor: palette.surface, borderColor: palette.border }]} onPress={() => startTransfer('bank')} activeOpacity={0.8}>
          <View style={[styles.destinationIcon, { backgroundColor: '#22B8E620' }]}><MaterialCommunityIcons name="bank-transfer-out" size={25} color={palette.primary} /></View>
          <View style={styles.destinationCopy}>
            <Text style={[styles.destinationTitle, { color: palette.text }]}>To Bank</Text>
            <Text style={[styles.destinationSubtitle, { color: palette.muted }]}>Send to any supported Nigerian bank</Text>
          </View>
          <Ionicons name="arrow-forward-circle" size={25} color={palette.primary} />
        </TouchableOpacity>
        <TouchableOpacity style={[styles.destinationCard, { backgroundColor: palette.surface, borderColor: palette.border }]} onPress={() => startTransfer('zanny')} activeOpacity={0.8}>
          <View style={[styles.destinationIcon, { backgroundColor: '#22B8E620' }]}><MaterialCommunityIcons name="account-arrow-right-outline" size={25} color={palette.primary} /></View>
          <View style={styles.destinationCopy}>
            <Text style={[styles.destinationTitle, { color: palette.text }]}>To ZannyPay</Text>
            <Text style={[styles.destinationSubtitle, { color: palette.muted }]}>Instantly send to another ZannyPay user</Text>
          </View>
          <Ionicons name="arrow-forward-circle" size={25} color={palette.primary} />
        </TouchableOpacity>

        <View style={styles.sectionHeadingRow}>
          <Text style={[styles.sectionTitle, { color: palette.text, marginBottom: 0 }]}>Recent recipients</Text>
          <TouchableOpacity onPress={() => { setScreen('hub'); setQuery(''); setFilter('all'); }}>
            <Text style={[styles.viewAll, { color: palette.primary }]}>View all</Text>
          </TouchableOpacity>
        </View>
        {recentRecipients.length ? recentRecipients.slice(0, 3).map((item) => renderRecipient(item, true)) : (
          <View style={[styles.emptyCard, { borderColor: palette.border, backgroundColor: palette.surface }]}>
            <Ionicons name="time-outline" size={23} color={palette.primary} />
            <Text style={[styles.emptyText, { color: palette.muted }]}>Your recent recipients will appear here after your first transfer.</Text>
          </View>
        )}
        <TouchableOpacity style={[styles.hubButton, { borderColor: palette.primary }]} onPress={() => { setScreen('hub'); setQuery(''); setFilter('all'); }}>
          <Ionicons name="people-outline" size={19} color={palette.primary} />
          <Text style={[styles.hubButtonText, { color: palette.primary }]}>Open Smart Recipient Hub</Text>
          <Ionicons name="chevron-forward" size={17} color={palette.primary} />
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { minHeight: 58, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  iconButton: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  manageButton: { minWidth: 64, height: 42, alignItems: 'center', justifyContent: 'center' },
  manageButtonText: { fontSize: 12, fontWeight: '800' },
  headerTitle: { fontSize: 18, fontWeight: '800', letterSpacing: 0.1 },
  homeContent: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 36 },
  balanceCard: { minHeight: 142, borderRadius: 22, padding: 20, marginBottom: 28, overflow: 'hidden' },
  balanceTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  balanceLabel: { color: '#B8D9F5', fontSize: 12, fontWeight: '600' },
  balanceValue: { color: '#FFFFFF', fontSize: 29, fontWeight: '800', marginTop: 9, letterSpacing: 0.2 },
  balanceAccent: { position: 'absolute', width: 170, height: 170, borderRadius: 85, borderWidth: 26, borderColor: '#22B8E625', right: -65, top: 40 },
  balanceFoot: { color: '#B8D9F5', fontSize: 11, marginTop: 7 },
  sectionTitle: { fontSize: 16, fontWeight: '800', marginBottom: 13 },
  destinationCard: { minHeight: 82, borderRadius: 18, borderWidth: 1, padding: 14, flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  destinationIcon: { width: 48, height: 48, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  destinationCopy: { flex: 1, marginHorizontal: 13 },
  destinationTitle: { fontSize: 15, fontWeight: '800' },
  destinationSubtitle: { fontSize: 11, marginTop: 4 },
  sectionHeadingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 18, marginBottom: 13 },
  viewAll: { fontSize: 12, fontWeight: '800' },
  recipientRow: { minHeight: 72, borderRadius: 16, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', marginBottom: 9 },
  compactRecipient: { minHeight: 64 },
  avatar: { width: 42, height: 42, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 13, fontWeight: '900' },
  recipientCopy: { flex: 1, marginHorizontal: 11 },
  recipientName: { fontSize: 13, fontWeight: '800' },
  recipientMeta: { fontSize: 10, marginTop: 4 },
  searchBox: { height: 48, borderRadius: 14, borderWidth: 1, marginHorizontal: 20, marginTop: 8, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', gap: 9 },
  searchInput: { flex: 1, fontSize: 13, paddingVertical: 0 },
  filterRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 20, paddingVertical: 15 },
  filterChip: { borderRadius: 20, borderWidth: 1, paddingHorizontal: 15, paddingVertical: 8 },
  hubContent: { paddingHorizontal: 20, paddingBottom: 32 },
  emptyCard: { minHeight: 118, borderRadius: 16, borderWidth: 1, padding: 18, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  emptyTitle: { fontSize: 14, fontWeight: '800', marginTop: 9 },
  emptyText: { fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 7 },
  hubButton: { minHeight: 50, borderWidth: 1, borderRadius: 15, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 13 },
  hubButtonText: { flex: 1, fontSize: 12, fontWeight: '800' },
});
