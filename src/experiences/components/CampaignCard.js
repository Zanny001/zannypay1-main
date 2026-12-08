import React, { useEffect, useRef, useState } from 'react';
import {
  Animated, Image, Linking, Modal, StyleSheet, Text, TouchableOpacity, View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import CampaignVideoModal from './CampaignVideoModal';
import CampaignBottomSheet from './CampaignBottomSheet';
import { useReduceMotion, duration, easing, haptic } from '../../theme/motion';

function safeHttpsUrl(value) {
  if (typeof value !== 'string') return null;
  try {
    const parsed = new URL(value);
    if (parsed.protocol === 'https:' && !parsed.username && !parsed.password && (!parsed.port || parsed.port === '443')) return parsed.toString();
    const localHosts = ['localhost', '127.0.0.1', '::1', '[::1]', '10.0.2.2'];
    const isDevelopment = typeof __DEV__ !== 'undefined' && __DEV__;
    return isDevelopment && parsed.protocol === 'http:' && localHosts.includes(parsed.hostname)
      ? parsed.toString()
      : null;
  } catch {
    return null;
  }
}

export default function CampaignCard({ campaign, onDismiss, onTrack, floating = false, minimized = false, onMinimize }) {
  const { theme } = useTheme();
  const reduceMotion = useReduceMotion();
  const opacity = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  const translateY = useRef(new Animated.Value(reduceMotion ? 0 : 12)).current;
  const cinematicGlow = useRef(new Animated.Value(0)).current;
  const [immersiveVisible, setImmersiveVisible] = useState(false);
  const [videoVisible, setVideoVisible] = useState(false);
  const [bottomSheetVisible, setBottomSheetVisible] = useState(false);
  const [isExiting, setIsExiting] = useState(false);
  const [assetFailed, setAssetFailed] = useState(false);
  const style = campaign?.style || 'BALANCED';
  const asset = campaign?.assets?.find((item) => item.kind === 'image' || item.kind === 'thumbnail');
  const videoAsset = campaign?.assets?.find((item) => item.kind === 'video');
  const videoUrl = safeHttpsUrl(videoAsset?.url);
  const actionUrl = safeHttpsUrl(campaign?.actionUrl);

  useEffect(() => { setAssetFailed(false); }, [asset?.url]);

  useEffect(() => {
    if (reduceMotion) {
      opacity.setValue(1);
      translateY.setValue(0);
      return undefined;
    }
    const animation = Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: duration.base, easing: easing.entrance, useNativeDriver: true }),
      Animated.timing(translateY, { toValue: 0, duration: duration.base, easing: easing.entrance, useNativeDriver: true }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [opacity, translateY, reduceMotion]);

  useEffect(() => {
    if (style !== 'CINEMATIC' || reduceMotion) {
      cinematicGlow.setValue(0);
      return undefined;
    }
    const animation = Animated.loop(Animated.sequence([
      Animated.timing(cinematicGlow, { toValue: 1, duration: 2800, easing: easing.entrance, useNativeDriver: true }),
      Animated.timing(cinematicGlow, { toValue: 0, duration: 2800, easing: easing.entrance, useNativeDriver: true }),
    ]));
    animation.start();
    return () => animation.stop();
  }, [cinematicGlow, style, reduceMotion]);

  useEffect(() => {
    onTrack?.(campaign.id, 'IMPRESSION');
  }, [campaign.id, onTrack]);

  const dismissCampaign = () => {
    if (isExiting) return;
    haptic.light();
    if (reduceMotion || minimized) {
      onDismiss?.(campaign.id);
      return;
    }
    setIsExiting(true);
    Animated.parallel([
      Animated.timing(opacity, { toValue: 0, duration: duration.fast, easing: easing.exit, useNativeDriver: true }),
      Animated.timing(translateY, { toValue: 10, duration: duration.fast, easing: easing.exit, useNativeDriver: true }),
    ]).start(({ finished }) => {
      if (finished) onDismiss?.(campaign.id);
      else setIsExiting(false);
    });
  };

  const minimizeCampaign = () => {
    haptic.light();
    onMinimize?.();
  };

  const openImmersive = () => {
    haptic.light();
    setImmersiveVisible(true);
  };

  const closeImmersive = () => {
    haptic.light();
    setImmersiveVisible(false);
  };

  const closeVideo = () => {
    haptic.light();
    setVideoVisible(false);
  };

  const openBottomSheet = () => {
    haptic.light();
    setBottomSheetVisible(true);
  };

  const closeBottomSheet = () => {
    haptic.light();
    setBottomSheetVisible(false);
  };

  const openVideo = () => {
    haptic.light();
    if (!videoUrl) {
      onTrack?.(campaign.id, 'ASSET_ERROR');
      return;
    }
    setVideoVisible(true);
  };

  const openAction = async () => {
    if (!actionUrl) return;
    haptic.light();
    onTrack?.(campaign.id, 'CLICK');
    try { await Linking.openURL(actionUrl); } catch { onTrack?.(campaign.id, 'ACTION_ERROR'); }
  };

  if (minimized) {
    return (
      <View style={styles.minimizedWrap}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={`Restore campaign: ${campaign.title}`}
          onPress={minimizeCampaign}
          style={styles.minimized}
        >
          <Ionicons name="sparkles" size={18} color="#06194A" />
        </TouchableOpacity>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Dismiss minimized campaign"
          onPress={dismissCampaign}
          style={styles.minimizedClose}
        >
          <Ionicons name="close" size={12} color="#FFFFFF" />
        </TouchableOpacity>
      </View>
    );
  }

  if (campaign.presentation === 'BANNER') {
    return (
      <Animated.View style={[styles.animated, { opacity, transform: [{ translateY }] }]}>
        <LinearGradient
          colors={style === 'MINIMAL' ? [theme.surface, theme.surface] : ['#06194A', '#0A2D69', '#075078']}
          start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
          style={[styles.card, styles.bannerCard, style === 'MINIMAL' && { borderColor: theme.border }]}
        >
          <View style={styles.bannerCopy}>
            <Text style={[styles.eyebrow, style === 'MINIMAL' && { color: theme.primary }]}>
              {String(campaign.kind || 'PROMOTION').replaceAll('_', ' ')} · {campaign.channel === 'APPROVED_BUSINESS' ? 'APPROVED BUSINESS' : 'ZANNYPAY'}
            </Text>
            <Text numberOfLines={2} style={[styles.title, style === 'MINIMAL' && { color: theme.text }]}>{campaign.title}</Text>
            {!!campaign.summary && <Text numberOfLines={2} style={[styles.summary, styles.bannerSummary, style === 'MINIMAL' && { color: theme.textMuted }]}>{campaign.summary}</Text>}
            {actionUrl && campaign.actionLabel ? (
              <TouchableOpacity accessibilityRole="button" onPress={openAction} style={styles.bannerAction}>
                <Text style={styles.actionText}>{campaign.actionLabel}</Text>
                <Ionicons name="arrow-forward" size={13} color="#06194A" />
              </TouchableOpacity>
            ) : null}
          </View>
          {videoAsset ? (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={`Play video: ${campaign.title}`}
              onPress={openVideo}
              style={styles.bannerMedia}
            >
              {asset?.url && !assetFailed ? <Image source={{ uri: asset.url }} resizeMode="contain" style={StyleSheet.absoluteFill} onError={() => { setAssetFailed(true); onTrack?.(campaign.id, 'ASSET_ERROR'); }} /> : <Ionicons name="film-outline" size={24} color="#9BC6E6" />}
              <View style={styles.bannerPlay}><Ionicons name="play" size={17} color="#06194A" /></View>
            </TouchableOpacity>
          ) : asset?.url && !assetFailed ? (
            <Image source={{ uri: asset.url }} resizeMode="contain" style={styles.bannerMedia} onError={() => { setAssetFailed(true); onTrack?.(campaign.id, 'ASSET_ERROR'); }} />
          ) : (
            <View style={[styles.bannerMedia, styles.bannerFallback]}><Ionicons name="sparkles" size={23} color="#8BE5FF" /></View>
          )}
          {(campaign.dismissible !== false) && (
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Dismiss promotion" onPress={dismissCampaign} style={styles.bannerClose}>
              <Ionicons name="close" size={16} color={style === 'MINIMAL' ? theme.textMuted : '#D9F5FF'} />
            </TouchableOpacity>
          )}
        </LinearGradient>
        {videoVisible ? <CampaignVideoModal uri={videoUrl} title={campaign.title} onClose={closeVideo} onTrack={(type) => onTrack?.(campaign.id, type)} /> : null}
      </Animated.View>
    );
  }

  if (campaign.presentation === 'BOTTOM_SHEET') {
    return (
      <Animated.View style={[styles.animated, { opacity, transform: [{ translateY }] }]}>
        <LinearGradient
          colors={style === 'MINIMAL' ? [theme.surface, theme.surface] : ['#06194A', '#0A2D69', '#075078']}
          start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
          style={[styles.card, styles.bottomSheetTrigger, style === 'MINIMAL' && { borderColor: theme.border }]}
        >
          <View style={styles.bottomSheetCopy}>
            <Text style={[styles.eyebrow, style === 'MINIMAL' && { color: theme.primary }]}>
              {String(campaign.kind || 'PROMOTION').replaceAll('_', ' ')} · {campaign.channel === 'APPROVED_BUSINESS' ? 'APPROVED BUSINESS' : 'ZANNYPAY'}
            </Text>
            <Text numberOfLines={2} style={[styles.title, style === 'MINIMAL' && { color: theme.text }]}>{campaign.title}</Text>
            {!!campaign.summary && <Text numberOfLines={2} style={[styles.summary, style === 'MINIMAL' && { color: theme.textMuted }]}>{campaign.summary}</Text>}
            <TouchableOpacity accessibilityRole="button" onPress={openBottomSheet} style={styles.bottomSheetAction}>
              <Text style={styles.actionText}>View details</Text>
              <Ionicons name="chevron-up" size={14} color="#06194A" />
            </TouchableOpacity>
          </View>
          {asset?.url && !assetFailed ? (
            <Image source={{ uri: asset.url }} resizeMode="contain" style={styles.bottomSheetThumb} onError={() => { setAssetFailed(true); onTrack?.(campaign.id, 'ASSET_ERROR'); }} />
          ) : (
            <View style={[styles.bottomSheetThumb, styles.bannerFallback]}><Ionicons name="sparkles" size={22} color="#8BE5FF" /></View>
          )}
          {campaign.dismissible !== false ? (
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Dismiss promotion" onPress={dismissCampaign} style={styles.bannerClose}>
              <Ionicons name="close" size={16} color={style === 'MINIMAL' ? theme.textMuted : '#D9F5FF'} />
            </TouchableOpacity>
          ) : null}
        </LinearGradient>
        <CampaignBottomSheet
          visible={bottomSheetVisible}
          campaign={campaign}
          asset={asset}
          assetFailed={assetFailed}
          videoUrl={videoUrl}
          actionUrl={actionUrl}
          onClose={closeBottomSheet}
          onTrack={(type) => onTrack?.(campaign.id, type)}
          onAssetError={() => { setAssetFailed(true); onTrack?.(campaign.id, 'ASSET_ERROR'); }}
        />
      </Animated.View>
    );
  }

  const content = (
    <LinearGradient
      colors={style === 'MINIMAL' ? [theme.surface, theme.surface] : ['#06194A', '#0A2D69', '#075078']}
      start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
      style={[
        styles.card,
        floating && styles.floatingCard,
        style === 'MINIMAL' && { borderColor: theme.border, borderWidth: 1 },
        style === 'CINEMATIC' && styles.cinematicCard,
      ]}
    >
      {style === 'CINEMATIC' && !reduceMotion ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.cinematicGlow,
            {
              opacity: cinematicGlow.interpolate({ inputRange: [0, 1], outputRange: [0.12, 0.34] }),
              transform: [{ scale: cinematicGlow.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1.2] }) }],
            },
          ]}
        />
      ) : null}
      <View style={styles.header}>
        <View style={styles.brand}>
          <Ionicons name="sparkles" size={14} color="#22B8E6" />
        </View>
        <View style={styles.headerText}>
          <Text style={[styles.eyebrow, style === 'MINIMAL' && { color: theme.primary }]}>{String(campaign.kind || 'PROMOTION').replaceAll('_', ' ')} · {campaign.channel === 'APPROVED_BUSINESS' ? 'APPROVED BUSINESS' : 'ZANNYPAY'}</Text>
          <Text numberOfLines={2} style={[styles.title, style === 'MINIMAL' && { color: theme.text }]}>{campaign.title}</Text>
        </View>
        {(floating || campaign.dismissible !== false) && (
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Dismiss promotion" onPress={dismissCampaign} style={styles.close}>
            <Ionicons name="close" size={18} color={style === 'MINIMAL' ? theme.textMuted : '#D9F5FF'} />
          </TouchableOpacity>
        )}
      </View>
      {videoAsset ? (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={`Play video: ${campaign.title}`}
          onPress={openVideo}
          activeOpacity={0.88}
          style={[styles.videoPreview, floating && styles.floatingAsset]}
        >
          {asset?.url && !assetFailed ? (
            <Image
              source={{ uri: asset.url }}
              resizeMode="contain"
              style={StyleSheet.absoluteFill}
              onError={() => { setAssetFailed(true); onTrack?.(campaign.id, 'ASSET_ERROR'); }}
            />
          ) : (
            <View style={styles.videoFallback}>
              <Ionicons name="film-outline" size={25} color="#9BC6E6" />
              <Text style={styles.assetFallbackText}>Campaign video</Text>
            </View>
          )}
          <View style={styles.videoPlay}><Ionicons name="play" size={22} color="#06194A" /></View>
        </TouchableOpacity>
      ) : asset?.url && !assetFailed ? (
        <Image
          source={{ uri: asset.url }}
          resizeMode="contain"
          style={[styles.asset, floating && styles.floatingAsset]}
          onError={() => { setAssetFailed(true); onTrack?.(campaign.id, 'ASSET_ERROR'); }}
        />
      ) : asset?.url && assetFailed ? (
        <View style={[styles.assetFallback, floating && styles.floatingAsset]}>
          <Ionicons name="image-outline" size={20} color="#9BC6E6" />
          <Text style={styles.assetFallbackText}>Campaign media unavailable</Text>
        </View>
      ) : null}
      {campaign.presentation === 'IMMERSIVE' ? (
        <TouchableOpacity accessibilityRole="button" onPress={openImmersive} style={styles.immersiveButton}>
          <Ionicons name="expand-outline" size={14} color="#06194A" />
          <Text style={styles.immersiveButtonText}>Open experience</Text>
        </TouchableOpacity>
      ) : null}
      {!!campaign.summary && <Text numberOfLines={floating ? 2 : undefined} style={[styles.summary, style === 'MINIMAL' && { color: theme.textMuted }]}>{campaign.summary}</Text>}
      {!!campaign.body && !floating && style !== 'MINIMAL' && <Text numberOfLines={3} style={styles.body}>{campaign.body}</Text>}
      <View style={styles.footer}>
        <Text style={[styles.channel, style === 'MINIMAL' && { color: theme.textMuted }]}>{campaign.kind || 'PROMOTION'}</Text>
        {actionUrl && campaign.actionLabel ? (
          <TouchableOpacity accessibilityRole="button" onPress={openAction} style={styles.action}>
            <Text style={styles.actionText}>{campaign.actionLabel}</Text>
            <Ionicons name="arrow-forward" size={13} color="#06194A" />
          </TouchableOpacity>
        ) : null}
      </View>
      {floating && campaign.minimizeAllowed && (
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Minimize promotion" onPress={minimizeCampaign} style={styles.minimize}>
          <Ionicons name="remove" size={16} color="#D9F5FF" />
        </TouchableOpacity>
      )}
    </LinearGradient>
  );

  return (
    <Animated.View pointerEvents={isExiting ? 'none' : 'auto'} style={[styles.animated, { opacity, transform: [{ translateY }] }]}>
      {content}
      <Modal
        visible={immersiveVisible}
        animationType={reduceMotion ? 'none' : 'fade'}
        presentationStyle="fullScreen"
        onRequestClose={() => setImmersiveVisible(false)}
      >
        <LinearGradient colors={['#06194A', '#0A2D69', '#075078']} style={styles.immersiveRoot}>
          <View style={styles.immersiveHeader}>
            <Text style={styles.immersiveEyebrow}>ZANNYPAY EXPERIENCE</Text>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close immersive campaign" onPress={closeImmersive} style={styles.immersiveClose}>
              <Ionicons name="close" size={22} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
          {asset?.url && !assetFailed ? <Image source={{ uri: asset.url }} resizeMode="contain" style={styles.immersiveAsset} onError={() => { setAssetFailed(true); onTrack?.(campaign.id, 'ASSET_ERROR'); }} /> : null}
          <View style={styles.immersiveContent}>
            <Text style={styles.immersiveTitle}>{campaign.title}</Text>
            {!!campaign.summary ? <Text style={styles.immersiveSummary}>{campaign.summary}</Text> : null}
            {!!campaign.body ? <Text style={styles.immersiveBody}>{campaign.body}</Text> : null}
            {actionUrl && campaign.actionLabel ? (
              <TouchableOpacity accessibilityRole="button" onPress={async () => { await openAction(); setImmersiveVisible(false); }} style={styles.immersiveAction}>
                <Text style={styles.immersiveActionText}>{campaign.actionLabel}</Text>
                <Ionicons name="arrow-forward" size={16} color="#06194A" />
              </TouchableOpacity>
            ) : null}
          </View>
          <Text style={styles.immersiveFooter}>A message from ZannyPay</Text>
        </LinearGradient>
      </Modal>
      {videoVisible ? (
        <CampaignVideoModal
          uri={videoUrl}
          title={campaign.title}
          onClose={closeVideo}
          onTrack={(type) => onTrack?.(campaign.id, type)}
        />
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  animated: { width: '100%' },
  card: { borderRadius: 18, padding: 14, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(34,184,230,0.24)' },
  bannerCard: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12 },
  bannerCopy: { flex: 1, minWidth: 0 },
  bannerSummary: { marginTop: 5 },
  bannerMedia: { width: 82, height: 78, borderRadius: 12, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.10)', alignItems: 'center', justifyContent: 'center' },
  bannerFallback: { borderWidth: 1, borderColor: 'rgba(34,184,230,0.25)' },
  bannerPlay: { position: 'absolute', width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: '#22B8E6' },
  bannerAction: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 5, borderRadius: 9, paddingHorizontal: 10, paddingVertical: 7, marginTop: 8, backgroundColor: '#22B8E6' },
  bannerClose: { position: 'absolute', top: 7, right: 7, width: 26, height: 26, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.12)' },
  bottomSheetTrigger: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12 },
  bottomSheetCopy: { flex: 1, minWidth: 0 },
  bottomSheetAction: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 5, borderRadius: 9, paddingHorizontal: 10, paddingVertical: 7, marginTop: 8, backgroundColor: '#22B8E6' },
  bottomSheetThumb: { width: 72, height: 72, borderRadius: 12, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.10)' },
  floatingCard: { padding: 12, shadowColor: '#06194A', shadowOpacity: 0.24, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 10 },
  cinematicCard: { borderColor: 'rgba(34,184,230,0.45)' },
  cinematicGlow: { position: 'absolute', top: -72, right: -46, width: 210, height: 210, borderRadius: 105, backgroundColor: '#22B8E6' },
  header: { flexDirection: 'row', alignItems: 'center' },
  brand: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(34,184,230,0.14)' },
  headerText: { flex: 1, marginLeft: 9 },
  eyebrow: { color: '#8BE5FF', fontSize: 8, fontWeight: '800', letterSpacing: 1.1 },
  title: { color: '#FFFFFF', fontSize: 15, fontWeight: '800', marginTop: 2 },
  close: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.10)' },
  floatingAsset: { height: 72 },
  videoPreview: { width: '100%', height: 112, borderRadius: 12, marginTop: 12, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: '#071D4F' },
  videoFallback: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', gap: 5 },
  videoPlay: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: '#22B8E6', borderWidth: 2, borderColor: '#D9F5FF' },
  assetFallback: { width: '100%', height: 112, borderRadius: 12, marginTop: 12, alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: 'rgba(255,255,255,0.08)' },
  assetFallbackText: { color: '#9BC6E0', fontSize: 10, fontWeight: '700' },
  asset: { width: '100%', height: 112, borderRadius: 12, marginTop: 12, backgroundColor: 'rgba(255,255,255,0.08)' },
  immersiveButton: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', marginTop: 10, paddingHorizontal: 11, paddingVertical: 8, borderRadius: 9, backgroundColor: '#22B8E6' },
  immersiveButtonText: { color: '#06194A', fontSize: 10, fontWeight: '800' },
  immersiveRoot: { flex: 1, paddingTop: 54, paddingHorizontal: 22, paddingBottom: 30 },
  immersiveHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  immersiveEyebrow: { color: '#8BE5FF', fontSize: 10, fontWeight: '800', letterSpacing: 1.4 },
  immersiveClose: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.12)' },
  immersiveAsset: { width: '100%', height: 240, borderRadius: 20, marginTop: 28 },
  immersiveContent: { flex: 1, justifyContent: 'center' },
  immersiveTitle: { color: '#FFFFFF', fontSize: 30, lineHeight: 36, fontWeight: '900', letterSpacing: -0.6 },
  immersiveSummary: { color: '#D5EAF7', fontSize: 16, lineHeight: 24, marginTop: 14 },
  immersiveBody: { color: '#B8D1E5', fontSize: 13, lineHeight: 21, marginTop: 12 },
  immersiveAction: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 8, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12, marginTop: 24, backgroundColor: '#22B8E6' },
  immersiveActionText: { color: '#06194A', fontSize: 13, fontWeight: '900' },
  immersiveFooter: { color: 'rgba(255,255,255,0.5)', fontSize: 10, fontWeight: '700', letterSpacing: 0.6 },
  videoButton: { flexDirection: 'row', alignItems: 'center', gap: 7, alignSelf: 'flex-start', marginTop: 10, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 9, backgroundColor: 'rgba(255,255,255,0.10)' },
  videoText: { color: '#D9F5FF', fontSize: 10, fontWeight: '700' },
  summary: { color: '#D5EAF7', fontSize: 12, lineHeight: 17, marginTop: 10 },
  body: { color: '#B8D1E5', fontSize: 11, lineHeight: 16, marginTop: 6 },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 },
  channel: { color: '#9BC6E0', fontSize: 8, fontWeight: '800', letterSpacing: 0.8 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 9, paddingHorizontal: 11, paddingVertical: 8, backgroundColor: '#22B8E6' },
  actionText: { color: '#06194A', fontSize: 10, fontWeight: '800' },
  minimize: { position: 'absolute', top: 14, right: 48, width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  minimizedWrap: { width: 54, height: 54, position: 'relative' },
  minimizedClose: { position: 'absolute', top: -2, right: -2, width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: '#06194A', borderWidth: 1, borderColor: '#D9F5FF' },
  minimized: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: '#22B8E6', borderWidth: 2, borderColor: '#D9F5FF', shadowColor: '#06194A', shadowOpacity: 0.2, shadowRadius: 10, elevation: 8 },
});
