"use client";

import React from "react";
import { useI18n } from "@/i18n";

export interface FeaturedStatusPreset {
  key: string;
  labels: {
    hy: string;
    ru: string;
    en: string;
  };
  adminLabel: string;
  bgColor: string;
  foldColor: string;
}

/**
 * Built-in status presets for featured/promoted listings managed via /admin-secure.
 * Uses #00c85373 translucent emerald tint as the primary Featured/Recommended ribbon color.
 */
export const FEATURED_STATUS_PRESETS: FeaturedStatusPreset[] = [
  {
    key: "vip",
    labels: { hy: "VIP", ru: "VIP", en: "VIP" },
    adminLabel: "VIP",
    bgColor: "#00c85373",
    foldColor: "#00963f66",
  },
  {
    key: "recommended",
    labels: { hy: "Առաջարկվող", ru: "Рекомендуем", en: "Featured" },
    adminLabel: "Առաջարկվող",
    bgColor: "#00c85373",
    foldColor: "#00963f66",
  },
  {
    key: "top",
    labels: { hy: "ԹՈՓ", ru: "ТОП", en: "TOP" },
    adminLabel: "ԹՈՓ (TOP)",
    bgColor: "#d97706",
    foldColor: "#78350f",
  },
  {
    key: "hot",
    labels: { hy: "ՇՏԱՊ", ru: "СРОЧНО", en: "HOT" },
    adminLabel: "ՇՏԱՊ (HOT)",
    bgColor: "#dc2626",
    foldColor: "#7f1d1d",
  },
  {
    key: "new",
    labels: { hy: "ՆՈՐ", ru: "НОВОЕ", en: "NEW" },
    adminLabel: "ՆՈՐ (NEW)",
    bgColor: "#059669",
    foldColor: "#064e3b",
  },
  {
    key: "discount",
    labels: { hy: "ԱԿՑԻԱ", ru: "АКЦИЯ", en: "DEAL" },
    adminLabel: "ԱԿՑԻԱ (DEAL)",
    bgColor: "#0284c7",
    foldColor: "#0c4a6e",
  },
];

export interface FeaturedBadgeInfo {
  active?: boolean;
  expiresAt?: string;
  order?: number;
  status?: string;
  statusLabel?: string;
  badgeColor?: string;
  foldColor?: string;
}

function normalizeLegacyRibbonColor(color?: string): string | undefined {
  if (!color) return undefined;
  const normalized = color.trim().toLowerCase();
  if (
    normalized === "#6d28d9" ||
    normalized === "#7c3aed" ||
    normalized === "#00c85333"
  ) {
    return "#00c85373";
  }
  if (normalized === "#3e1c96") return "#00963f66";
  return color;
}

export function resolveFeaturedStatusDisplay(
  featuredSlider?: FeaturedBadgeInfo | null,
  locale: string = "hy",
  hasPaidPromo?: boolean
): { label: string; bgColor: string; foldColor: string } | null {
  const now = Date.now();
  const isSliderActive = Boolean(
    featuredSlider?.active &&
      (!featuredSlider.expiresAt || new Date(featuredSlider.expiresAt).getTime() > now)
  );

  const statusKey = featuredSlider?.status;

  // Explicitly configured featured status on the listing
  if (isSliderActive && statusKey && statusKey !== "none") {
    const preset = FEATURED_STATUS_PRESETS.find((p) => p.key === statusKey);
    const lang = locale === "hy" || locale === "ru" ? locale : "en";
    const customLabel = featuredSlider?.statusLabel?.trim();
    const label = customLabel || preset?.labels[lang] || preset?.labels.hy || statusKey;
    const bgColor =
      normalizeLegacyRibbonColor(featuredSlider?.badgeColor) || preset?.bgColor || "#00c85373";
    const foldColor =
      normalizeLegacyRibbonColor(featuredSlider?.foldColor) || preset?.foldColor || "#00963f66";
    return { label, bgColor, foldColor };
  }

  // Respect explicit "none" set by admin on active featured items
  if (isSliderActive && statusKey === "none" && !hasPaidPromo) {
    return null;
  }

  // Fallback for self-serve paid promotions without a custom admin status
  if (hasPaidPromo && statusKey !== "none") {
    const lang = locale === "hy" || locale === "ru" ? locale : "en";
    const fallbackPreset = FEATURED_STATUS_PRESETS[1]; // recommended
    return {
      label: fallbackPreset.labels[lang],
      bgColor: "#00c85373",
      foldColor: "#00963f66",
    };
  }

  return null;
}

/**
 * Folded 3D corner status ribbon with -10px left wrap and folded corner ear.
 */
export default function StatusRibbon({
  label,
  bgColor = "#00c85373",
  foldColor = "#00963f66",
  topClassName = "top-3",
}: {
  label: string;
  bgColor?: string;
  foldColor?: string;
  topClassName?: string;
}) {
  const resolvedBg = normalizeLegacyRibbonColor(bgColor) || "#00c85373";
  const resolvedFold = normalizeLegacyRibbonColor(foldColor) || "#00963f66";

  return (
    <div
      className={`pointer-events-none select-none absolute ${topClassName} -left-[10px] z-30`}
    >
      <div
        className="relative inline-flex items-center px-3.5 py-1 pl-4 text-white text-[11px] font-extrabold tracking-wide leading-tight rounded-r-full shadow-md backdrop-blur-sm"
        style={{ backgroundColor: resolvedBg }}
      >
        <span>{label}</span>
        <div
          className="w-0 h-0 border-l-[10px] border-r-[0px] border-b-[10px] border-l-transparent border-r-transparent rotate-[270deg] absolute left-0 bottom-[-10px]"
          style={{ borderBottomColor: resolvedFold }}
        />
      </div>
    </div>
  );
}

/**
 * Locale-aware wrapper reading active language from useI18n() for listing cards.
 */
export function ListingStatusRibbon({
  featuredSlider,
  hasPaidPromo,
  topClassName,
}: {
  featuredSlider?: FeaturedBadgeInfo | null;
  hasPaidPromo?: boolean;
  topClassName?: string;
}) {
  const { locale } = useI18n();
  const resolved = resolveFeaturedStatusDisplay(featuredSlider, locale, hasPaidPromo);
  if (!resolved) return null;

  return (
    <StatusRibbon
      label={resolved.label}
      bgColor={resolved.bgColor}
      foldColor={resolved.foldColor}
      topClassName={topClassName}
    />
  );
}
