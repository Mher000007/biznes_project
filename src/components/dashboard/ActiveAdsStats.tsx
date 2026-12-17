"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Megaphone,
  Eye,
  MousePointerClick,
  TrendingUp,
  Clock,
  AlertTriangle,
  ArrowUpRight,
  Sparkles,
  SlidersHorizontal,
  RotateCcw,
  ChevronDown,
  Crown,
} from "lucide-react";
import { useI18n } from "@/i18n";
import PromotionSettingsModal from "@/components/dashboard/PromotionSettingsModal";
import {
  SECTION_FALLBACK_TITLES,
  formatRemainingDuration,
  isPromoActive,
  isPromoExpired,
  type PromoLang,
} from "@/lib/promotionUtils";

interface ActiveAdsStatsProps {
  business: any | null;
  onExpiryDetected?: () => void;
  onBusinessUpdated?: (updatedBusiness: any) => void;
}

export default function ActiveAdsStats({
  business,
  onExpiryDetected,
  onBusinessUpdated,
}: ActiveAdsStatsProps) {
  const { locale } = useI18n();
  const lang: PromoLang = locale === "hy" || locale === "ru" ? locale : "en";
  const [nowTs, setNowTs] = useState<number>(() => Date.now());
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "expired">("all");
  const [isExpanded, setIsExpanded] = useState<boolean>(true);
  const [editingTarget, setEditingTarget] = useState<{
    promo: any;
    reactivate?: boolean;
  } | null>(null);

  useEffect(() => {
    const promos = Array.isArray(business?.promotions) ? business.promotions : [];
    const nowMs = Date.now();
    setNowTs(nowMs);

    const upcomingExpiries = promos
      .filter((p: any) => p?.active && p?.expiresAt)
      .map((p: any) => new Date(p.expiresAt).getTime())
      .filter((ms: number) => ms > nowMs);

    const interval = setInterval(() => {
      setNowTs(Date.now());
    }, 60_000);

    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    if (upcomingExpiries.length > 0) {
      const nextMs = Math.min(...upcomingExpiries);
      const delay = nextMs - nowMs + 500;
      if (delay > 0 && delay <= 86_400_000) {
        timeoutId = setTimeout(() => {
          setNowTs(Date.now());
          onExpiryDetected?.();
        }, delay);
      }
    }

    return () => {
      clearInterval(interval);
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, [business?.promotions, onExpiryDetected]);

  const {
    activeCampaigns,
    expiredCampaigns,
    expiredNotices,
    activeImpressions,
    activeClicks,
    lifetimeImpressions,
    lifetimeClicks,
    activeSpend,
    ctr,
    nearestRemainingLabel,
  } = useMemo(() => {
    const rawPromos: any[] = Array.isArray(business?.promotions) ? business.promotions : [];

    const activeList = rawPromos.filter((p) => isPromoActive(p, nowTs));

    const combined = [...activeList];
    const hasActiveType = (types: string[]) => combined.some((p) => types.includes(p.type));

    const appendSectionFallback = (
      sectionKey: "premiumSlider" | "featuredSlider" | "menuShowcase" | "discoverBoost",
      type: keyof typeof SECTION_FALLBACK_TITLES,
      coverTypes: string[]
    ) => {
      const sec = business?.[sectionKey];
      if (!sec?.active) return;
      if (sec.expiresAt && new Date(sec.expiresAt).getTime() <= nowTs) return;
      if (hasActiveType(coverTypes)) return;
      combined.push({
        _id: `section-${sectionKey}`,
        type,
        title: SECTION_FALLBACK_TITLES[type][lang],
        startsAt: business?.updatedAt || new Date(nowTs).toISOString(),
        expiresAt: sec.expiresAt || null,
        pricePaid: 0,
        grantedByAdmin: true,
        grantedByRole: sec.grantedByRole || "admin",
        grantedByName: sec.grantedByName,
        impressions: 0,
        clicks: 0,
        active: true,
      });
    };

    appendSectionFallback("premiumSlider", "premium_logo_slider", [
      "premium_logo_slider",
      "vip_package",
      "hero_banner",
    ]);
    appendSectionFallback("featuredSlider", "recommended_restaurant", [
      "recommended_restaurant",
      "vip_package",
      "hero_banner",
    ]);
    appendSectionFallback("menuShowcase", "menu_showcase_logo", [
      "menu_showcase_logo",
      "vip_package",
      "hero_banner",
    ]);
    appendSectionFallback("discoverBoost", "discover_badge_map", [
      "discover_badge_map",
      "vip_package",
      "hero_banner",
    ]);

    const expiredNoticesList = rawPromos.filter(
      (p) => !p?.dismissedNotice && isPromoExpired(p, nowTs)
    );

    const hasActiveReplacement = (promo: any) =>
      combined.some((act) => {
        if (act.type !== promo.type) return false;
        if (promo.type === "menu_dish_ad") {
          return String(act.targetItemId || act.targetItemName || "") ===
            String(promo.targetItemId || promo.targetItemName || "");
        }
        return true;
      });

    // Deduplicate expired/stopped promotions by placement+target unless not superseded by an active promo
    const inactiveSeenKeys = new Set<string>();
    const inactiveList = rawPromos
      .filter((p) => !isPromoActive(p, nowTs))
      .sort(
        (a, b) =>
          new Date(b.expiredAt || b.cancelledAt || b.expiresAt || 0).getTime() -
          new Date(a.expiredAt || a.cancelledAt || a.expiresAt || 0).getTime()
      )
      .filter((p) => {
        if (p?.dismissedNotice && hasActiveReplacement(p)) return false;
        const dedupKey = `${p.type}:${p.targetItemId || p.targetItemName || ""}`;
        if (hasActiveReplacement(p) && inactiveSeenKeys.has(dedupKey)) return false;
        if (p?.dismissedNotice && inactiveSeenKeys.has(dedupKey)) return false;
        inactiveSeenKeys.add(dedupKey);
        return true;
      });

    const actImp = combined.reduce((sum, p) => sum + (Number(p.impressions) || 0), 0);
    const actClk = combined.reduce((sum, p) => sum + (Number(p.clicks) || 0), 0);
    const lifeImp = rawPromos.reduce((sum, p) => sum + (Number(p.impressions) || 0), 0);
    const lifeClk = rawPromos.reduce((sum, p) => sum + (Number(p.clicks) || 0), 0);
    const spend = combined.reduce((sum, p) => sum + (Number(p.pricePaid) || 0), 0);

    const basisImp = combined.length > 0 ? actImp : lifeImp;
    const basisClk = combined.length > 0 ? actClk : lifeClk;
    const computedCtr = basisImp > 0 ? ((basisClk / basisImp) * 100).toFixed(1) : "0.0";

    const validExpiries = combined
      .filter((p) => p.expiresAt)
      .map((p) => new Date(p.expiresAt).getTime())
      .filter((ms) => ms > nowTs);

    let nearest = "";
    if (validExpiries.length > 0) {
      nearest = formatRemainingDuration(new Date(Math.min(...validExpiries)), lang, nowTs);
    }

    return {
      activeCampaigns: combined,
      expiredCampaigns: inactiveList,
      expiredNotices: expiredNoticesList,
      activeImpressions: actImp,
      activeClicks: actClk,
      lifetimeImpressions: lifeImp,
      lifetimeClicks: lifeClk,
      activeSpend: spend,
      ctr: computedCtr,
      nearestRemainingLabel: nearest,
    };
  }, [business, nowTs, lang]);

  if (!business) return null;

  const displayedImpressions = activeCampaigns.length > 0 ? activeImpressions : lifetimeImpressions;
  const displayedClicks = activeCampaigns.length > 0 ? activeClicks : lifetimeClicks;

  const labels = {
    hy: {
      title: "Գովազդների վիճակագրություն և կառավարում",
      subtitle: "Հետևեք ակտիվ և ավարտված գովազդներին և փոփոխեք յուրաքանչյուրի կարգավորումներն անհատական։",
      manage: "Բոլոր գովազդները",
      activeAds: "Ակտիվ գովազդներ",
      impressions: "Ցուցադրումներ",
      clicks: "Սեղմումներ",
      ctr: "Արդյունավետություն (CTR)",
      noActiveSub:
        expiredCampaigns.length > 0
          ? `${expiredCampaigns.length} ավարտված գովազդ`
          : "Ակտիվ գովազդ չկա",
      activeWithExpiredSub: (nearest: string, expCount: number) =>
        expCount > 0 ? `${nearest || "Ակտիվ"} · ${expCount} ավարտված` : nearest || "Ակտիվ",
      impSub: activeCampaigns.length > 0 ? "Ընթացիկ ցուցադրումներ" : "Պատմական ընդհանուր",
      clicksSub: activeCampaigns.length > 0 ? "Անցումներ գովազդից" : "Պատմական անցումներ",
      budgetHint: activeSpend > 0 ? `Բյուջե՝ ${activeSpend.toLocaleString()} ֏` : "Սեղմում / ցուցադրում հարաբերակցություն",
      expiredAlert:
        expiredNotices.length === 1
          ? "1 գովազդի ժամկետը ավարտվել է և այն ավտոմատ անջատվել է։"
          : `${expiredNotices.length} գովազդի ժամկետը ավարտվել է և դրանք ավտոմատ անջատվել են։`,
      renewCta: "Նորից միացնել / Կարգավորել",
      tabAll: "Բոլորը",
      tabActive: "Ակտիվ",
      tabExpired: "Ավարտված",
      until: "Մինչև",
      endedAt: "Ավարտվել է",
      stoppedLabel: "Ցուցադրումը դադարեցված է",
      expiredBadge: "Ժամկետը սպառվել է · Անջատված է",
      pausedBadge: "Կանգնեցված է · Անջատված է",
      editSettings: "Կարգավորել",
      reactivateBtn: "Նորից միացնել",
      emptyTitle: "Այս պահին գովազդ չունեք",
      emptyDesc: "Միացրեք գովազդային տեղադրումներ՝ հայտնվելու գլխավոր էջում, մենյուներում և քարտեզի վերևում։",
      launchCta: "Միացնել գովազդ",
      ongoing: "Ակտիվ",
      specialOffer: "Հատուկ առաջարկ",
      adminFree: "Անվճար (Ադմին)",
      ownerBadge: "Հիմնական Ադմին",
      staffBadge: "Աշխատակից",
      ownerActivatedPill: "Հիմնական Ադմինի կողմից ակտիվացված",
      collapse: "Ծածկել",
      expand: "Բացել",
      emptyFilter: "Այս բաժնում գովազդներ չկան",
    },
    ru: {
      title: "Статистика и управление рекламой",
      subtitle: "Отслеживайте активные и завершённые объявления и настраивайте каждое индивидуально.",
      manage: "Все объявления",
      activeAds: "Активные объявления",
      impressions: "Показы",
      clicks: "Клики",
      ctr: "Эффективность (CTR)",
      noActiveSub:
        expiredCampaigns.length > 0
          ? `${expiredCampaigns.length} завершённых`
          : "Нет активных объявлений",
      activeWithExpiredSub: (nearest: string, expCount: number) =>
        expCount > 0 ? `${nearest || "Активна"} · ${expCount} заверш.` : nearest || "Активна",
      impSub: activeCampaigns.length > 0 ? "Текущие показы" : "Всего за всё время",
      clicksSub: activeCampaigns.length > 0 ? "Переходы по рекламе" : "Всего кликов",
      budgetHint: activeSpend > 0 ? `Бюджет: ${activeSpend.toLocaleString()} ֏` : "Конверсия кликов в показы",
      expiredAlert:
        expiredNotices.length === 1
          ? "Срок 1 объявления истёк, и оно автоматически отключено."
          : `Срок ${expiredNotices.length} объявлений истёк, и они автоматически отключены.`,
      renewCta: "Продлить / Настроить",
      tabAll: "Все",
      tabActive: "Активные",
      tabExpired: "Завершённые",
      until: "До",
      endedAt: "Завершена",
      stoppedLabel: "Показ остановлен",
      expiredBadge: "Срок истёк · Отключена",
      pausedBadge: "Остановлена · Отключена",
      editSettings: "Настроить",
      reactivateBtn: "Продлить",
      emptyTitle: "Сейчас нет объявлений",
      emptyDesc: "Включите продвижение, чтобы выделиться на главной, в меню и в каталоге.",
      launchCta: "Запустить рекламу",
      ongoing: "Активна",
      specialOffer: "Спецпредложение",
      adminFree: "Бесплатно (Админ)",
      ownerBadge: "Главный Админ",
      staffBadge: "Сотрудник",
      ownerActivatedPill: "Активировано Главным Админом",
      collapse: "Свернуть",
      expand: "Развернуть",
      emptyFilter: "В этом разделе нет объявлений",
    },
    en: {
      title: "Ads Statistics & Settings",
      subtitle: "Monitor active and expired placements and customize each ad individually.",
      manage: "Manage All Ads",
      activeAds: "Active Ads",
      impressions: "Impressions",
      clicks: "Clicks",
      ctr: "Click Rate (CTR)",
      noActiveSub:
        expiredCampaigns.length > 0 ? `${expiredCampaigns.length} ended` : "No active campaigns",
      activeWithExpiredSub: (nearest: string, expCount: number) =>
        expCount > 0 ? `${nearest || "Active"} · ${expCount} ended` : nearest || "Active",
      impSub: activeCampaigns.length > 0 ? "Live ad views" : "Historical views",
      clicksSub: activeCampaigns.length > 0 ? "Ad clicks to profile" : "Historical clicks",
      budgetHint: activeSpend > 0 ? `Budget: ${activeSpend.toLocaleString()} ֏` : "Click-to-impression ratio",
      expiredAlert:
        expiredNotices.length === 1
          ? "1 ad placement has expired and was automatically turned off."
          : `${expiredNotices.length} ad placements have expired and were automatically turned off.`,
      renewCta: "Renew / Configure",
      tabAll: "All",
      tabActive: "Active",
      tabExpired: "Expired",
      until: "Until",
      endedAt: "Ended",
      stoppedLabel: "Ad stopped",
      expiredBadge: "Expired · Turned off",
      pausedBadge: "Paused · Turned off",
      editSettings: "Settings",
      reactivateBtn: "Renew",
      emptyTitle: "No promotions yet",
      emptyDesc: "Activate ad placements to boost visibility on the homepage, menus, and map.",
      launchCta: "Launch Ads",
      ongoing: "Active",
      specialOffer: "Special Offer",
      adminFree: "Admin Free",
      ownerBadge: "Main Admin",
      staffBadge: "Team Staff",
      ownerActivatedPill: "Activated by Main Admin",
      collapse: "Collapse",
      expand: "Expand",
      emptyFilter: "No ads in this filter",
    },
  }[lang];

  const totalCampaignsCount = activeCampaigns.length + expiredCampaigns.length;
  const visibleActive = statusFilter === "expired" ? [] : activeCampaigns;
  const visibleExpired = statusFilter === "active" ? [] : expiredCampaigns;
  const hasOwnerActivatedFeatures = Boolean(
    business?.ownerActivatedAt ||
    business?.approvedByRole === "admin" ||
    business?.premiumSlider?.grantedByRole === "admin" ||
    business?.featuredSlider?.grantedByRole === "admin" ||
    business?.menuShowcase?.grantedByRole === "admin" ||
    business?.discoverBoost?.grantedByRole === "admin" ||
    activeCampaigns.some((p: any) => p?.grantedByAdmin && p?.grantedByRole !== "staff")
  );

  const handleBusinessSync = (updatedBusiness: any) => {
    if (onBusinessUpdated) {
      onBusinessUpdated(updatedBusiness);
    } else {
      onExpiryDetected?.();
    }
  };

  return (
    <section className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-5 sm:p-6 mb-8 shadow-sm">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <button
          type="button"
          onClick={() => setIsExpanded((prev) => !prev)}
          aria-expanded={isExpanded}
          className="text-left flex-1 min-w-0 cursor-pointer group"
        >
          <div className="flex items-center flex-wrap gap-2">
            <h3 className="text-base font-bold flex items-center gap-2 text-[hsl(var(--foreground))]">
              <Megaphone className="w-4 h-4 text-emerald-500 shrink-0" />
              <span>{labels.title}</span>
            </h3>
            {hasOwnerActivatedFeatures && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/35 text-[10px] font-extrabold shadow-sm">
                <Crown className="w-3 h-3 text-amber-500 shrink-0" />
                <span>{labels.ownerActivatedPill}</span>
              </span>
            )}
            {totalCampaignsCount > 0 && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 text-[11px] font-bold tabular-nums">
                {activeCampaigns.length} {labels.tabActive.toLowerCase()}
                {expiredCampaigns.length > 0 ? ` · ${expiredCampaigns.length} ${labels.tabExpired.toLowerCase()}` : ""}
              </span>
            )}
            {expiredNotices.length > 0 && !isExpanded && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                <AlertTriangle className="w-3 h-3" />
                {expiredNotices.length}
              </span>
            )}
          </div>
          <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5">{labels.subtitle}</p>
        </button>

        <div className="flex items-center gap-2.5 shrink-0">
          <Link
            href="/dashboard/ads"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline shrink-0"
          >
            <span>{labels.manage}</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>

          <button
            type="button"
            onClick={() => setIsExpanded((prev) => !prev)}
            aria-expanded={isExpanded}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))]/70 hover:bg-[hsl(var(--muted))] text-xs font-semibold text-[hsl(var(--foreground))] transition-colors cursor-pointer shrink-0"
          >
            <span>{isExpanded ? labels.collapse : labels.expand}</span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform duration-200 ${isExpanded ? "rotate-180" : "rotate-0"
                }`}
            />
          </button>
        </div>
      </div>

      {isExpanded && (
        <div className="space-y-5 pt-5">

          {expiredNotices.length > 0 && (
            <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
              <div className="flex items-center gap-2.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
                <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                <span>{labels.expiredAlert}</span>
              </div>
              <button
                type="button"
                onClick={() =>
                  setEditingTarget({ promo: expiredNotices[0], reactivate: true })
                }
                className="inline-flex items-center gap-1 text-xs font-bold text-amber-700 dark:text-amber-300 hover:underline shrink-0 cursor-pointer"
              >
                <span>{labels.renewCta}</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* 4 Summary Metrics */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))]/60 p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="p-2 rounded-lg bg-emerald-500/10 text-emerald-500">
                  <Megaphone className="w-4 h-4" />
                </span>
                {activeCampaigns.length > 0 && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    Live
                  </span>
                )}
              </div>
              <div className="text-2xl font-bold tabular-nums">{activeCampaigns.length}</div>
              <div className="text-xs font-medium text-[hsl(var(--foreground))] mt-0.5">{labels.activeAds}</div>
              <div className="text-[11px] text-[hsl(var(--muted-foreground))] mt-0.5 truncate">
                {activeCampaigns.length > 0
                  ? labels.activeWithExpiredSub(nearestRemainingLabel, expiredCampaigns.length)
                  : labels.noActiveSub}
              </div>
            </div>

            <div className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))]/60 p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="p-2 rounded-lg bg-cyan-500/10 text-cyan-500">
                  <Eye className="w-4 h-4" />
                </span>
              </div>
              <div className="text-2xl font-bold tabular-nums">{displayedImpressions.toLocaleString()}</div>
              <div className="text-xs font-medium text-[hsl(var(--foreground))] mt-0.5">{labels.impressions}</div>
              <div className="text-[11px] text-[hsl(var(--muted-foreground))] mt-0.5 truncate">
                {labels.impSub}
              </div>
            </div>

            <div className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))]/60 p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="p-2 rounded-lg bg-blue-500/10 text-blue-500">
                  <MousePointerClick className="w-4 h-4" />
                </span>
              </div>
              <div className="text-2xl font-bold tabular-nums">{displayedClicks.toLocaleString()}</div>
              <div className="text-xs font-medium text-[hsl(var(--foreground))] mt-0.5">{labels.clicks}</div>
              <div className="text-[11px] text-[hsl(var(--muted-foreground))] mt-0.5 truncate">
                {labels.clicksSub}
              </div>
            </div>

            <div className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))]/60 p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="p-2 rounded-lg bg-amber-500/10 text-amber-500">
                  <TrendingUp className="w-4 h-4" />
                </span>
              </div>
              <div className="text-2xl font-bold tabular-nums">{ctr}%</div>
              <div className="text-xs font-medium text-[hsl(var(--foreground))] mt-0.5">{labels.ctr}</div>
              <div className="text-[11px] text-[hsl(var(--muted-foreground))] mt-0.5 truncate">
                {labels.budgetHint}
              </div>
            </div>
          </div>

          {/* Filter Pills when both/any campaigns exist */}
          {totalCampaignsCount > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1 p-1 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))]/60">
                <button
                  type="button"
                  onClick={() => setStatusFilter("all")}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer tabular-nums ${statusFilter === "all"
                    ? "bg-emerald-500 text-white shadow-sm"
                    : "text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
                    }`}
                >
                  {labels.tabAll} ({totalCampaignsCount})
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter("active")}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer tabular-nums ${statusFilter === "active"
                    ? "bg-emerald-500 text-white shadow-sm"
                    : "text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
                    }`}
                >
                  {labels.tabActive} ({activeCampaigns.length})
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter("expired")}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer tabular-nums ${statusFilter === "expired"
                    ? "bg-red-500 text-white shadow-sm"
                    : "text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
                    }`}
                >
                  {labels.tabExpired} ({expiredCampaigns.length})
                </button>
              </div>
            </div>
          )}

          {/* Per-Placement Breakdown (Active & Expired) */}
          {totalCampaignsCount > 0 ? (
            <div className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))]/40 divide-y divide-[hsl(var(--border))]/70 max-h-[380px] sm:max-h-[420px] overflow-y-auto overscroll-contain">
              {visibleActive.length === 0 && visibleExpired.length === 0 && (
                <div className="px-4 py-8 text-center text-xs text-[hsl(var(--muted-foreground))]">
                  {labels.emptyFilter}
                </div>
              )}
              {visibleActive.map((promo: any) => {
                const imp = Number(promo.impressions || 0);
                const clk = Number(promo.clicks || 0);
                const rowCtr = imp > 0 ? ((clk / imp) * 100).toFixed(1) : "0.0";
                const expiresMs = promo.expiresAt ? new Date(promo.expiresAt).getTime() : null;
                const startsMs = promo.startsAt ? new Date(promo.startsAt).getTime() : null;
                const totalMs =
                  expiresMs && startsMs && expiresMs > startsMs
                    ? expiresMs - startsMs
                    : (Number(promo.durationDays) || 14) * 86_400_000;
                const remainingMs = expiresMs ? Math.max(0, expiresMs - nowTs) : null;
                const pctRemaining =
                  remainingMs !== null ? Math.max(4, Math.min(100, Math.round((remainingMs / totalMs) * 100))) : 100;

                const remLabel = formatRemainingDuration(promo.expiresAt, lang, nowTs) || labels.ongoing;
                const isExpiringSoon = remainingMs !== null && remainingMs <= 2 * 86_400_000;

                return (
                  <div
                    key={promo._id}
                    className="px-4 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                        <span className="text-xs sm:text-sm font-bold text-[hsl(var(--foreground))] truncate">
                          {promo.title}
                        </span>
                        {promo.badgeLabel && (
                          <span className="px-2 py-0.5 rounded-full bg-cyan-500/12 text-cyan-700 dark:text-cyan-300 text-[10px] font-bold">
                            {promo.badgeLabel}
                          </span>
                        )}
                        {promo.specialPrice ? (
                          <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[10px] font-bold tabular-nums">
                            {labels.specialOffer} · {Number(promo.specialPrice).toLocaleString()} ֏
                          </span>
                        ) : null}
                        {promo.grantedByAdmin && Number(promo.pricePaid || 0) === 0 && (
                          promo.grantedByRole === "staff" ? (
                            <span className="px-2 py-0.5 rounded-full bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 border border-indigo-500/25 text-[10px] font-bold">
                              {labels.staffBadge}
                              {promo.grantedByName ? ` · ${promo.grantedByName}` : ""}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/35 text-[10px] font-extrabold">
                              <Crown className="w-3 h-3 text-amber-500 shrink-0" />
                              <span>{labels.ownerBadge}</span>
                            </span>
                          )
                        )}
                        {promo.targetItemName && promo.targetItemName !== business.name && (
                          <span className="text-xs text-[hsl(var(--muted-foreground))] truncate max-w-[220px]">
                            · {promo.targetItemName}
                          </span>
                        )}
                      </div>

                      {promo.tagline && (
                            <p className="text-[11px] text-[hsl(var(--muted-foreground))] truncate">
                              «{promo.tagline}»
                            </p>
                          )}

                          {expiresMs && remainingMs !== null && remainingMs < 3650 * 86_400_000 && (
                            <div className="flex items-center gap-3 max-w-md">
                              <div className="flex-1 h-1.5 rounded-full bg-[hsl(var(--muted))] overflow-hidden">
                                <div
                                  className={`h-full rounded-full transition-all duration-300 ${isExpiringSoon ? "bg-amber-500" : "bg-emerald-500"
                                    }`}
                                  style={{ width: `${pctRemaining}%` }}
                                />
                              </div>
                              <span
                                className={`text-[11px] font-semibold tabular-nums shrink-0 ${isExpiringSoon
                                  ? "text-amber-600 dark:text-amber-400"
                                  : "text-[hsl(var(--muted-foreground))]"
                                  }`}
                              >
                                {remLabel}
                              </span>
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-xs shrink-0">
                          <div className="inline-flex items-center gap-1.5 text-[hsl(var(--muted-foreground))] tabular-nums">
                            <Eye className="w-3.5 h-3.5 text-cyan-500" />
                            <span className="font-bold text-[hsl(var(--foreground))]">{imp.toLocaleString()}</span>
                            <span className="hidden sm:inline">{labels.impressions}</span>
                          </div>
                          <div className="inline-flex items-center gap-1.5 text-[hsl(var(--muted-foreground))] tabular-nums">
                            <MousePointerClick className="w-3.5 h-3.5 text-emerald-500" />
                            <span className="font-bold text-[hsl(var(--foreground))]">{clk.toLocaleString()}</span>
                            <span className="hidden sm:inline">{labels.clicks}</span>
                          </div>
                          <span className="px-2 py-0.5 rounded-md bg-[hsl(var(--muted))] font-bold tabular-nums text-[11px]">
                            CTR {rowCtr}%
                          </span>
                          {expiresMs && remainingMs !== null && remainingMs < 3650 * 86_400_000 && (
                            <span className="inline-flex items-center gap-1 text-[11px] text-[hsl(var(--muted-foreground))] tabular-nums">
                              <Clock className="w-3 h-3" />
                              {labels.until} {new Date(promo.expiresAt).toLocaleDateString()}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => setEditingTarget({ promo, reactivate: false })}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--card))] hover:border-emerald-500/50 hover:text-emerald-600 dark:hover:text-emerald-400 text-xs font-semibold transition-colors cursor-pointer"
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5" />
                            <span>{labels.editSettings}</span>
                          </button>
                        </div>
                      </div>
                      );
              })}

                      {visibleExpired.map((promo: any) => {
                        const imp = Number(promo.impressions || 0);
                        const clk = Number(promo.clicks || 0);
                        const rowCtr = imp > 0 ? ((clk / imp) * 100).toFixed(1) : "0.0";
                        const expiredFlag = isPromoExpired(promo, nowTs);
                        const endedDate = promo.expiredAt || promo.cancelledAt || promo.expiresAt;

                        return (
                          <div
                            key={`dash-exp-${promo._id}`}
                            className="px-4 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-red-500/[0.03] dark:bg-red-500/[0.055]"
                          >
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span
                                  className={`w-2 h-2 rounded-full shrink-0 ${expiredFlag ? "bg-red-500" : "bg-slate-400"
                                    }`}
                                />
                                <span className="text-xs sm:text-sm font-bold text-[hsl(var(--foreground))]/85 truncate">
                                  {promo.title}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${expiredFlag
                                    ? "bg-red-500/12 text-red-600 dark:text-red-400 border border-red-500/20"
                                    : "bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))]"
                                    }`}
                                >
                                  {expiredFlag ? labels.expiredBadge : labels.pausedBadge}
                                </span>
                                {promo.specialPrice ? (
                                  <span className="px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-300 text-[10px] font-bold tabular-nums">
                                    {Number(promo.specialPrice).toLocaleString()} ֏
                                  </span>
                                ) : null}
                                {promo.grantedByAdmin && Number(promo.pricePaid || 0) === 0 && (
                                  promo.grantedByRole === "staff" ? (
                                    <span className="px-2 py-0.5 rounded-full bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 border border-indigo-500/25 text-[10px] font-bold">
                                      {labels.staffBadge}
                                      {promo.grantedByName ? ` · ${promo.grantedByName}` : ""}
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/35 text-[10px] font-extrabold">
                                      <Crown className="w-3 h-3 text-amber-500 shrink-0" />
                                      <span>{labels.ownerBadge}</span>
                                    </span>
                                  )
                                )}
                                {promo.targetItemName && promo.targetItemName !== business.name && (
                                  <span className="text-xs text-[hsl(var(--muted-foreground))] truncate max-w-[220px]">
                                    · {promo.targetItemName}
                                  </span>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[hsl(var(--muted-foreground))]">
                                {endedDate && (
                                  <span className="inline-flex items-center gap-1 text-red-600/90 dark:text-red-400/90 font-medium tabular-nums">
                                    <Clock className="w-3 h-3" />
                                    {labels.endedAt} {new Date(endedDate).toLocaleDateString()} · {labels.stoppedLabel}
                                  </span>
                                )}
                                {promo.tagline && <span className="truncate">«{promo.tagline}»</span>}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3.5 text-xs shrink-0">
                              <div className="inline-flex items-center gap-1.5 text-[hsl(var(--muted-foreground))] tabular-nums">
                                <Eye className="w-3.5 h-3.5 text-cyan-500" />
                                <span className="font-bold text-[hsl(var(--foreground))]">{imp.toLocaleString()}</span>
                              </div>
                              <div className="inline-flex items-center gap-1.5 text-[hsl(var(--muted-foreground))] tabular-nums">
                                <MousePointerClick className="w-3.5 h-3.5 text-emerald-500" />
                                <span className="font-bold text-[hsl(var(--foreground))]">{clk.toLocaleString()}</span>
                              </div>
                              <span className="px-2 py-0.5 rounded-md bg-[hsl(var(--muted))] font-bold tabular-nums text-[11px]">
                                CTR {rowCtr}%
                              </span>
                              <button
                                type="button"
                                onClick={() => setEditingTarget({ promo, reactivate: false })}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--card))] hover:border-emerald-500/50 hover:text-emerald-600 dark:hover:text-emerald-400 text-xs font-semibold transition-colors cursor-pointer"
                              >
                                <SlidersHorizontal className="w-3.5 h-3.5" />
                                <span>{labels.editSettings}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingTarget({ promo, reactivate: true })}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20 border border-emerald-500/25 text-xs font-semibold transition-colors cursor-pointer"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>{labels.reactivateBtn}</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    ) : (
                    <div className="rounded-xl border border-dashed border-[hsl(var(--border))] bg-[hsl(var(--background))]/40 px-4 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        <Sparkles className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                        <div>
                          <p className="text-xs font-bold text-[hsl(var(--foreground))]">{labels.emptyTitle}</p>
                          <p className="text-[11px] text-[hsl(var(--muted-foreground))] mt-0.5">{labels.emptyDesc}</p>
                        </div>
                      </div>
                      <Link
                        href="/dashboard/ads"
                        className="btn-primary px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 shrink-0 w-fit"
                      >
                        <Megaphone className="w-3.5 h-3.5" />
                        <span>{labels.launchCta}</span>
                      </Link>
                    </div>
          )}
                  </div>
                )
              }

      <PromotionSettingsModal
                  open={Boolean(editingTarget)}
                  business={business}
                  promotion={editingTarget?.promo || null}
                  startInReactivateMode={Boolean(editingTarget?.reactivate)}
                  onClose={() => setEditingTarget(null)}
                  onUpdated={handleBusinessSync}
                />
    </section>
          );
}
