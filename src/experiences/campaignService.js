import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { apiGet, apiPost } from '../services/apiClient';

const LOCAL_DISMISSAL_KEY = 'zannypay:campaign-dismissals:v1';

async function readDismissals() {
  try {
    const raw = await AsyncStorage.getItem(LOCAL_DISMISSAL_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((value) => typeof value === 'string') : [];
  } catch {
    return [];
  }
}

export async function fetchCampaignPlacement(pageKey, slotKey) {
  const platform = Platform.OS === 'web' ? 'web' : Platform.OS;
  try {
    const result = await apiGet(
      `/campaigns/placements/${encodeURIComponent(pageKey)}/${encodeURIComponent(slotKey)}?platform=${encodeURIComponent(platform)}`,
    );
    const dismissed = await readDismissals();
    return Array.isArray(result) ? result.filter((item) => item?.id && !dismissed.includes(item.id)) : [];
  } catch {
    // Campaign delivery is optional; a failed campaign API never blocks a banking screen.
    return [];
  }
}

export async function trackCampaignInteraction(campaignId, type, placement) {
  if (!campaignId || !type) return;
  try {
    await apiPost(`/campaigns/${encodeURIComponent(campaignId)}/interactions`, {
      type,
      placement: String(placement || '').slice(0, 120),
    });
  } catch {
    // Analytics failure must never interrupt the customer action.
  }
}

export async function dismissCampaign(campaignId, placement) {
  if (!campaignId) return;
  try {
    const dismissed = await readDismissals();
    await AsyncStorage.setItem(LOCAL_DISMISSAL_KEY, JSON.stringify([...new Set([...dismissed, campaignId])]));
  } catch {
    // The campaign still disappears for the current render even if storage is unavailable.
  }
  await trackCampaignInteraction(campaignId, 'DISMISS', placement);
}
