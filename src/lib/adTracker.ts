"use client";

import { getApiUrl } from "@/lib/utils";

export type AdPlacementTrackType =
  | "premium_logo_slider"
  | "recommended_restaurant"
  | "menu_showcase_logo"
  | "discover_badge_map"
  | "nearby_map_slider"
  | "menu_dish_ad";

export interface AdTrackItem {
  businessId: string;
  type: AdPlacementTrackType;
  targetItemId?: string;
  targetItemName?: string;
}

const memoryTrackedImpressions = new Set<string>();

function hasSessionKey(key: string): boolean {
  if (memoryTrackedImpressions.has(key)) return true;
  if (typeof window === "undefined") return true;
  try {
    return window.sessionStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

function markSessionKey(key: string): void {
  memoryTrackedImpressions.add(key);
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(key, "1");
  } catch {
    // Ignore private-mode storage failures
  }
}

function sendTrackPayload(event: "impression" | "click", items: AdTrackItem[]): void {
  if (typeof window === "undefined" || items.length === 0) return;

  const url = `${getApiUrl()}/businesses/promotions/track`;
  const payload = JSON.stringify({ event, items });

  try {
    void fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Ignore transient network errors during analytics beacons
  }
}

export function trackAdImpressions(items: AdTrackItem[]): void {
  if (typeof window === "undefined" || !Array.isArray(items) || items.length === 0) return;

  const pathname = window.location.pathname || "/";
  const deduped: AdTrackItem[] = [];

  for (const item of items) {
    if (!item?.businessId || !item.type) continue;
    const key = `treeo_ad_imp:${pathname}:${item.businessId}:${item.type}:${item.targetItemId || item.targetItemName || ""}`;
    if (hasSessionKey(key)) continue;
    markSessionKey(key);
    deduped.push({
      businessId: item.businessId,
      type: item.type,
      ...(item.targetItemId ? { targetItemId: item.targetItemId } : {}),
      ...(item.targetItemName ? { targetItemName: item.targetItemName } : {}),
    });
  }

  for (let i = 0; i < deduped.length; i += 25) {
    sendTrackPayload("impression", deduped.slice(i, i + 25));
  }
}

export function trackAdClick(item: AdTrackItem): void {
  if (typeof window === "undefined" || !item?.businessId || !item.type) return;
  sendTrackPayload("click", [
    {
      businessId: item.businessId,
      type: item.type,
      ...(item.targetItemId ? { targetItemId: item.targetItemId } : {}),
      ...(item.targetItemName ? { targetItemName: item.targetItemName } : {}),
    },
  ]);
}
