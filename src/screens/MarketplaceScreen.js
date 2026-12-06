import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text,
  TouchableOpacity, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { apiGet } from '../services/apiClient';
import CampaignSlot from '../experiences/components/CampaignSlot';
import FloatingCampaignOverlay from '../experiences/components/FloatingCampaignOverlay';
import CampaignCard from '../experiences/components/CampaignCard';
import { trackCampaignInteraction } from '../experiences/campaignService';

export default function MarketplaceScreen({ navigation }) {
  const { theme } = useTheme();
  const [merchants, setMerchants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const rows = await apiGet('/campaigns/merchants/approved');
      setMerchants(Array.isArray(rows) ? rows : []);
    } catch (cause) {
      setError(cause?.message || 'Merchant discovery is temporarily unavailable.');
      setMerchants([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    setLoading(true);
    load().catch(() => {});
  }, [load]));

  const track = useCallback((id, type) => {
    void trackCampaignInteraction(id, type, 'MARKETPLACE/BUSINESS');
  }, []);

  const refresh = () => {
    setRefreshing(true);
    load().catch(() => {});
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={styles.header}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Go back" onPress={() => navigation.goBack()} style={styles.back}>
          <Ionicons name="arrow-back" size={23} color={theme.text}/>
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: theme.text }]}>Marketplace</Text>
          <Text style={[styles.subtitle, { color: theme.textMuted }]}>Discover approved ZannyPay businesses</Text>
        </View>
        <View style={[styles.headerIcon, { backgroundColor: theme.surface }]}><Ionicons name="storefront-outline" size={20} color={theme.primary}/></View>
      </View>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={theme.primary}/>}
      >
        <CampaignSlot pageKey="MORE" slotKey="MORE_DISCOVERY"/>
        <CampaignSlot pageKey="BUSINESS_DISCOVERY" slotKey="BUSINESS_FEATURED"/>
        <CampaignSlot pageKey="BUSINESS_DISCOVERY" slotKey="BUSINESS_INLINE"/>
        <View style={[styles.intro, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Text style={[styles.introTitle, { color: theme.text }]}>Discover more with ZannyPay</Text>
          <Text style={[styles.introText, { color: theme.textMuted }]}>Explore offers and updates from ZannyPay and approved businesses. Orders and in-app checkout are not available in this release.</Text>
        </View>
        {loading ? <View style={styles.center}><ActivityIndicator color={theme.primary}/><Text style={{ color: theme.textMuted, marginTop: 10 }}>Loading approved businesses…</Text></View> : null}
        {!loading && error ? (
          <View style={[styles.empty, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Ionicons name="cloud-offline-outline" size={28} color={theme.textMuted}/>
            <Text style={[styles.emptyTitle, { color: theme.text }]}>Discovery is unavailable</Text>
            <Text style={[styles.emptyText, { color: theme.textMuted }]}>{error}</Text>
            <TouchableOpacity onPress={refresh} style={styles.retry}><Text style={styles.retryText}>Try again</Text></TouchableOpacity>
          </View>
        ) : null}
        {!loading && !error && merchants.length === 0 ? (
          <View style={[styles.empty, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Ionicons name="storefront-outline" size={30} color={theme.primary}/>
            <Text style={[styles.emptyTitle, { color: theme.text }]}>More businesses coming soon</Text>
            <Text style={[styles.emptyText, { color: theme.textMuted }]}>Approved merchant campaigns and offers will appear here when available.</Text>
          </View>
        ) : null}
        {merchants.map((merchant) => (
          <View key={merchant.id} style={[styles.merchant, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={styles.merchantHeader}>
              <View style={[styles.merchantIcon, { backgroundColor: theme.surfaceAlt }]}><Ionicons name="storefront" size={19} color={theme.primary}/></View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.merchantName, { color: theme.text }]}>{merchant.businessName}</Text>
                <View style={styles.verified}><Ionicons name="checkmark-circle" size={12} color={theme.primary}/><Text style={[styles.verifiedText, { color: theme.textMuted }]}>ZannyPay approved business</Text></View>
              </View>
            </View>
            {(merchant.campaigns || []).map((campaign) => (
              <View key={campaign.id} style={{ marginTop: 12 }}>
                <CampaignCard
                  campaign={{ ...campaign, channel: 'APPROVED_BUSINESS', dismissible: false }}
                  onTrack={track}
                />
              </View>
            ))}
            {merchant.websiteUrl ? <Text numberOfLines={1} style={[styles.website, { color: theme.textMuted }]}>{merchant.websiteUrl}</Text> : null}
          </View>
        ))}
        <View style={{ height: 32 }}/>
      </ScrollView>
      <FloatingCampaignOverlay pageKey="MORE" slotKey="MORE_FLOATING" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingTop: 12 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingBottom: 14, gap: 10 },
  back: { width: 38, height: 38, justifyContent: 'center' },
  title: { fontSize: 20, fontWeight: '800' },
  subtitle: { fontSize: 11, marginTop: 2 },
  headerIcon: { width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  content: { paddingHorizontal: 16, paddingBottom: 24 },
  intro: { borderRadius: 18, borderWidth: 1, padding: 17, marginTop: 8, marginBottom: 14 },
  introTitle: { fontSize: 16, fontWeight: '800' },
  introText: { fontSize: 12, lineHeight: 18, marginTop: 6 },
  center: { alignItems: 'center', paddingVertical: 34 },
  empty: { borderRadius: 18, borderWidth: 1, padding: 24, alignItems: 'center', marginTop: 12 },
  emptyTitle: { fontSize: 15, fontWeight: '800', marginTop: 10, textAlign: 'center' },
  emptyText: { fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 6 },
  retry: { marginTop: 14, paddingHorizontal: 18, paddingVertical: 9, borderRadius: 10, backgroundColor: '#22B8E6' },
  retryText: { color: '#06194A', fontSize: 12, fontWeight: '800' },
  merchant: { borderRadius: 18, borderWidth: 1, padding: 14, marginTop: 12 },
  merchantHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  merchantIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  merchantName: { fontSize: 14, fontWeight: '800' },
  verified: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3 },
  verifiedText: { fontSize: 10 },
  website: { fontSize: 10, marginTop: 10 },
});
