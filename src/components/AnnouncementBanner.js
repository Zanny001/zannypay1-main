import React, { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  ActivityIndicator,
  AppState,
  Linking,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { apiGet, apiPost } from '../services/apiClient';

const APP_VERSION = Constants.expoConfig?.version || '1.1.2';

async function savePublicDismissal(id) {
  const saved = await AsyncStorage.getItem('zannypay:public-announcement-dismissals');
  const dismissedIds = saved ? JSON.parse(saved) : [];
  await AsyncStorage.setItem(
    'zannypay:public-announcement-dismissals',
    JSON.stringify([...new Set([...dismissedIds, id])]),
  );
}

function safeHttpsUrl(value) {
  if (typeof value !== 'string') return null;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export default function AnnouncementBanner({ authenticated = false }) {
  const [announcement, setAnnouncement] = useState(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const platform = Platform.OS === 'web' ? 'web' : Platform.OS;
      const items = await apiGet(
        `/announcements/active?platform=${encodeURIComponent(platform)}&appVersion=${encodeURIComponent(APP_VERSION)}`,
      );
      const saved = await AsyncStorage.getItem('zannypay:public-announcement-dismissals');
      const dismissedIds = saved ? JSON.parse(saved) : [];
      const visible = Array.isArray(items)
        ? items.filter((item) => !dismissedIds.includes(item.id))
        : [];
      setAnnouncement(visible.length ? visible[0] : null);
    } catch {
      // Announcements are non-critical; never interrupt wallet or navigation
      // when the network is unavailable.
    }
  }, []);

  useEffect(() => {
    refresh();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    const refreshInterval = setInterval(refresh, 5 * 60 * 1000);
    return () => {
      subscription.remove();
      clearInterval(refreshInterval);
    };
  }, [refresh]);

  const dismiss = async () => {
    if (!announcement || announcement.isForcedUpdate || busy) return;
    setBusy(true);
    try {
      if (authenticated) {
        const result = await apiPost(
          `/announcements/${encodeURIComponent(announcement.id)}/dismiss`,
          { appVersion: APP_VERSION },
        );
        if (!result?.persisted) await savePublicDismissal(announcement.id);
      } else {
        await savePublicDismissal(announcement.id);
      }
    } catch {
      // Public dismissals are device-local. Signed-in dismissals are never
      // queued or stored globally when the network is unavailable.
      if (!authenticated) await savePublicDismissal(announcement.id).catch(() => {});
    } finally {
      setAnnouncement(null);
      setBusy(false);
    }
    refresh();
  };

  const snooze = async () => {
    if (!authenticated || !announcement || announcement.isForcedUpdate || busy) return;
    setBusy(true);
    try {
      await apiPost(
        `/announcements/${encodeURIComponent(announcement.id)}/snooze`,
        { appVersion: APP_VERSION, hours: 24 },
      );
    } catch {
      // Keep the app responsive; a failed snooze can be retried next time.
    } finally {
      setAnnouncement(null);
      setBusy(false);
      refresh();
    }
  };

  const openAction = async () => {
    const url = safeHttpsUrl(announcement?.actionUrl);
    if (!url) return;
    try {
      await Linking.openURL(url);
    } catch {
      // Keep the app usable if the device cannot open the configured URL.
    }
  };

  if (!announcement) return null;

  const isForced = Boolean(announcement.isForcedUpdate);
  const isUpdate = announcement.type === 'app_update';
  const eyebrow = isForced ? 'ACTION REQUIRED' : isUpdate ? 'NEW VERSION AVAILABLE' : 'ZANNYPAY UPDATE';
  const actionUrl = safeHttpsUrl(announcement.actionUrl);

  const content = (
    <LinearGradient
      colors={['#06194A', '#0A2D69', '#075078']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.card}
    >
      <View style={styles.topRow}>
        <View style={styles.brandMark}>
          <Ionicons name={isForced ? 'shield-checkmark' : 'sparkles'} size={16} color="#22B8E6" />
        </View>
        <View style={styles.headingWrap}>
          <Text style={styles.eyebrow}>{eyebrow}</Text>
          <Text style={styles.title} numberOfLines={2}>{announcement.title}</Text>
        </View>
        {!isForced && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Dismiss announcement"
            onPress={dismiss}
            disabled={busy}
            style={styles.closeButton}
          >
            {busy ? <ActivityIndicator size="small" color="#D9F5FF" /> : <Ionicons name="close" size={18} color="#D9F5FF" />}
          </TouchableOpacity>
        )}
      </View>
      <Text style={styles.message}>{announcement.message}</Text>
      <View style={styles.bottomRow}>
        <View style={styles.metaWrap}>
          {announcement.latestVersion ? (
            <Text style={styles.version}>VERSION {announcement.latestVersion}</Text>
          ) : (
            <Text style={styles.meta}>A message from ZannyPay</Text>
          )}
          {isForced && <Text style={styles.mandatory}>MANDATORY UPDATE</Text>}
        </View>
        {actionUrl && (
          <TouchableOpacity
            accessibilityRole="button"
            onPress={openAction}
            style={styles.actionButton}
          >
            <Text style={styles.actionText}>{announcement.actionLabel || (isUpdate ? 'Update now' : 'Explore')}</Text>
            <Ionicons name="arrow-forward" size={14} color="#06194A" />
          </TouchableOpacity>
        )}
        {authenticated && !isForced && (
          <TouchableOpacity
            accessibilityRole="button"
            onPress={snooze}
            disabled={busy}
            style={styles.snoozeButton}
          >
            <Ionicons name="time-outline" size={12} color="#B9D9EF" />
            <Text style={styles.snoozeText}>24h</Text>
          </TouchableOpacity>
        )}
      </View>
    </LinearGradient>
  );

  return (
    <>
      <View style={styles.wrapper}>{content}</View>
      <Modal
        visible={isForced}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => {}}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalIcon}>
              <Ionicons name="cloud-download" size={30} color="#22B8E6" />
            </View>
            <Text style={styles.modalEyebrow}>ZANNYPAY SECURITY & EXPERIENCE</Text>
            <Text style={styles.modalTitle}>Update required</Text>
            <Text style={styles.modalMessage}>{announcement.message}</Text>
            <Text style={styles.modalVersion}>Your version {APP_VERSION} · Required {announcement.minimumVersion}</Text>
            {actionUrl ? (
              <TouchableOpacity onPress={openAction} style={styles.modalButton}>
                <Text style={styles.modalButtonText}>{announcement.actionLabel || 'Download latest version'}</Text>
                <Ionicons name="arrow-forward" size={17} color="#06194A" />
              </TouchableOpacity>
            ) : (
              <Text style={styles.modalError}>The update link is not available. Please contact ZannyPay support.</Text>
            )}
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  wrapper: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 4, backgroundColor: 'transparent' },
  card: { borderRadius: 18, padding: 15, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(34,184,230,0.28)', shadowColor: '#06194A', shadowOpacity: 0.16, shadowRadius: 12, shadowOffset: { width: 0, height: 5 }, elevation: 4 },
  topRow: { flexDirection: 'row', alignItems: 'center' },
  brandMark: { width: 34, height: 34, borderRadius: 12, backgroundColor: 'rgba(34,184,230,0.14)', borderWidth: 1, borderColor: 'rgba(34,184,230,0.22)', alignItems: 'center', justifyContent: 'center', marginRight: 10 },
  headingWrap: { flex: 1, minWidth: 0 },
  eyebrow: { color: '#7CE0FF', fontSize: 9, fontWeight: '800', letterSpacing: 1.2, marginBottom: 3 },
  title: { color: '#FFFFFF', fontSize: 14, lineHeight: 19, fontWeight: '800' },
  closeButton: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginLeft: 6, backgroundColor: 'rgba(255,255,255,0.08)' },
  message: { color: '#D5E7FA', fontSize: 12, lineHeight: 18, marginTop: 9 },
  bottomRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 13, gap: 8 },
  metaWrap: { flex: 1 },
  version: { color: '#7CE0FF', fontSize: 9, fontWeight: '800', letterSpacing: 0.8 },
  meta: { color: 'rgba(213,231,250,0.7)', fontSize: 10 },
  mandatory: { color: '#FFC7C7', fontSize: 9, fontWeight: '800', letterSpacing: 0.7, marginTop: 3 },
  actionButton: { flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: '#22B8E6', paddingHorizontal: 13, paddingVertical: 9, borderRadius: 999 },
  actionText: { color: '#06194A', fontSize: 11, fontWeight: '800' },
  snoozeButton: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 5, paddingVertical: 8 },
  snoozeText: { color: '#B9D9EF', fontSize: 10, fontWeight: '700' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(2,9,29,0.88)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  modalCard: { width: '100%', maxWidth: 420, borderRadius: 28, backgroundColor: '#071B4A', borderWidth: 1, borderColor: 'rgba(34,184,230,0.32)', padding: 26, alignItems: 'center' },
  modalIcon: { width: 66, height: 66, borderRadius: 22, backgroundColor: 'rgba(34,184,230,0.13)', alignItems: 'center', justifyContent: 'center', marginBottom: 18 },
  modalEyebrow: { color: '#7CE0FF', fontSize: 9, fontWeight: '800', letterSpacing: 1.4, textAlign: 'center' },
  modalTitle: { color: '#FFFFFF', fontSize: 25, fontWeight: '800', marginTop: 8 },
  modalMessage: { color: '#D5E7FA', fontSize: 14, lineHeight: 21, textAlign: 'center', marginTop: 12 },
  modalVersion: { color: '#91B5D8', fontSize: 11, marginTop: 16 },
  modalButton: { width: '100%', flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 10, backgroundColor: '#22B8E6', borderRadius: 15, paddingVertical: 15, marginTop: 22 },
  modalButtonText: { color: '#06194A', fontWeight: '800', fontSize: 14 },
  modalError: { color: '#FFC7C7', textAlign: 'center', fontSize: 12, marginTop: 18 },
});
