import React, { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useReduceMotion } from '../../theme/motion';
import { VideoView, useVideoPlayer } from 'expo-video';

export default function CampaignVideoModal({ uri, title, onClose, onTrack }) {
  const [failed, setFailed] = useState(false);
  const reduceMotion = useReduceMotion();
  const onTrackRef = useRef(onTrack);

  useEffect(() => {
    onTrackRef.current = onTrack;
  }, [onTrack]);

  const player = useVideoPlayer(uri, (instance) => {
    instance.loop = false;
    instance.muted = false;
  });

  useEffect(() => {
    let hasReportedStart = false;
    let hasReportedFailure = false;
    const reportFailure = () => {
      if (hasReportedFailure) return;
      hasReportedFailure = true;
      setFailed(true);
      onTrackRef.current?.('ASSET_ERROR');
    };
    const playbackSubscription = player.addListener('playingChange', ({ isPlaying }) => {
      if (isPlaying && !hasReportedStart) {
        hasReportedStart = true;
        onTrackRef.current?.('VIDEO_START');
      }
    });
    const statusSubscription = player.addListener('statusChange', ({ status }) => {
      if (status === 'error') reportFailure();
    });

    try {
      player.play();
    } catch {
      reportFailure();
    }

    return () => {
      playbackSubscription.remove();
      statusSubscription.remove();
      player.pause();
    };
  }, [player]);

  return (
    <Modal
      visible
      animationType={reduceMotion ? "none" : "fade"}
      presentationStyle="fullScreen"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={styles.root}>
        <View style={styles.header}>
          <View style={styles.heading}>
            <Text style={styles.eyebrow}>ZANNYPAY EXPERIENCE</Text>
            <Text numberOfLines={1} style={styles.title}>{title || 'Campaign video'}</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close campaign video"
            onPress={onClose}
            style={styles.close}
          >
            <Ionicons name="close" size={23} color="#FFFFFF" />
          </Pressable>
        </View>
        {failed ? (
          <View style={styles.failure}>
            <Ionicons name="cloud-offline-outline" size={34} color="#8BE5FF" />
            <Text style={styles.failureTitle}>This video is unavailable</Text>
            <Text style={styles.failureText}>Please try again later. The rest of this campaign is still available.</Text>
            <Pressable accessibilityRole="button" onPress={onClose} style={styles.dismiss}>
              <Text style={styles.dismissText}>Back to campaign</Text>
            </Pressable>
          </View>
        ) : (
          <VideoView
            player={player}
            style={styles.video}
            contentFit="contain"
            nativeControls
            fullscreenOptions={{ enable: true }}
          />
        )}
        <Text style={styles.footer}>Video playback stays inside ZannyPay</Text>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#06142F', paddingTop: 44, paddingHorizontal: 16, paddingBottom: 24 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 20 },
  heading: { flex: 1, minWidth: 0 },
  eyebrow: { color: '#8BE5FF', fontSize: 9, fontWeight: '800', letterSpacing: 1.4 },
  title: { color: '#FFFFFF', fontSize: 16, fontWeight: '800', marginTop: 4 },
  close: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.12)' },
  video: { width: '100%', flex: 1, maxHeight: 560, alignSelf: 'center', backgroundColor: '#000000', borderRadius: 16, overflow: 'hidden' },
  failure: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  failureTitle: { color: '#FFFFFF', fontSize: 18, fontWeight: '800', marginTop: 14 },
  failureText: { color: '#B8D1E5', fontSize: 12, lineHeight: 19, textAlign: 'center', marginTop: 8 },
  dismiss: { backgroundColor: '#22B8E6', paddingHorizontal: 16, paddingVertical: 11, borderRadius: 10, marginTop: 20 },
  dismissText: { color: '#06194A', fontSize: 12, fontWeight: '800' },
  footer: { color: 'rgba(255,255,255,0.45)', fontSize: 10, textAlign: 'center', marginTop: 16 },
});
