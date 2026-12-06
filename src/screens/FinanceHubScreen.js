import React from 'react';
import { View, Text, StyleSheet, SafeAreaView, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useWallet } from '../context/WalletContext';
import { formatCurrency } from '../utils/format';
import PressableScale from '../components/PressableScale';

const GROUPS = [
  {
    title: 'Move money',
    items: [
      { route: 'Transfer', title: 'Bank transfer', description: 'Send money to a bank', icon: 'swap-horizontal' },
      { route: 'Airtime', title: 'Airtime & data', description: 'Top up any network', icon: 'phone-portrait-outline' },
      { route: 'Bills', title: 'Pay bills', description: 'Electricity, TV and more', icon: 'receipt-outline' },
      { route: 'QRPay', title: 'Scan & pay', description: 'Pay with a ZannyPay QR', icon: 'qr-code-outline' },
    ],
  },
  {
    title: 'Manage & track',
    items: [
      { route: 'History', title: 'Transactions', description: 'Review recent activity', icon: 'time-outline' },
      { route: 'Statement', title: 'Statements', description: 'Create an account statement', icon: 'document-text-outline' },
      { route: 'RecurringTransfers', title: 'Scheduled transfers', description: 'Manage recurring payments', icon: 'calendar-outline' },
      { route: 'Beneficiaries', title: 'Recipients', description: 'Manage saved recipients', icon: 'people-outline' },
    ],
  },
  {
    title: 'Credit & planning',
    items: [
      { route: 'Loans', title: 'Flexi Credit', description: 'View eligibility and repayments', icon: 'cash-outline' },
      { route: 'Budget', title: 'Budgets', description: 'Track your spending plans', icon: 'pie-chart-outline' },
      { route: 'InvoicesList', title: 'Invoices', description: 'Manage business invoices', icon: 'document-attach-outline' },
    ],
  },
];

export default function FinanceHubScreen({ navigation }) {
  const { theme } = useTheme();
  const { balance, isBalanceHidden, toggleBalanceHidden, loan } = useWallet();

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        <View style={styles.header}>
          <Text style={[styles.eyebrow, { color: theme.primary }]}>ZANNYPAY FINANCE</Text>
          <Text style={[styles.title, { color: theme.text }]}>Your money, in motion.</Text>
          <Text style={[styles.subtitle, { color: theme.textMuted }]}>
            Payments, records and financial tools in one place.
          </Text>
        </View>

        <View style={[styles.balanceCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={styles.balanceTop}>
            <View style={styles.balanceCopy}>
              <Text style={[styles.balanceLabel, { color: theme.textMuted }]}>Available wallet balance</Text>
              <Text style={[styles.balanceValue, { color: theme.text }]}>
                {isBalanceHidden ? '••••••••' : formatCurrency(balance)}
              </Text>
            </View>
            <PressableScale
              onPress={toggleBalanceHidden}
              accessibilityRole="button"
              accessibilityLabel={isBalanceHidden ? 'Show wallet balance' : 'Hide wallet balance'}
              style={[styles.eyeButton, { backgroundColor: theme.surfaceAlt }]}
            >
              <Ionicons
                name={isBalanceHidden ? 'eye-off-outline' : 'eye-outline'}
                size={19}
                color={theme.textMuted}
              />
            </PressableScale>
          </View>
          <View style={[styles.balanceFooter, { borderTopColor: theme.border }]}>
            <View style={styles.balanceHint}>
              <Ionicons name="shield-checkmark-outline" size={15} color={theme.success} />
              <Text style={[styles.balanceHintText, { color: theme.textMuted }]}>
                Protected by your ZannyPay wallet
              </Text>
            </View>
            {loan && !loan.repaid && (
              <PressableScale
                onPress={() => navigation.navigate('Loans')}
                style={styles.loanLink}
                accessibilityRole="button"
              >
                <Text style={[styles.loanLinkText, { color: theme.primary }]}>View credit</Text>
                <Ionicons name="arrow-forward" size={14} color={theme.primary} />
              </PressableScale>
            )}
          </View>
        </View>

        {GROUPS.map((group) => (
          <View key={group.title} style={styles.group}>
            <Text style={[styles.groupTitle, { color: theme.text }]}>{group.title}</Text>
            <View style={styles.grid}>
              {group.items.map((item) => (
                <View key={item.route} style={styles.cardSlot}>
                  <PressableScale
                    onPress={() => navigation.navigate(item.route)}
                    style={[styles.actionCard, { backgroundColor: theme.surface, borderColor: theme.border }]}
                    accessibilityRole="button"
                    accessibilityLabel={`${item.title}. ${item.description}`}
                  >
                    <View style={[styles.iconWrap, { backgroundColor: theme.surfaceAlt }]}>
                      <Ionicons name={item.icon} size={21} color={theme.primary} />
                    </View>
                    <Text style={[styles.actionTitle, { color: theme.text }]} numberOfLines={2}>
                      {item.title}
                    </Text>
                    <Text style={[styles.actionDescription, { color: theme.textMuted }]} numberOfLines={2}>
                      {item.description}
                    </Text>
                    <Ionicons
                      name="chevron-forward"
                      size={16}
                      color={theme.textMuted}
                      style={styles.chevron}
                    />
                  </PressableScale>
                </View>
              ))}
            </View>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 36 },
  header: { marginBottom: 22 },
  eyebrow: { fontSize: 10, fontWeight: '800', letterSpacing: 1.5, marginBottom: 8 },
  title: { fontSize: 26, lineHeight: 32, fontWeight: '800', letterSpacing: -0.65 },
  subtitle: { fontSize: 13, lineHeight: 19, marginTop: 6, maxWidth: 310 },
  balanceCard: {
    borderWidth: 1,
    borderRadius: 22,
    padding: 18,
    marginBottom: 28,
  },
  balanceTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  balanceCopy: { flex: 1, minWidth: 0 },
  balanceLabel: { fontSize: 12, fontWeight: '600' },
  balanceValue: { fontSize: 26, lineHeight: 32, fontWeight: '800', marginTop: 7, fontVariant: ['tabular-nums'] },
  eyeButton: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', marginLeft: 12 },
  balanceFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 16,
    paddingTop: 13,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  balanceHint: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  balanceHintText: { fontSize: 11, lineHeight: 16 },
  loanLink: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  loanLinkText: { fontSize: 12, fontWeight: '700' },
  group: { marginBottom: 26 },
  groupTitle: { fontSize: 16, lineHeight: 21, fontWeight: '800', marginBottom: 13, letterSpacing: -0.2 },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
  },
  // The wrapper owns the grid width. PressableScale animates an inner view,
  // so assigning percentage width only to its child can collapse the outer
  // Pressable on narrow screens.
  cardSlot: { width: '48%' },
  actionCard: {
    width: '100%',
    minHeight: 148,
    borderWidth: 1,
    borderRadius: 18,
    padding: 14,
    position: 'relative',
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  actionTitle: { fontSize: 13, lineHeight: 18, fontWeight: '800', paddingRight: 18 },
  actionDescription: { fontSize: 11, lineHeight: 16, marginTop: 5, paddingRight: 8 },
  chevron: { position: 'absolute', right: 11, top: 15 },
});
