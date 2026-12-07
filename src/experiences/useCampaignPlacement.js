import { useCallback, useEffect, useState } from 'react';
import { fetchCampaignPlacement, dismissCampaign, trackCampaignInteraction } from './campaignService';

export default function useCampaignPlacement(pageKey, slotKey) {
  const [campaigns, setCampaigns] = useState([]);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!pageKey || !slotKey) return;
    setLoading(true);
    const rows = await fetchCampaignPlacement(pageKey, slotKey);
    setCampaigns(rows);
    setLoading(false);
  }, [pageKey, slotKey]);

  useEffect(() => {
    let active = true;
    if (!pageKey || !slotKey) return undefined;
    setLoading(true);
    fetchCampaignPlacement(pageKey, slotKey).then((rows) => {
      if (active) setCampaigns(rows);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [pageKey, slotKey]);

  const dismiss = useCallback(async (campaignId) => {
    setCampaigns((current) => current.filter((item) => item.id !== campaignId));
    await dismissCampaign(campaignId, `${pageKey}/${slotKey}`);
  }, [pageKey, slotKey]);

  const track = useCallback((campaignId, type) => {
    void trackCampaignInteraction(campaignId, type, `${pageKey}/${slotKey}`);
  }, [pageKey, slotKey]);

  return { campaigns, loading, refresh, dismiss, track };
}
