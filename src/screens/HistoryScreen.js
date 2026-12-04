import React, { useState, useMemo } from 'react';
import { View, Text, TextInput, StyleSheet, SafeAreaView, SectionList, TouchableOpacity, RefreshControl, Modal, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useWallet } from '../context/WalletContext';
import { formatCurrency } from '../utils/format';
import TransactionRow from '../components/TransactionRow';
import { summarizeTransactionFlow } from '../utils/transactionStatus';
import { filterTransactions, groupTransactionsByMonth } from '../utils/transactionHistory';

const CATEGORY_FILTERS = ['All Categories', 'Transfers', 'Bills & Utilities', 'Savings', 'Flexi Credit', 'Funding', 'Invoices'];

export default function HistoryScreen({ navigation }) {
  const { theme } = useTheme();
  const { transactions, syncWallet } = useWallet();
  const [flowFilter, setFlowFilter] = useState('all'); // 'all' | 'credit' | 'debit'
  const [categoryFilter, setCategoryFilter] = useState('All Categories');
  const [categoryModalVisible, setCategoryModalVisible] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [dateRange, setDateRange] = useState('all');

  const filtered = useMemo(() => filterTransactions(transactions, {
    flowFilter,
    categoryFilter,
    searchQuery,
    dateRange,
  }), [transactions, flowFilter, categoryFilter, searchQuery, dateRange]);

  // Group by month using the same pure, tested ordering used by exports.
  const sections = useMemo(() => groupTransactionsByMonth(filtered), [filtered]);

  const totals = useMemo(() => summarizeTransactionFlow(filtered), [filtered]);
  const hasActiveFilters = Boolean(searchQuery.trim()) || dateRange !== 'all' || flowFilter !== 'all' || categoryFilter !== 'All Categories';

  // History lives inside the bottom-tab navigator. Route receipt opens
  // directly through the parent stack instead of relying on action bubbling.
  const openReceipt = (txn) => {
    const parentNavigation = navigation.getParent();
    const parentRoutes = parentNavigation?.getState?.().routeNames || [];
    const receiptNavigation = parentRoutes.includes('TransactionDetail')
      ? parentNavigation
      : navigation;
    receiptNavigation.navigate('TransactionDetail', { txn });
  };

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

      <View style={styles.summaryCards}>
        <View style={[styles.summaryCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={styles.summaryTop}>
            <View style={[styles.summaryIcon, { backgroundColor: theme.surfaceAlt }]}>
              <Ionicons name="arrow-down-circle-outline" size={17} color={theme.success} />
            </View>
            <Text style={[styles.summaryLabel, { color: theme.textMuted }]}>Money in</Text>
          </View>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.62} style={[styles.summaryValue, { color: theme.text }]}>{formatCurrency(totals.in)}</Text>
        </View>
        <View style={[styles.summaryCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={styles.summaryTop}>
            <View style={[styles.summaryIcon, { backgroundColor: theme.surfaceAlt }]}>
              <Ionicons name="arrow-up-circle-outline" size={17} color={theme.danger} />
            </View>
            <Text style={[styles.summaryLabel, { color: theme.textMuted }]}>Money out</Text>
          </View>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.62} style={[styles.summaryValue, { color: theme.text }]}>{formatCurrency(totals.out)}</Text>
        </View>
        <View style={[styles.summaryCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={styles.summaryTop}>
            <View style={[styles.summaryIcon, { backgroundColor: theme.surfaceAlt }]}>
              <Ionicons name="time-outline" size={17} color={theme.warning} />
            </View>
            <Text numberOfLines={1} style={[styles.summaryLabel, { color: theme.textMuted }]}>Pending · {totals.pendingCount}</Text>
          </View>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.62} style={[styles.summaryValue, { color: theme.text }]}>{formatCurrency(totals.pending)}</Text>
        </View>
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
      <ScrollView horizontal style={styles.rangeScroll} showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rangeContainer}>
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
        renderItem={({ item }) => <TransactionRow txn={item} onPress={() => openReceipt(item)} />}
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
            {hasActiveFilters && (
              <TouchableOpacity
                onPress={() => {
                  setSearchQuery('');
                  setDateRange('all');
                  setFlowFilter('all');
                  setCategoryFilter('All Categories');
                }}
                style={[styles.clearFiltersButton, { backgroundColor: theme.surface, borderColor: theme.border }]}
                accessibilityRole="button"
              >
                <Text style={[styles.clearFiltersText, { color: theme.primary }]}>Clear filters</Text>
              </TouchableOpacity>
            )}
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
  summaryCards: { flexDirection: 'row', flexWrap: 'nowrap', paddingHorizontal: 20, marginBottom: 14, gap: 8 },
  summaryCard: { flex: 1, minWidth: 0, borderWidth: 1, borderRadius: 15, padding: 9 },
  summaryTop: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 9 },
  summaryIcon: { width: 27, height: 27, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  summaryLabel: { flexShrink: 1, fontSize: 10, fontWeight: '700' },
  summaryValue: { flexShrink: 1, fontSize: 13, fontWeight: '800', letterSpacing: -0.2 },
  searchContainer: { minHeight: 48, marginHorizontal: 20, marginBottom: 12, paddingHorizontal: 14, borderWidth: 1, borderRadius: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  searchInput: { flex: 1, minWidth: 0, fontSize: 13, paddingVertical: 10 },
  rangeScroll: { height: 48, flexGrow: 0, flexShrink: 0, marginBottom: 8 },
  rangeContainer: { paddingHorizontal: 20, alignItems: 'center', gap: 8 },
  rangePill: { borderWidth: 1, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8 },
  rangeText: { fontSize: 11, fontWeight: '700' },
  filterContainer: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', paddingHorizontal: 20, marginBottom: 16, gap: 8 },
  filterPill: { minHeight: 42, flexShrink: 1, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 24, flexDirection: 'row', alignItems: 'center' },
  categoryPill: { flex: 1, minWidth: 112 },
  filterText: { fontSize: 13, fontWeight: '700' },
  listContent: { paddingHorizontal: 20, paddingBottom: 40, flexGrow: 1 },
  sectionHeader: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', paddingVertical: 10, letterSpacing: 0.5 },
  emptyStateContainer: { alignItems: 'center', marginTop: 80, paddingHorizontal: 40 },
  emptyIconWrap: { width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center', marginBottom: 20 },
  emptyTitle: { fontSize: 18, fontWeight: '800', marginBottom: 10 },
  emptySub: { fontSize: 14, textAlign: 'center', lineHeight: 22 },
  clearFiltersButton: { marginTop: 16, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 12, borderWidth: 1 },
  clearFiltersText: { fontSize: 12, fontWeight: '800' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  modalContent: { height: '75%', borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: 'hidden' },
  modalHeaderClose: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, borderBottomWidth: 1 },
  modalHeaderTitle: { fontSize: 16, fontWeight: '700' },
  dropdownRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 16, borderBottomWidth: 1 },
  dropdownRowText: { fontSize: 15, fontWeight: '500' },
});
