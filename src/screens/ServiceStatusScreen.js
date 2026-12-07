import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  SafeAreaView,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { apiGet } from '../services/apiClient';

function statusMeta(status) {
  if (status === 'operational') return { label: 'ACTIVE', color: '#168A62', background: '#E7F7EF' };
  if (status === 'degraded') return { label: 'SLOW', color: '#A66A00', background: '#FFF4DF' };
  return { label: 'UNAVAILABLE', color: '#B42318', background: '#FDECEC' };
}

export default function ServiceStatusScreen({ navigation }) {
  const { theme } = useTheme();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadStatus = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await apiGet('/wallet/bank-network-status');
      setData(result);
    } catch (err) {
      setData(null);
      setError(err?.message || 'Could not check the bank provider network.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const meta = statusMeta(data?.status);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.background }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 16 }}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={{ padding: 6, marginRight: 12 }}>
          <Ionicons name="arrow-back" size={23} color={theme.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={{ color: theme.text, fontSize: 20, fontWeight: '700' }}>Bank network status</Text>
          <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 3 }}>External bank transfer connectivity</Text>
        </View>
        <TouchableOpacity onPress={() => void loadStatus()} disabled={loading} style={{ padding: 8 }}>
          <Ionicons name="refresh" size={21} color={loading ? theme.textMuted : theme.primary} />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 4, paddingBottom: 40 }}>
        <View style={{ backgroundColor: theme.surface, borderRadius: 20, padding: 20, borderWidth: 1, borderColor: theme.border }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ width: 42, height: 42, borderRadius: 13, backgroundColor: theme.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="business-outline" size={22} color={theme.primary} />
              </View>
              <View style={{ marginLeft: 12 }}>
                <Text style={{ color: theme.text, fontWeight: '700', fontSize: 15 }}>Paystack bank directory</Text>
                <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 3 }}>Provider connectivity probe</Text>
              </View>
            </View>
            <View style={{ backgroundColor: meta.background, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 6 }}>
              <Text style={{ color: meta.color, fontSize: 10, fontWeight: '800' }}>{loading && !data ? 'CHECKING' : data ? meta.label : 'UNKNOWN'}</Text>
            </View>
          </View>

          {loading && !data ? (
            <View style={{ alignItems: 'center', paddingVertical: 30 }}>
              <ActivityIndicator color={theme.primary} />
              <Text style={{ color: theme.textMuted, marginTop: 12 }}>Checking provider connectivity…</Text>
            </View>
          ) : error ? (
            <View style={{ marginTop: 18 }}>
              <Text style={{ color: '#B42318', fontSize: 13, lineHeight: 20 }}>{error}</Text>
              <TouchableOpacity onPress={() => void loadStatus()} style={{ marginTop: 12, alignSelf: 'flex-start' }}>
                <Text style={{ color: theme.primary, fontWeight: '700' }}>Try again</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              <Text style={{ color: theme.textMuted, fontSize: 13, lineHeight: 20, marginTop: 18 }}>{data?.message}</Text>
              {data?.latencyMs != null ? (
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 18, paddingTop: 15, borderTopWidth: 1, borderTopColor: theme.border }}>
                  <View>
                    <Text style={{ color: theme.textMuted, fontSize: 11 }}>Response time</Text>
                    <Text style={{ color: theme.text, fontSize: 18, fontWeight: '800', marginTop: 4 }}>{data.latencyMs} ms</Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={{ color: theme.textMuted, fontSize: 11 }}>Last checked</Text>
                    <Text style={{ color: theme.text, fontSize: 13, fontWeight: '700', marginTop: 7 }}>{new Date(data.checkedAt).toLocaleTimeString()}</Text>
                  </View>
                </View>
              ) : null}
            </>
          )}
        </View>

        <View style={{ backgroundColor: theme.surfaceAlt, borderRadius: 16, padding: 16, marginTop: 16 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
            <Ionicons name="information-circle-outline" size={19} color={theme.primary} />
            <Text style={{ color: theme.text, fontWeight: '700', marginLeft: 8 }}>What this status means</Text>
          </View>
          <Text style={{ color: theme.textMuted, lineHeight: 20, fontSize: 13 }}>
            This check confirms whether ZannyPay can reach Paystack’s bank-directory API and measures its response time. It does not independently ping every Nigerian bank’s core banking network. Individual-bank availability is confirmed during account resolution and transfer processing.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
