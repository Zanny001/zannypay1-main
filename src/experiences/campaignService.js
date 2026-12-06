import { Platform } from 'react-native';
import { apiGet, apiPost } from '../services/apiClient';

export async function fetchCampaignPlacement(pageKey, slotKey) {
  const platform = Platform.OS === 'web' ? 'web' : Platform.OS;
  try {
    const result = await apiGet(
      `/campaigns/placements/${encodeURIComponent(pageKey)}/${encodeURIComponent(slotKey)}?platform=${encodeURIComponent(platform)}`,
    );
    return Array.isArray(result) ? result.filter((item) => item?.id) : [];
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
  // Dismissal is persisted against the authenticated account by the backend.
  // Avoid device-global storage that could leak one account's preference to another.
  await trackCampaignInteraction(campaignId, 'DISMISS', placement);
}
