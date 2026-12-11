import React, { useCallback } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatCurrency } from '../utils/format';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'backspace'];

export default function TransferAmountKeypad({ amount, onChange, theme, disabled = false }) {
  const update = useCallback((key) => {
    if (disabled) return;
    const current = String(amount || '');
    if (key === 'backspace') {
      onChange(current.slice(0, -1));
      return;
    }
    if (key === '.') {
      if (!current || current.includes('.')) return;
      onChange(`${current}.`);
      return;
    }
    const next = current === '0' ? key : `${current}${key}`;
    const [whole, fraction] = next.split('.');
    if (whole.length > 8 || (fraction && fraction.length > 2)) return;
    if (Number(next) > 10000000) return;
    onChange(next);
  }, [amount, disabled, onChange]);

  const display = amount ? formatCurrency(Number(amount)) : formatCurrency(0);

  return (
    <View style={[styles.container, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <View style={styles.display}>
        <Text style={[styles.caption, { color: theme.textMuted }]}>Transfer amount</Text>
        <Text
          accessibilityLabel={`Transfer amount ${display}`}
          style={[styles.amount, { color: theme.text }]}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {display}
        </Text>
      </View>
      <View style={styles.grid}>
        {KEYS.map((key) => (
          <TouchableOpacity
            key={key}
            accessibilityRole="button"
            accessibilityLabel={key === 'backspace' ? 'Delete last digit' : key === '.' ? 'Decimal point' : `Enter ${key}`}
            disabled={disabled || (key === '.' && (!amount || String(amount).includes('.')))}
            onPress={() => update(key)}
            style={[
              styles.key,
              { backgroundColor: theme.surfaceAlt, opacity: disabled || (key === '.' && (!amount || String(amount).includes('.'))) ? 0.45 : 1 },
            ]}
          >
            {key === 'backspace'
              ? <Ionicons name="backspace-outline" size={23} color={theme.text} />
              : <Text style={[styles.keyText, { color: theme.text }]}>{key}</Text>}
          </TouchableOpacity>
        ))}
      </View>
      <Text style={[styles.helper, { color: theme.textMuted }]}>Enter an amount in naira. Up to 2 decimal places.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { borderWidth: 1, borderRadius: 18, padding: 14, marginTop: 4 },
  display: { minHeight: 82, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  caption: { fontSize: 11, fontWeight: '700', letterSpacing: 0.4 },
  amount: { fontSize: 30, fontWeight: '900', marginTop: 7, letterSpacing: 0.2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8, marginTop: 10 },
  key: { width: '31.5%', minHeight: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  keyText: { fontSize: 19, fontWeight: '700' },
  helper: { textAlign: 'center', fontSize: 10, marginTop: 10 },
});
