import React, { useState, useMemo } from 'react';
import { View, Text, TextInput, StyleSheet, SafeAreaView, SectionList, TouchableOpacity, RefreshControl, Modal, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useWallet } from '../context/WalletContext';
import { formatCurrency } from '../utils/format';
import TransactionRow from '../components/TransactionRow';
import { summarizeTransactionFlow } from '../utils/transactionStatus';

const CATEGORY_FILTERS = ['All Categories', 'Transfers', 'Bills & Utilities', 'Savings', 'Flexi Credit', 'Funding', 'Invoices'];

function matchesCategory(txn, filterLabel) {
  if (filterLabel === 'All Categories') return true;
  const cat = (txn.category || '').toLowerCase();
  if (filterLabel === 'Transfers') return cat === 'transfer';
  if (filterLabel === 'Savings') return cat === 'savings';
  if (filterLabel === 'Flexi Credit') return cat === 'flexi credit';
  if (filterLabel === 'Invoices') return cat === 'invoices';
  if (filterLabel === 'Funding') return cat === 'funding' || cat === 'wallet funding';
  if (filterLabel === 'Bills & Utilities') {
    return !['transfer', 'savings', 'flexi credit', 'invoices', 'funding', 'wallet funding'].includes(cat);
  }
  return true;
}

export default function HistoryScreen({ navigation }) {
  const { theme } = useTheme();
  const { transactions, syncWallet } = useWallet();
  const [flowFilter, setFlowFilter] = useState('all'); // 'all' | 'credit' | 'debit'
  const [categoryFilter, setCategoryFilter] = useState('All Categories');
  const [categoryModalVisible, setCategoryModalVisible] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [dateRange, setDateRange] = useState('all');

  const filtered = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const cutoff = dateRange === 'all'
      ? null
      : Date.now() - ({ '7d': 7, '30d': 30, '90d': 90 }[dateRange] || 0) * 24 * 60 * 60 * 1000;

    return (transactions || []).filter((txn) => {
      if (flowFilter !== 'all' && txn.type !== flowFilter) return false;
      if (!matchesCategory(txn, categoryFilter)) return false;
      if (cutoff !== null) {
        const timestamp = new Date(txn.createdAt || txn.date || '').getTime();
        if (!Number.isFinite(timestamp) || timestamp < cutoff) return false;
      }
      if (!query) return true;
      const searchable = [
        txn.title, txn.subtitle, txn.category, txn.reference, txn.id,
        txn.recipientName, txn.recipientBank, txn.recipientAccount,
        txn.providerServiceId, txn.providerRequestId, txn.providerTransactionId,
      ].filter(Boolean).join(' ').toLowerCase();
      return searchable.includes(query);
    });
  }, [transactions, flowFilter, categoryFilter, searchQuery, dateRange]);

  // Group by "Month Year" for a SectionList, newest month first.
  const sections = useMemo(() => {
    const groups = new Map();
    const sorted = [...filtered].sort((a, b) => {
      const aTime = new Date(a.createdAt || a.date || 0).getTime();
      const bTime = new Date(b.createdAt || b.date || 0).getTime();
      return (Number.isFinite(bTime) ? bTime : 0) - (Number.isFinite(aTime) ? aTime : 0);
    });
    sorted.forEach((txn) => {
      const timestamp = new Date(txn.createdAt || txn.date || '').getTime();
      const key = Number.isFinite(timestamp) && timestamp > 0
        ? new Date(timestamp).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
        : 'Date unavailable';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(txn);
    });
    return Array.from(groups, ([title, data]) => ({ title, data }));
  }, [filtered]);

  const totals = useMemo(() => summarizeTransactionFlow(filtered), [filtered]);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await syncWallet();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: theme.text }]}>Transaction History</Text>
        <View style={styles.backBtn} />
      </View>

      <View style={styles.flowMetrics}>
        <Text style={[styles.metricsLabel, { color: theme.textMuted }]}>
          In <Text style={[styles.metricsValue, { color: theme.success }]}>{formatCurrency(totals.in)}</Text>
        </Text>
        <Text style={[styles.metricsLabel, { color: theme.textMuted, marginLeft: 14 }]}>
          Out <Text style={[styles.metricsValue, { color: theme.danger }]}>{formatCurrency(totals.out)}</Text>
        </Text>
        <Text style={[styles.metricsLabel, { color: theme.textMuted, marginLeft: 14 }]}>
          Pending ({totals.pendingCount}) <Text style={[styles.metricsValue, { color: theme.warning }]}>{formatCurrency(totals.pending)}</Text>
        </Text>
      </View>

      <View style={[styles.searchContainer, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <Ionicons name="search-outline" size={18} color={theme.textMuted} />
        <TextInput
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search name, bank, reference or service"
          placeholderTextColor={theme.textMuted}
          returnKeyType="search"
          autoCapitalize="none"
          style={[styles.searchInput, { color: theme.text }]}
          accessibilityLabel="Search transactions"
        />
        {!!searchQuery && (
          <TouchableOpacity onPress={() => setSearchQuery('')} accessibilityRole="button" accessibilityLabel="Clear search">
            <Ionicons name="close-circle" size={18} color={theme.textMuted} />
          </TouchableOpacity>
        )}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rangeContainer}>
        {[['all', 'All time'], ['7d', '7 days'], ['30d', '30 days'], ['90d', '90 days']].map(([value, label]) => (
          <TouchableOpacity
            key={value}
            onPress={() => setDateRange(value)}
            style={[styles.rangePill, { backgroundColor: dateRange === value ? theme.primary : theme.surface, borderColor: dateRange === value ? theme.primary : theme.border }]}
            accessibilityRole="button"
            accessibilityState={{ selected: dateRange === value }}
          >
            <Text style={[styles.rangeText, { color: dateRange === value ? '#FFFFFF' : theme.textMuted }]}>{label}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
      <View style={styles.filterContainer}>
        {['all', 'credit', 'debit'].map((f) => (
          <TouchableOpacity
            key={f}
            style={[styles.filterPill, { backgroundColor: flowFilter === f ? theme.primary : theme.surface }]}
            onPress={() => setFlowFilter(f)}
          >
            <Text style={[styles.filterText, { color: flowFilter === f ? '#FFF' : theme.textMuted }]}>
              {f === 'all' ? 'All' : f === 'credit' ? 'Money In' : 'Money Out'}
            </Text>
          </TouchableOpacity>
        ))}
        <TouchableOpacity
          style={[styles.filterPill, styles.categoryPill, { backgroundColor: theme.surface }]}
          onPress={() => setCategoryModalVisible(true)}
        >
          <Text style={[styles.filterText, { color: theme.textMuted }]} numberOfLines={1}>{categoryFilter}</Text>
          <Ionicons name="funnel-outline" size={13} color={theme.textMuted} style={{ marginLeft: 4 }} />
        </TouchableOpacity>
      </View>

      <SectionList
        sections={sections}
        keyExtractor={(item) => String(item.id || item.reference || item.createdAt || item.date)}
        contentContainerStyle={[styles.listContent, { flexGrow: 1 }]}
        renderItem={({ item }) => <TransactionRow txn={item} />}
        renderSectionHeader={({ section: { title } }) => (
          <Text style={[styles.sectionHeader, { color: theme.textMuted, backgroundColor: theme.background }]}>{title}</Text>
        )}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />}
        ListEmptyComponent={
          <View style={styles.emptyStateContainer}>
            <View style={[styles.emptyIconWrap, { backgroundColor: theme.surface }]}>
              <Ionicons name="receipt-outline" size={32} color={theme.primary} />
            </View>
            <Text style={[styles.emptyTitle, { color: theme.text }]}>No Records Found</Text>
            <Text style={[styles.emptySub, { color: theme.textMuted }]}>Nothing matches these filters yet.</Text>
          </View>
        }
      />

      <Modal visible={categoryModalVisible} animationType="slide" transparent onRequestClose={() => setCategoryModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: theme.surface }]}>
            <View style={[styles.modalHeaderClose, { borderBottomColor: theme.border }]}>
              <Text style={[styles.modalHeaderTitle, { color: theme.text }]}>Filter by Category</Text>
              <TouchableOpacity onPress={() => setCategoryModalVisible(false)}>
                <Ionicons name="close" size={24} color={theme.text} />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ padding: 16 }}>
              {CATEGORY_FILTERS.map((cat) => (
                <TouchableOpacity
                  key={cat}
                  style={[styles.dropdownRow, { borderBottomColor: theme.border }]}
                  onPress={() => {
                    setCategoryFilter(cat);
                    setCategoryModalVisible(false);
                  }}
                >
                  <Text style={[styles.dropdownRowText, { color: theme.text }, categoryFilter === cat && { color: theme.primary, fontWeight: '700' }]}>{cat}</Text>
                  {categoryFilter === cat && <Ionicons name="checkmark" size={18} color={theme.primary} />}
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingTop: 20 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, marginBottom: 10 },
  backBtn: { width: 40, height: 40, justifyContent: 'center', alignItems: 'center', borderRadius: 20 },
  title: { fontSize: 20, fontWeight: '800' },
  flowMetrics: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 20, marginBottom: 14, rowGap: 6 },
  metricsLabel: { fontSize: 12 },
  metricsValue: { fontWeight: '700' },
  searchContainer: { minHeight: 48, marginHorizontal: 20, marginBottom: 12, paddingHorizontal: 14, borderWidth: 1, borderRadius: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  searchInput: { flex: 1, minWidth: 0, fontSize: 13, paddingVertical: 10 },
  rangeContainer: { paddingHorizontal: 20, paddingBottom: 14, gap: 8 },
  rangePill: { borderWidth: 1, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8 },
  rangeText: { fontSize: 11, fontWeight: '700' },
  filterContainer: { flexDirection: 'row', paddingHorizontal: 20, marginBottom: 16, gap: 10 },
  filterPill: { paddingVertical: 10, paddingHorizontal: 16, borderRadius: 24, flexDirection: 'row', alignItems: 'center' },
  categoryPill: { flex: 1 },
  filterText: { fontSize: 13, fontWeight: '700' },
  listContent: { paddingHorizontal: 20, paddingBottom: 40, flexGrow: 1 },
  sectionHeader: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', paddingVertical: 10, letterSpacing: 0.5 },
  emptyStateContainer: { alignItems: 'center', marginTop: 80, paddingHorizontal: 40 },
  emptyIconWrap: { width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center', marginBottom: 20 },
  emptyTitle: { fontSize: 18, fontWeight: '800', marginBottom: 10 },
  emptySub: { fontSize: 14, textAlign: 'center', lineHeight: 22 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  modalContent: { height: '75%', borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: 'hidden' },
  modalHeaderClose: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, borderBottomWidth: 1 },
  modalHeaderTitle: { fontSize: 16, fontWeight: '700' },
  dropdownRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 16, borderBottomWidth: 1 },
  dropdownRowText: { fontSize: 15, fontWeight: '500' },
});
