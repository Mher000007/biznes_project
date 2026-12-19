"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import axios from "axios";
import { useI18n } from "@/i18n";
import { getApiUrl } from "@/lib/utils";
import MenuCards from "@/components/landing/MenuCards";
import menuCardsStyles from "@/components/landing/MenuCards.module.scss";
import type { FeaturedBadgeInfo } from "@/components/common/StatusRibbon";
import { trackAdClick, trackAdImpressions } from "@/lib/adTracker";
import {
  UtensilsCrossed,
  ArrowRight,
  ChefHat,
  ChevronLeft,
  ChevronRight,
  Users,
} from "lucide-react";

interface PromotedAdItem {
  id: string;
  promoId?: string;
  type: "dish" | "set" | "business" | "package";
  offerId?: string;
  pricingMode?: "per_person" | "flat_package";
  minGuests?: number;
  maxGuests?: number;
  foodCount?: number;
  servicesCount?: number;
  highlights?: string[];
  description?: string;
  name: string;
  tagline?: string;
  price: number;
  originalPrice?: number;
  specialPrice?: number;
  isSpecialOffer?: boolean;
  badgeLabel?: string;
  image?: string;
  businessId: string;
  businessName: string;
  businessSlug: string;
  businessLogo?: string;
  businessCity?: string;
  rating?: number;
  isAd: boolean;
}

export interface ShowcaseRestaurant {
  id: string;
  name: string;
  slug: string;
  logo?: string;
  coverImage?: string;
  city?: string;
  address?: string;
  locations?: { city?: string; address?: string; active?: boolean }[];
  categoryName?: string;
  shortDescription?: string;
  rating?: number;
  reviewCount?: number;
  dishesCount: number;
  setsCount: number;
  offersCount: number;
  plan?: string;
  isPromoted?: boolean;
  hasPaidPromo?: boolean;
  featuredSlider?: FeaturedBadgeInfo | null;
  hasMenuShowcasePromo?: boolean;
  hasMenuCardBadge?: boolean;
  menuShowcase?: FeaturedBadgeInfo | null;
  adTier?: string;
  sampleItems?: string[];
}

const SPOTLIGHT_AUTO_INTERVAL_MS = 5500;

export default function MenuShowcaseSection() {
  const { locale } = useI18n();
  const [loading, setLoading] = useState(true);
  const [promotedAds, setPromotedAds] = useState<PromotedAdItem[]>([]);
  const [promotedPackages, setPromotedPackages] = useState<PromotedAdItem[]>([]);
  const [restaurants, setRestaurants] = useState<ShowcaseRestaurant[]>([]);
  const [filter, setFilter] = useState<"all" | "promoted">("all");
  const [spotlightIndex, setSpotlightIndex] = useState(0);
  const [isSpotlightPaused, setIsSpotlightPaused] = useState(false);
  const [interactionTick, setInteractionTick] = useState(0);

  useEffect(() => {
    let mounted = true;

    async function fetchShowcase() {
      try {
        const res = await axios.get(`${getApiUrl()}/businesses/showcase-menus`);
        if (mounted && res.data?.success && res.data?.data) {
          const adsList: PromotedAdItem[] = res.data.data.promotedAds || [];
          const pkgList: PromotedAdItem[] =
            Array.isArray(res.data.data.promotedPackages) && res.data.data.promotedPackages.length > 0
              ? res.data.data.promotedPackages
              : adsList.filter((ad) => ad.type === "package" && Boolean(ad.offerId));
          const restList: ShowcaseRestaurant[] = res.data.data.restaurants || [];
          setPromotedAds(adsList);
          setPromotedPackages(pkgList);
          setRestaurants(restList);

          const showcaseImp = restList
            .filter((r) => Boolean(r.hasMenuShowcasePromo) && Boolean(r.id))
            .map((r) => ({
              businessId: r.id,
              type: "menu_showcase_logo" as const,
            }));
          if (showcaseImp.length > 0) {
            trackAdImpressions(showcaseImp);
          }
        }
      } catch (err) {
        console.warn("Showcase menus fetch warning:", err);
      } finally {
        if (mounted) setLoading(false);
      }
    }

    fetchShowcase();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (promotedAds.length === 0) {
      setSpotlightIndex(0);
      return;
    }
    setSpotlightIndex((prev) => (prev >= promotedAds.length ? 0 : prev));
  }, [promotedAds.length]);

  const goToSlide = useCallback(
    (targetIndex: number) => {
      const total = promotedAds.length;
      if (total <= 1) return;
      setSpotlightIndex(((targetIndex % total) + total) % total);
      setInteractionTick((tick) => tick + 1);
    },
    [promotedAds.length]
  );

  useEffect(() => {
    if (promotedAds.length <= 1 || isSpotlightPaused) return;
    const timer = setInterval(() => {
      setSpotlightIndex((prev) => (prev + 1) % promotedAds.length);
    }, SPOTLIGHT_AUTO_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [promotedAds.length, isSpotlightPaused, interactionTick]);

  const filteredRestaurants = useMemo(() => {
    if (filter === "promoted") {
      return restaurants.filter((r) => Boolean(r.isPromoted));
    }
    return restaurants;
  }, [restaurants, filter]);

  const tabCounts = useMemo(
    () => ({
      all: restaurants.length,
      promoted: restaurants.filter((r) => Boolean(r.isPromoted)).length,
    }),
    [restaurants]
  );

  const labels = {
    hy: {
      eyebrow: "ՌԵՍՏՈՐԱՆՆԵՐԻ ՄԵՆՅՈՒՆԵՐ ԵՎ ԱՌԱՋԱՐԿՆԵՐ",
      title: "Մենյու և Առաջարկներ",
      subtitle:
        "Սեղմեք ցանկացած ռեստորանի լոգոյի վրա՝ առանձին էջում տեսնելու նրա ուտեստները, սեթերը, անհատական մենյուի պատվերն ու հատուկ առաջարկները:",
      sponsoredBadge: "ԳՈՎԱԶԴՎՈՂ ԱՌԱՋԱՐԿ",
      promotedPill: "Առաջարկվում է",
      viewAllMenus: "Բոլորը",
      openMenuPage: "Տեսնել Մենյուն և Առաջարկները",
      explorePackage: "Ուսումնասիրել փաթեթը և հաշվել գինը",
      seatPackagesTitle: "Միջոցառման և աթոռավճարով փաթեթներ",
      seatPackagesSub: "Ուսումնասիրեք ներառված սնունդը, ավելացրեք կամ պակասեցրեք ուտեստներ, ընտրեք լրացուցիչ ծառայություններ և տեսեք իրական գինը:",
      perSeatLabel: "1 անձի արժեք",
      perSeatShort: "/ 1 անձ",
      guestsUnit: "անձ",
      all: "Բոլորը",
      promoted: "Առաջարկվող",
      dishesLabel: "ուտեստ",
      setsLabel: "սեթ",
      offersLabel: "առաջարկ",
      emptyTitle: "Ռեստորանների մենյուներն այժմ համալրվում են",
      emptyDesc:
        "Ռեստորանների սեփականատերերը կարող են ավելացնել ուտեստներ, սեթեր և առաջարկներ իրենց բիզնես վահանակից:",
      openDashboard: "Ավելացնել Մենյու",
      customBuilderTag: "Անհատական Մենյու + QR Կոդ",
    },
    ru: {
      eyebrow: "МЕНЮ И ПРЕДЛОЖЕНИЯ РЕСТОРАНОВ",
      title: "Меню и предложения",
      subtitle:
        "Нажмите на логотип ресторана, чтобы на отдельной странице увидеть его блюда, сеты, предложения и оформить индивидуальный заказ.",
      sponsoredBadge: "РЕКЛАМНОЕ ПРЕДЛОЖЕНИЕ",
      promotedPill: "Рекомендуем",
      viewAllMenus: "Все",
      openMenuPage: "Открыть меню и предложения",
      explorePackage: "Изучить пакет и рассчитать цену",
      seatPackagesTitle: "Банкетные и посадочные пакеты",
      seatPackagesSub: "Изучите включённые блюда, меняйте состав меню, добавляйте услуги и рассчитывайте стоимость за гостя.",
      perSeatLabel: "Цена за 1 гостя",
      perSeatShort: "/ гость",
      guestsUnit: "гостей",
      all: "Все",
      promoted: "Рекомендуемые",
      dishesLabel: "блюд",
      setsLabel: "сетов",
      offersLabel: "предлож.",
      emptyTitle: "Меню ресторанов обновляются",
      emptyDesc:
        "Владельцы заведений могут добавить блюда, сеты и предложения из бизнес-панели.",
      openDashboard: "Добавить меню",
      customBuilderTag: "Своё меню + QR-код",
    },
    en: {
      eyebrow: "RESTAURANT MENUS & OFFERS",
      title: "Menu & Offers",
      subtitle:
        "Click any restaurant logo below to open its dedicated page with full dishes, combo sets, special offers, and custom menu builder.",
      sponsoredBadge: "FEATURED FOOD AD",
      promotedPill: "Recommended",
      viewAllMenus: "All",
      openMenuPage: "View Menu & Offers",
      explorePackage: "Explore Package & Estimate Price",
      seatPackagesTitle: "Per-Seat Event Packages",
      seatPackagesSub: "Inspect what the seat fee includes, add or remove dishes, select services, and estimate live pricing.",
      perSeatLabel: "Seat Rate",
      perSeatShort: "/ seat",
      guestsUnit: "guests",
      all: "All",
      promoted: "Recommended",
      dishesLabel: "dishes",
      setsLabel: "sets",
      offersLabel: "offers",
      emptyTitle: "Restaurant menus are being curated",
      emptyDesc:
        "Restaurant partners can publish dishes, sets, and special offers from their Dashboard.",
      openDashboard: "Manage Menu",
      customBuilderTag: "Custom Menu + QR Pass",
    },
  }[locale === "hy" || locale === "ru" ? locale : "en"];

  const safeIndex = promotedAds.length > 0 ? spotlightIndex % promotedAds.length : 0;

  useEffect(() => {
    const activeAd = promotedAds[safeIndex];
    if (!activeAd?.businessId) return;
    trackAdImpressions([
      {
        businessId: activeAd.businessId,
        type: "menu_dish_ad",
        targetItemId: activeAd.id,
        targetItemName: activeAd.name,
      },
    ]);
  }, [promotedAds, safeIndex]);
  const hasMultipleAds = promotedAds.length > 1;
  const navLabels =
    locale === "hy"
      ? { prev: "Նախորդ", next: "Հաջորդ" }
      : locale === "ru"
        ? { prev: "Назад", next: "Вперёд" }
        : { prev: "Previous", next: "Next" };
  const spotlightThumbWidthPct = 100 / Math.max(1, promotedAds.length);
  const spotlightThumbOffsetPct = safeIndex * spotlightThumbWidthPct;

  if (loading) {
    return (
      <section className="w-full min-w-0 max-w-7xl mx-auto px-0 sm:px-2 lg:px-4 py-8 sm:py-12">
        <div className="rounded-3xl border border-[hsl(var(--border))] bg-[hsl(var(--card))]/50 p-5 sm:p-8 animate-pulse space-y-6">
          <div className="h-7 w-64 max-w-full bg-[hsl(var(--muted))] rounded-xl" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {[1, 2, 3].map((idx) => (
              <div key={idx} className="h-64 rounded-[18px] bg-[hsl(var(--muted))]/60" />
            ))}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      id="homepage-menu-showcase"
      className="relative w-full min-w-0 max-w-7xl mx-auto px-0 sm:px-2 lg:px-4 py-12 sm:py-16 overflow-x-clip"
    >
      {/* Editorial Section Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 mb-10">
        <div className="max-w-2xl">
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[hsl(var(--foreground))]">
            {labels.title}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/menus"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-[hsl(var(--border))] bg-[hsl(var(--card))] hover:border-emerald-700/40 dark:hover:border-emerald-500/40 text-[hsl(var(--foreground))] text-xs font-semibold transition-all duration-500 hover:-translate-y-0.5"
          >
            <span>{labels.viewAllMenus}</span>
            <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
          </Link>
        </div>
      </div>

      {/* Sponsored Food Ad Spotlight Banner (calm editorial dark-olive surface) */}
      {promotedAds.length > 0 && (
        <div
          className={`mb-12 space-y-3 ${menuCardsStyles.root}`}
          onPointerEnter={(e) => {
            if (e.pointerType !== "touch") setIsSpotlightPaused(true);
          }}
          onPointerLeave={() => setIsSpotlightPaused(false)}
        >
          <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-[#131816] text-white shadow-xl shadow-black/20">
            <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-amber-500/[0.06] blur-3xl pointer-events-none" />
            <div className="absolute -bottom-24 -left-24 w-72 h-72 rounded-full bg-emerald-500/[0.07] blur-3xl pointer-events-none" />

            <div
              className={`flex transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${hasMultipleAds ? "will-change-transform" : ""
                }`}
              style={{ transform: `translate3d(-${safeIndex * 100}%, 0, 0)` }}
            >
              {promotedAds.map((ad, idx) => {
                const isCurrent = idx === safeIndex;
                const discountPct =
                  ad.originalPrice && ad.specialPrice && ad.originalPrice > ad.specialPrice
                    ? Math.round(((ad.originalPrice - ad.specialPrice) / ad.originalPrice) * 100)
                    : null;
                const displayedPrice = Number(ad.specialPrice ?? ad.price);

                return (
                  <div
                    key={ad.id || idx}
                    aria-hidden={!isCurrent}
                    className={`w-full shrink-0 transition-opacity duration-500 motion-reduce:transition-none ${isCurrent ? "opacity-100" : "opacity-40"
                      }`}
                  >
                    <div className="grid grid-cols-1 grid-rows-[1fr_13rem] sm:grid-rows-[1fr_16rem] lg:grid-cols-12 lg:grid-rows-1 h-[520px] sm:h-[480px] lg:h-[296px]">
                      <div className="lg:col-span-7 p-5 sm:p-7 xl:p-8 flex flex-col justify-between gap-3 relative z-10 min-w-0 h-full overflow-hidden">
                        {ad.businessName && (
                          <div className="flex items-center justify-between gap-3 pb-2.5 border-b border-white/10 min-w-0">
                            <Link
                              href={`/menus/${ad.businessSlug}`}
                              tabIndex={isCurrent ? 0 : -1}
                              onClick={() =>
                                ad.businessId &&
                                trackAdClick({
                                  businessId: ad.businessId,
                                  type: "menu_dish_ad",
                                  targetItemId: ad.id,
                                  targetItemName: ad.name,
                                })
                              }
                              className="inline-flex items-center gap-2.5 max-w-full group/biz min-w-0"
                            >
                              {ad.businessLogo ? (
                                <img
                                  src={ad.businessLogo}
                                  alt={ad.businessName}
                                  decoding="async"
                                  className="w-7 h-7 rounded-full object-cover ring-1 ring-white/25 shrink-0"
                                />
                              ) : (
                                <span
                                  aria-hidden="true"
                                  className="w-7 h-7 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-xs font-extrabold flex items-center justify-center shrink-0"
                                >
                                  {ad.businessName.trim().charAt(0).toUpperCase()}
                                </span>
                              )}
                              <span className="text-xs sm:text-sm font-bold text-emerald-300 group-hover/biz:text-emerald-200 transition-colors truncate">
                                {ad.businessName}
                              </span>
                            </Link>
                          </div>
                        )}

                        <div className="my-auto py-1 space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                            <h3 className="text-xl sm:text-2xl xl:text-[28px] font-black tracking-tight text-white leading-tight line-clamp-2">
                              {ad.name}
                            </h3>
                            {ad.badgeLabel && (
                              <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-amber-500/90 text-white text-[10px] font-black shadow shrink-0">
                                {ad.badgeLabel}
                              </span>
                            )}
                            {ad.type === "package" && ad.minGuests && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/10 border border-white/15 text-white text-[10px] font-bold shrink-0">
                                <Users className="w-3 h-3" />
                                {ad.maxGuests && ad.maxGuests > ad.minGuests
                                  ? `${ad.minGuests}–${ad.maxGuests}`
                                  : ad.minGuests}{" "}
                                {labels.guestsUnit}
                              </span>
                            )}
                            {discountPct !== null && discountPct > 0 && (
                              <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-emerald-500 text-white text-[10px] font-black tabular-nums shadow shrink-0">
                                -{discountPct}%
                              </span>
                            )}
                          </div>
                          <p className="text-xs sm:text-sm text-slate-300/90 max-w-xl leading-relaxed line-clamp-2 min-h-[1.25rem]">
                            {ad.tagline || "\u00A0"}
                          </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 items-stretch gap-2.5 sm:gap-3 pt-2.5 border-t border-white/10 min-w-0">
                          {ad.price > 0 && (
                            <div className="h-[54px] sm:h-[56px] px-3.5 xl:px-4 rounded-2xl bg-white/[0.08] border border-white/15 flex flex-col justify-center min-w-0">
                              <span className="text-[10px] uppercase tracking-wider text-slate-300 block font-semibold leading-tight">
                                {ad.type === "package" && ad.pricingMode !== "flat_package"
                                  ? labels.perSeatLabel
                                  : ad.isSpecialOffer
                                    ? locale === "hy"
                                      ? "Հատուկ գին"
                                      : locale === "ru"
                                        ? "Спеццена"
                                        : "Special price"
                                    : locale === "hy"
                                      ? "Արժեք"
                                      : "Price"}
                              </span>
                              <div className="flex items-baseline gap-2 tabular-nums whitespace-nowrap overflow-hidden">
                                <span className="text-base xl:text-lg font-black text-emerald-400">
                                  {displayedPrice.toLocaleString()} AMD
                                  {ad.type === "package" && ad.pricingMode !== "flat_package" ? ` ${labels.perSeatShort}` : ""}
                                </span>
                                {ad.originalPrice && ad.originalPrice > displayedPrice && (
                                  <span className="text-[11px] xl:text-xs line-through text-slate-400 truncate">
                                    {Number(ad.originalPrice).toLocaleString()} AMD
                                  </span>
                                )}
                              </div>
                            </div>
                          )}

                          <Link
                            href={ad.type === "package" && ad.offerId ? `/packages/${ad.offerId}` : `/menus/${ad.businessSlug}`}
                            tabIndex={isCurrent ? 0 : -1}
                            onClick={() =>
                              ad.businessId &&
                              trackAdClick({
                                businessId: ad.businessId,
                                type: "menu_dish_ad",
                                targetItemId: ad.offerId || ad.id,
                                targetItemName: ad.name,
                              })
                            }
                            className={`h-[52px] sm:h-[56px] w-full inline-flex items-center justify-center gap-2 px-4 xl:px-5 rounded-2xl bg-emerald-700 hover:bg-emerald-600 text-white font-semibold text-xs xl:text-sm border border-emerald-400/20 transition-all duration-500 hover:-translate-y-0.5 whitespace-nowrap ${ad.price > 0 ? "" : "sm:col-span-2"
                              }`}
                          >
                            <span className="text-white">
                              {ad.type === "package" && ad.offerId ? labels.explorePackage : labels.openMenuPage}
                            </span>
                            <ArrowRight className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                          </Link>
                        </div>
                      </div>

                      <div className="lg:col-span-5 relative w-full h-full overflow-hidden">
                        {ad.image ? (
                          <img
                            src={ad.image}
                            alt={ad.name}
                            decoding="async"
                            className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 ease-out hover:scale-[1.03]"
                          />
                        ) : (
                          <div className="absolute inset-0 w-full h-full bg-[#1a221f] flex items-center justify-center">
                            <UtensilsCrossed className="w-14 h-14 text-white/25" strokeWidth={1.25} />
                          </div>
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t lg:bg-gradient-to-r from-[#131816]/90 via-[#131816]/25 to-transparent" />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {hasMultipleAds && (
            <div className={menuCardsStyles.controlsBar} style={{ marginBottom: 0 }}>
              <div className={menuCardsStyles.progressWrap}>
                <div className={menuCardsStyles.progressTrack} aria-hidden="true">
                  <div
                    className={menuCardsStyles.progressThumb}
                    style={{
                      width: `${spotlightThumbWidthPct}%`,
                      left: `${spotlightThumbOffsetPct}%`,
                    }}
                  />
                </div>
                <span className="text-xs font-semibold tabular-nums text-[hsl(var(--muted-foreground))]">
                  {safeIndex + 1}/{promotedAds.length}
                </span>
              </div>

              <div className={menuCardsStyles.navGroup}>
                <button
                  type="button"
                  onClick={() => goToSlide(safeIndex - 1)}
                  aria-label={navLabels.prev}
                  className={menuCardsStyles.navBtn}
                >
                  <ChevronLeft className="w-4 h-4" strokeWidth={1.5} />
                </button>
                <button
                  type="button"
                  onClick={() => goToSlide(safeIndex + 1)}
                  aria-label={navLabels.next}
                  className={menuCardsStyles.navBtn}
                >
                  <ChevronRight className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Promoted Event / Seat Packages Showcase Row */}
      {promotedPackages.length > 0 && (
        <div className="mb-12 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <h3 className="text-lg sm:text-xl font-bold tracking-tight text-[hsl(var(--foreground))]">
                {labels.seatPackagesTitle}
              </h3>
              <p className="text-xs sm:text-sm text-[hsl(var(--muted-foreground))] mt-0.5">
                {labels.seatPackagesSub}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {promotedPackages.map((pkg) => {
              const targetHref = pkg.offerId ? `/packages/${pkg.offerId}` : `/menus/${pkg.businessSlug}`;
              const displayPrice = Number(pkg.specialPrice ?? pkg.price ?? 0);
              const isPerSeat = pkg.pricingMode !== "flat_package";
              return (
                <Link
                  key={pkg.id}
                  href={targetHref}
                  onClick={() =>
                    pkg.businessId &&
                    trackAdClick({
                      businessId: pkg.businessId,
                      type: "menu_dish_ad",
                      targetItemId: pkg.offerId || pkg.id,
                      targetItemName: pkg.name,
                    })
                  }
                  className="group rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] overflow-hidden shadow-sm hover:shadow-md hover:border-emerald-500/40 transition-all duration-300 flex flex-col justify-between"
                >
                  <div>
                    <div className="relative h-44 bg-[hsl(var(--muted))] overflow-hidden">
                      {pkg.image ? (
                        <img
                          src={pkg.image}
                          alt={pkg.name}
                          className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-[1.03]"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[hsl(var(--muted-foreground))]">
                          <UtensilsCrossed className="w-10 h-10 opacity-35" />
                        </div>
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
                      <div className="absolute top-3 left-3 flex items-center gap-2 max-w-[90%]">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/65 backdrop-blur-sm text-white text-[11px] font-semibold truncate border border-white/15">
                          {pkg.businessLogo && (
                            <img
                              src={pkg.businessLogo}
                              alt={pkg.businessName}
                              className="w-4 h-4 rounded-full object-cover shrink-0"
                            />
                          )}
                          <span className="truncate">{pkg.businessName}</span>
                        </span>
                      </div>
                      <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between gap-2 text-white">
                        <div>
                          <div className="text-[10px] uppercase tracking-wider text-white/75 font-semibold">
                            {isPerSeat ? labels.perSeatLabel : locale === "hy" ? "Փաթեթի արժեք" : "Package"}
                          </div>
                          <div className="flex items-baseline gap-1.5 tabular-nums">
                            <span className="text-lg font-black text-emerald-300">
                              {displayPrice.toLocaleString()} AMD
                            </span>
                            {isPerSeat && (
                              <span className="text-xs font-semibold text-white/85">{labels.perSeatShort}</span>
                            )}
                          </div>
                        </div>
                        {pkg.minGuests && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/15 backdrop-blur-sm text-[11px] font-semibold tabular-nums">
                            <Users className="w-3 h-3" />
                            {pkg.maxGuests && pkg.maxGuests > pkg.minGuests
                              ? `${pkg.minGuests}–${pkg.maxGuests}`
                              : pkg.minGuests}{" "}
                            {labels.guestsUnit}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="p-4 sm:p-5 space-y-2.5">
                      <h4 className="text-base font-bold text-[hsl(var(--foreground))] group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors line-clamp-1">
                        {pkg.name}
                      </h4>
                      {pkg.tagline && (
                        <p className="text-xs text-[hsl(var(--muted-foreground))] line-clamp-2 leading-relaxed">
                          {pkg.tagline}
                        </p>
                      )}
                      {Array.isArray(pkg.highlights) && pkg.highlights.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {pkg.highlights.map((hl, i) => (
                            <span
                              key={i}
                              className="px-2 py-0.5 rounded-md bg-[hsl(var(--muted))]/60 border border-[hsl(var(--border))] text-[11px] font-medium text-[hsl(var(--foreground))]"
                            >
                              {hl}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="px-4 sm:px-5 py-3 border-t border-[hsl(var(--border))] bg-[hsl(var(--muted))]/20 flex items-center justify-between text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    <span>{labels.explorePackage}</span>
                    <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" strokeWidth={1.5} />
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      )}

      {/* Restaurant Logo Showcase Grid (4-column responsive warm-glow dining cards) */}
      {restaurants.length > 0 ? (
        <>
          <div className="mb-7 border-b border-[hsl(var(--border))]">
            <div
              role="tablist"
              aria-label={labels.title}
              className="flex items-center gap-6 sm:gap-8 overflow-x-auto scrollbar-none -mb-px"
            >
              {(
                [
                  { id: "all", label: labels.all, count: tabCounts.all },
                  { id: "promoted", label: labels.promoted, count: tabCounts.promoted },
                ] as const
              ).map((tab) => {
                const active = filter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setFilter(tab.id)}
                    className={`relative shrink-0 pb-3 pt-1 inline-flex items-baseline gap-1.5 text-[13px] sm:text-sm whitespace-nowrap transition-colors cursor-pointer ${active
                      ? "font-semibold text-[hsl(var(--foreground))]"
                      : "font-medium text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
                      }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`text-[11px] font-medium tabular-nums transition-colors ${active
                        ? "text-[hsl(var(--primary))]"
                        : "opacity-60"
                        }`}
                    >
                      {tab.count}
                    </span>
                    <span
                      aria-hidden="true"
                      className={`absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[hsl(var(--primary))] transition-all duration-200 origin-left ${active ? "opacity-100 scale-x-100" : "opacity-0 scale-x-75"
                        }`}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          <MenuCards
            data={filteredRestaurants.map((rest) => ({
              id: rest.id,
              slug: rest.slug,
              name: rest.name,
              offers: rest.offersCount,
              image: rest.logo || rest.coverImage || null,
              plan: rest.plan,
              featuredSlider: rest.featuredSlider || null,
              menuShowcase: rest.menuShowcase || null,
              hasMenuShowcasePromo: rest.hasMenuShowcasePromo,
              hasMenuCardBadge: rest.hasMenuCardBadge,
              hasPaidPromo: rest.hasPaidPromo,
            }))}
          />
        </>
      ) : (
        <div className="rounded-3xl border border-dashed border-[hsl(var(--border))] bg-[hsl(var(--card))]/50 p-10 sm:p-12 text-center space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-[hsl(var(--muted))] border border-[hsl(var(--border))] text-[hsl(var(--muted-foreground))] flex items-center justify-center mx-auto">
            <UtensilsCrossed className="w-6 h-6" strokeWidth={1.5} />
          </div>
          <h3 className="text-lg font-semibold text-[hsl(var(--foreground))]">
            {labels.emptyTitle}
          </h3>
          <p className="text-xs sm:text-sm text-[hsl(var(--muted-foreground))] max-w-lg mx-auto">
            {labels.emptyDesc}
          </p>
          <div className="pt-2">
            <Link
              href="/dashboard/offers"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold transition-all duration-500"
            >
              <ChefHat className="w-4 h-4" strokeWidth={1.5} />
              <span>{labels.openDashboard}</span>
            </Link>
          </div>
        </div>
      )}
    </section>
  );
}
