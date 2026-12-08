import React, { useEffect, useState } from 'react';
import {
  Image, Linking, Modal, Pressable, ScrollView, StyleSheet, Text,
  TouchableOpacity, View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import CampaignVideoModal from './CampaignVideoModal';
import { haptic, useReduceMotion } from '../../theme/motion';

export default function CampaignBottomSheet({
  visible, campaign, asset, assetFailed, videoUrl, actionUrl,
  onClose, onTrack, onAssetError,
}) {
  const [videoVisible, setVideoVisible] = useState(false);
  const reduceMotion = useReduceMotion();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!visible) setVideoVisible(false);
  }, [visible]);

  const openVideo = () => {
    haptic.light();
    if (!videoUrl) {
      onAssetError?.();
      return;
    }
    setVideoVisible(true);
  };

  const openAction = async () => {
    if (!actionUrl) return;
    haptic.light();
    onTrack?.('CLICK');
    try {
      await Linking.openURL(actionUrl);
    } catch {
      onTrack?.('ACTION_ERROR');
    }
  };

  return (
    <>
      <Modal
        visible={visible}
        transparent
        animationType={reduceMotion ? "none" : "slide"}
        statusBarTranslucent
        onRequestClose={onClose}
      >
        <View style={styles.root}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close campaign details"
            onPress={onClose}
            style={StyleSheet.absoluteFill}
          />
          <View accessibilityViewIsModal style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
            <View style={styles.handle} />
            <View style={styles.header}>
              <View style={styles.heading}>
                <Text style={styles.eyebrow}>ZANNYPAY EXPERIENCE</Text>
                <Text numberOfLines={2} style={styles.title}>{campaign.title}</Text>
              </View>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Close campaign details"
                onPress={onClose}
                style={styles.close}
              >
                <Ionicons name="close" size={21} color="#06194A" />
              </TouchableOpacity>
            </View>
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.body}
            >
              {videoUrl ? (
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={`Play video: ${campaign.title}`}
                  onPress={openVideo}
                  style={styles.media}
                >
                  {asset?.url && !assetFailed ? (
                    <Image
                      source={{ uri: asset.url }}
                      resizeMode="contain"
                      style={StyleSheet.absoluteFill}
                      onError={onAssetError}
                    />
                  ) : (
                    <Ionicons name="film-outline" size={32} color="#8DBCD8" />
                  )}
                  <View style={styles.play}>
                    <Ionicons name="play" size={22} color="#06194A" />
                  </View>
                </TouchableOpacity>
              ) : asset?.url && !assetFailed ? (
                <Image
                  source={{ uri: asset.url }}
                  resizeMode="contain"
                  style={styles.media}
                  onError={onAssetError}
                />
              ) : (
                <View style={[styles.media, styles.mediaFallback]}>
                  <Ionicons name="sparkles" size={30} color="#8DBCD8" />
                  <Text style={styles.fallbackText}>ZannyPay campaign</Text>
                </View>
              )}
              {!!campaign.summary && <Text style={styles.summary}>{campaign.summary}</Text>}
              {!!campaign.body && <Text style={styles.copy}>{campaign.body}</Text>}
              {actionUrl && campaign.actionLabel ? (
                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={openAction}
                  style={styles.action}
                >
                  <Text style={styles.actionText}>{campaign.actionLabel}</Text>
                  <Ionicons name="arrow-forward" size={16} color="#06194A" />
                </TouchableOpacity>
              ) : null}
              <Text style={styles.disclosure}>
                {campaign.channel === 'APPROVED_BUSINESS' ? 'Approved business content' : 'A message from ZannyPay'}
              </Text>
            </ScrollView>
          </View>
        </View>
      </Modal>
      {videoVisible ? (
        <CampaignVideoModal
          uri={videoUrl}
          title={campaign.title}
          onClose={() => setVideoVisible(false)}
          onTrack={onTrack}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(3,12,32,0.48)' },
  sheet: { maxHeight: '88%', minHeight: '42%', borderTopLeftRadius: 26, borderTopRightRadius: 26, backgroundColor: '#FFFFFF', paddingTop: 10, paddingHorizontal: 20, paddingBottom: 20, shadowColor: '#06194A', shadowOpacity: 0.2, shadowRadius: 24, elevation: 20 },
  handle: { width: 42, height: 4, borderRadius: 2, backgroundColor: '#CBD5E1', alignSelf: 'center', marginBottom: 16 },
  header: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: '#E8EEF5' },
  heading: { flex: 1, minWidth: 0 },
  eyebrow: { color: '#0786AE', fontSize: 9, fontWeight: '800', letterSpacing: 1.3 },
  title: { color: '#06194A', fontSize: 19, lineHeight: 25, fontWeight: '900', marginTop: 4 },
  close: { width: 36, height: 36, borderRadius: 12, backgroundColor: '#EAF7FC', alignItems: 'center', justifyContent: 'center' },
  body: { paddingTop: 16, paddingBottom: 14 },
  media: { width: '100%', height: 190, borderRadius: 16, overflow: 'hidden', backgroundColor: '#0A2D69', alignItems: 'center', justifyContent: 'center' },
  mediaFallback: { gap: 8, backgroundColor: '#0A2D69' },
  fallbackText: { color: '#BFEAFF', fontSize: 11, fontWeight: '700' },
  play: { position: 'absolute', width: 48, height: 48, borderRadius: 24, backgroundColor: '#22B8E6', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#D9F5FF' },
  summary: { color: '#16365C', fontSize: 14, lineHeight: 21, fontWeight: '700', marginTop: 16 },
  copy: { color: '#52657D', fontSize: 13, lineHeight: 21, marginTop: 10 },
  action: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#22B8E6', borderRadius: 13, paddingVertical: 14, paddingHorizontal: 18, marginTop: 20 },
  actionText: { color: '#06194A', fontSize: 13, fontWeight: '900' },
  disclosure: { color: '#7B8DA4', fontSize: 10, textAlign: 'center', marginTop: 16, fontWeight: '600' },
});
