import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import useCampaignPlacement from '../useCampaignPlacement';
import CampaignCard from './CampaignCard';

export default function FloatingCampaignOverlay({ pageKey = 'HOME', slotKey = 'HOME_FLOATING', visible = true }) {
  const { campaigns, dismiss, track } = useCampaignPlacement(pageKey, slotKey);
  const [minimized, setMinimized] = useState(false);
  if (!visible || !campaigns.length) return null;
  const campaign = campaigns[0];
  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      <View pointerEvents="box-none" style={styles.anchor}>
        <View style={styles.panel}>
          <CampaignCard
            campaign={campaign}
            floating
            minimized={minimized}
            onMinimize={() => setMinimized((value) => !value)}
            onDismiss={(id) => { setMinimized(false); dismiss(id); }}
            onTrack={track}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  anchor: { ...StyleSheet.absoluteFillObject, justifyContent: 'flex-end', alignItems: 'flex-end', paddingRight: 14, paddingBottom: 88 },
  panel: { width: '88%', maxWidth: 340, minWidth: 240 },
});
