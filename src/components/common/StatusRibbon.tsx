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
 * Uses #3e1c96 as the primary purple under-fold shadow color.
 */
export const FEATURED_STATUS_PRESETS: FeaturedStatusPreset[] = [
  {
    key: "vip",
    labels: { hy: "VIP", ru: "VIP", en: "VIP" },
    adminLabel: "VIP",
    bgColor: "#6d28d9",
    foldColor: "#3e1c96",
  },
  {
    key: "recommended",
    labels: { hy: "Առաջարկվող", ru: "Рекомендуем", en: "Featured" },
    adminLabel: "Առաջարկվող",
    bgColor: "#7c3aed",
    foldColor: "#3e1c96",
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
    const bgColor = featuredSlider?.badgeColor || preset?.bgColor || "#6d28d9";
    const foldColor = featuredSlider?.foldColor || preset?.foldColor || "#3e1c96";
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
      bgColor: "#6d28d9",
      foldColor: "#3e1c96",
    };
  }

  return null;
}

/**
 * Folded 3D corner status ribbon with -10px left wrap and folded corner ear.
 */
export default function StatusRibbon({
  label,
  bgColor = "#6d28d9",
  foldColor = "#3e1c96",
  topClassName = "top-3",
}: {
  label: string;
  bgColor?: string;
  foldColor?: string;
  topClassName?: string;
}) {
  const isDefaultFold = foldColor.toLowerCase() === "#3e1c96";

  return (
    <div
      className={`pointer-events-none select-none absolute ${topClassName} -left-[10px] z-30`}
    >
      <div
        className="relative inline-flex items-center px-3.5 py-1 pl-4 text-white text-[11px] font-extrabold tracking-wide leading-tight rounded-r-full shadow-md"
        style={{ backgroundColor: bgColor }}
      >
        <span>{label}</span>
        <div
          className={`w-0 h-0 border-l-[10px] border-r-[0px] border-b-[10px] border-l-transparent border-r-transparent rotate-[270deg] absolute left-0 bottom-[-10px] ${
            isDefaultFold ? "border-b-[#3e1c96]" : ""
          }`}
          style={!isDefaultFold ? { borderBottomColor: foldColor } : undefined}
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
