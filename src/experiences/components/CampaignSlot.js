import React from 'react';
import { ScrollView, View } from 'react-native';
import useCampaignPlacement from '../useCampaignPlacement';
import CampaignCard from './CampaignCard';

export default function CampaignSlot({ pageKey, slotKey }) {
  const { campaigns, dismiss, track } = useCampaignPlacement(pageKey, slotKey);
  if (!campaigns.length) return null;
  const rows = campaigns[0]?.presentation === 'CAROUSEL' ? campaigns.slice(0, 8) : campaigns.slice(0, 1);
  return (
    <View style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 8 }}>
      {rows.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
          {rows.map((campaign) => <View key={campaign.id} style={{ width: 286 }}><CampaignCard campaign={campaign} onDismiss={dismiss} onTrack={track}/></View>)}
        </ScrollView>
      ) : (
        <CampaignCard campaign={rows[0]} onDismiss={dismiss} onTrack={track}/>
      )}
    </View>
  );
}
