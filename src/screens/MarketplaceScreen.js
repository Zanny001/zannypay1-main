import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator, Alert, Image, Linking, RefreshControl, ScrollView, StyleSheet, Text,
  TouchableOpacity, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import * as WebBrowser from 'expo-web-browser';
import { useTheme } from '../context/ThemeContext';
import { apiGet } from '../services/apiClient';
import CampaignSlot from '../experiences/components/CampaignSlot';
import FloatingCampaignOverlay from '../experiences/components/FloatingCampaignOverlay';
import CampaignCard from '../experiences/components/CampaignCard';
import { trackCampaignInteraction } from '../experiences/campaignService';

export default function MarketplaceScreen({ navigation }) {
  const { theme } = useTheme();
  const [merchants, setMerchants] = useState([]);
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const [rows, listingRows] = await Promise.all([
        apiGet('/campaigns/merchants/approved'),
        apiGet('/campaigns/marketplace/listings'),
      ]);
      setMerchants(Array.isArray(rows) ? rows : []);
      setListings(Array.isArray(listingRows) ? listingRows : []);
    } catch (cause) {
      setError(cause?.message || 'Merchant discovery is temporarily unavailable.');
      setMerchants([]);
      setListings([]);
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

  const openListingLink = async (value) => {
    const destination = String(value || '').trim();
    if (!(destination.startsWith('https://') || destination.startsWith('http://'))) {
      Alert.alert('Link unavailable', 'This listing does not contain a valid website address.');
      return;
    }
    try {
      try {
        await WebBrowser.openBrowserAsync(destination, {
          presentationStyle: WebBrowser.WebBrowserPresentationStyle.FULL_SCREEN,
          showTitle: true,
        });
      } catch {
        await Linking.openURL(destination);
      }
    } catch {
      Alert.alert('Unable to open website', 'Please try again or copy the website address into your browser.');
    }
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
        {!loading && !error && merchants.length === 0 && listings.length === 0 ? (
          <View style={[styles.empty, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Ionicons name="storefront-outline" size={30} color={theme.primary}/>
            <Text style={[styles.emptyTitle, { color: theme.text }]}>More businesses coming soon</Text>
            <Text style={[styles.emptyText, { color: theme.textMuted }]}>Approved merchant campaigns and offers will appear here when available.</Text>
          </View>
        ) : null}
        {listings.length > 0 ? (
          <View style={{ marginTop: 10 }}>
            <View style={styles.sectionHeading}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.sectionTitle, { color: theme.text }]}>Products & services</Text>
                <Text style={[styles.sectionSubtitle, { color: theme.textMuted }]}>Approved merchant listings · discovery only</Text>
              </View>
              <Ionicons name="pricetags-outline" size={20} color={theme.primary}/>
            </View>
            {listings.map((listing) => (
              <View key={listing.id} style={[styles.listing, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                {listing.imageUrl ? <Image source={{ uri: listing.imageUrl }} resizeMode="cover" style={styles.listingImage}/> : <View style={[styles.listingImage, styles.listingImageFallback, { backgroundColor: theme.surfaceAlt }]}><Ionicons name={listing.kind === 'SERVICE' ? 'construct-outline' : 'cube-outline'} size={25} color={theme.primary}/></View>}
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.listingKind, { color: theme.primary }]}>{listing.kind} · {listing.category}</Text>
                  <Text numberOfLines={1} style={[styles.listingMerchant, { color: theme.textMuted }]}>{listing.merchantProfile?.businessName || 'Approved merchant'}</Text>
                  <Text numberOfLines={2} style={[styles.listingTitle, { color: theme.text }]}>{listing.title}</Text>
                  <Text numberOfLines={2} style={[styles.listingDescription, { color: theme.textMuted }]}>{listing.description || listing.merchantProfile?.businessName}</Text>
                  <Text style={[styles.listingPrice, { color: theme.text }]}>{listing.price == null ? 'Price on enquiry' : new Intl.NumberFormat('en-NG', { style: 'currency', currency: listing.currency || 'NGN', maximumFractionDigits: 2 }).format(Number(listing.price))}</Text>
                  {listing.actionUrl ? <TouchableOpacity accessibilityRole="button" onPress={() => openListingLink(listing.actionUrl)} style={styles.listingAction}><Text style={styles.listingActionText}>{listing.actionLabel || 'View details'}</Text><Ionicons name="arrow-up-right" size={14} color="#06194A"/></TouchableOpacity> : null}
                </View>
              </View>
            ))}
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
  sectionHeading: { flexDirection: 'row', alignItems: 'center', marginBottom: 8, marginTop: 8 },
  sectionTitle: { fontSize: 16, fontWeight: '800' },
  sectionSubtitle: { fontSize: 10, marginTop: 2 },
  listing: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, borderRadius: 16, borderWidth: 1, padding: 12, marginTop: 10 },
  listingImage: { width: 76, height: 88, borderRadius: 12 },
  listingImageFallback: { alignItems: 'center', justifyContent: 'center' },
  listingKind: { fontSize: 9, fontWeight: '800', letterSpacing: 0.5 },
  listingMerchant: { fontSize: 9, marginTop: 2 },
  listingTitle: { fontSize: 13, fontWeight: '800', marginTop: 3 },
  listingDescription: { fontSize: 10, lineHeight: 15, marginTop: 3 },
  listingPrice: { fontSize: 12, fontWeight: '800', marginTop: 6 },
  listingAction: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#22B8E6', paddingHorizontal: 10, paddingVertical: 7, borderRadius: 9, marginTop: 8 },
  listingActionText: { color: '#06194A', fontSize: 10, fontWeight: '800' },
  merchant: { borderRadius: 18, borderWidth: 1, padding: 14, marginTop: 12 },
  merchantHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  merchantIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  merchantName: { fontSize: 14, fontWeight: '800' },
  verified: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3 },
  verifiedText: { fontSize: 10 },
  website: { fontSize: 10, marginTop: 10 },
});
