"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import axios from "axios";
import { useI18n } from "@/i18n";
import { getApiUrl } from "@/lib/utils";
import MenuCards from "@/components/landing/MenuCards";
import type { FeaturedBadgeInfo } from "@/components/common/StatusRibbon";
import {
  UtensilsCrossed,
  ArrowRight,
  MapPin,
  ChefHat,
  Megaphone,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

interface PromotedAdItem {
  id: string;
  promoId?: string;
  type: "dish" | "set" | "business";
  name: string;
  tagline?: string;
  price: number;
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
  adTier?: string;
  sampleItems?: string[];
}

export default function MenuShowcaseSection() {
  const { locale } = useI18n();
  const [loading, setLoading] = useState(true);
  const [promotedAds, setPromotedAds] = useState<PromotedAdItem[]>([]);
  const [restaurants, setRestaurants] = useState<ShowcaseRestaurant[]>([]);
  const [filter, setFilter] = useState<"all" | "with_dishes" | "with_sets" | "promoted">("all");
  const [spotlightIndex, setSpotlightIndex] = useState(0);

  useEffect(() => {
    let mounted = true;

    async function fetchShowcase() {
      try {
        const res = await axios.get(`${getApiUrl()}/businesses/showcase-menus`);
        if (mounted && res.data?.success && res.data?.data) {
          setPromotedAds(res.data.data.promotedAds || []);
          setRestaurants(res.data.data.restaurants || []);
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
    if (promotedAds.length <= 1) return;
    const timer = setInterval(() => {
      setSpotlightIndex((prev) => (prev + 1) % promotedAds.length);
    }, 6000);
    return () => clearInterval(timer);
  }, [promotedAds.length]);

  const filteredRestaurants = useMemo(() => {
    return restaurants.filter((r) => {
      if (filter === "with_dishes" && r.dishesCount === 0) return false;
      if (filter === "with_sets" && r.setsCount === 0) return false;
      if (filter === "promoted" && !r.isPromoted) return false;
      return true;
    });
  }, [restaurants, filter]);

  const tabCounts = useMemo(
    () => ({
      all: restaurants.length,
      with_dishes: restaurants.filter((r) => r.dishesCount > 0).length,
      with_sets: restaurants.filter((r) => r.setsCount > 0).length,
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
      all: "Բոլորը",
      withDishes: "Ուտեստներով",
      withSets: "Սեթերով",
      promoted: "Գովազդվող",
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
      all: "Все",
      withDishes: "С блюдами",
      withSets: "С сетами",
      promoted: "Продвигаемые",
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
      all: "All",
      withDishes: "With Dishes",
      withSets: "With Sets",
      promoted: "Promoted",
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

  const currentSpotlight = promotedAds[spotlightIndex];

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
      className="relative w-full min-w-0 max-w-7xl mx-auto px-0 sm:px-2 lg:px-4 py-8 sm:py-12 overflow-x-clip"
    >
      {/* Editorial Section Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 mb-8">
        <div className="max-w-2xl">
          <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-[hsl(var(--foreground))]">
            {labels.title}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/menus"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold shadow-lg shadow-emerald-500/20 transition-all"
          >
            <span className="text-white">{labels.viewAllMenus}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* Sponsored Food Ad Spotlight Banner (for promoted dish ads) */}
      {promotedAds.length > 0 && currentSpotlight && (
        <div className="mb-10 relative overflow-hidden rounded-3xl border border-amber-500/35 bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 text-white shadow-2xl">
          <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-amber-500/15 blur-3xl pointer-events-none" />
          <div className="absolute -bottom-24 -left-24 w-72 h-72 rounded-full bg-emerald-500/15 blur-3xl pointer-events-none" />

          <div className="grid grid-cols-1 lg:grid-cols-12 items-center">
            <div className="lg:col-span-7 p-6 sm:p-9 space-y-5 relative z-10">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gradient-to-r from-amber-500 to-orange-500 text-white text-[10px] font-black tracking-wider uppercase shadow-lg shadow-amber-500/30">
                  <Megaphone className="w-3 h-3" />
                  {labels.sponsoredBadge}
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md text-xs font-semibold text-white/90">
                  <MapPin className="w-3 h-3 text-emerald-400" />
                  {currentSpotlight.businessName} · {currentSpotlight.businessCity || "Yerevan"}
                </span>
              </div>

              <div className="space-y-2">
                <h3 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                  {currentSpotlight.name}
                </h3>
                {currentSpotlight.tagline && (
                  <p className="text-sm sm:text-base text-slate-300 max-w-xl leading-relaxed">
                    {currentSpotlight.tagline}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                {currentSpotlight.price > 0 && (
                  <div className="px-4 py-2 rounded-2xl bg-white/10 border border-white/15 backdrop-blur-md">
                    <span className="text-[10px] uppercase tracking-wider text-slate-300 block font-semibold">
                      {locale === "hy" ? "Արժեք" : "Price"}
                    </span>
                    <span className="text-xl font-black text-emerald-400">
                      {Number(currentSpotlight.price).toLocaleString()} AMD
                    </span>
                  </div>
                )}

                <Link
                  href={`/menus/${currentSpotlight.businessSlug}`}
                  className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white font-bold text-sm shadow-xl shadow-emerald-500/25 transition-all hover:-translate-y-0.5"
                >
                  <span className="text-white">{labels.openMenuPage}</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>

                {promotedAds.length > 1 && (
                  <div className="flex items-center gap-1.5 ml-auto">
                    <button
                      type="button"
                      onClick={() =>
                        setSpotlightIndex(
                          (prev) => (prev - 1 + promotedAds.length) % promotedAds.length
                        )
                      }
                      className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors cursor-pointer"
                      aria-label="Previous ad"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setSpotlightIndex((prev) => (prev + 1) % promotedAds.length)}
                      className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors cursor-pointer"
                      aria-label="Next ad"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-5 h-56 sm:h-72 lg:h-full min-h-[260px] relative overflow-hidden">
              {currentSpotlight.image ? (
                <img
                  src={currentSpotlight.image}
                  alt={currentSpotlight.name}
                  className="w-full h-full object-cover transition-transform duration-700 hover:scale-105"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-emerald-900/60 to-amber-900/40 flex items-center justify-center">
                  <UtensilsCrossed className="w-16 h-16 text-white/30" />
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t lg:bg-gradient-to-r from-slate-950/90 via-slate-950/20 to-transparent" />
            </div>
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
                  { id: "with_dishes", label: labels.withDishes, count: tabCounts.with_dishes },
                  { id: "with_sets", label: labels.withSets, count: tabCounts.with_sets },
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
                    className={`relative shrink-0 pb-3 pt-1 inline-flex items-baseline gap-1.5 text-[13px] sm:text-sm whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? "font-semibold text-[hsl(var(--foreground))]"
                        : "font-medium text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`text-[11px] font-medium tabular-nums transition-colors ${
                        active
                          ? "text-[hsl(var(--primary))]"
                          : "opacity-60"
                      }`}
                    >
                      {tab.count}
                    </span>
                    <span
                      aria-hidden="true"
                      className={`absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[hsl(var(--primary))] transition-all duration-200 origin-left ${
                        active ? "opacity-100 scale-x-100" : "opacity-0 scale-x-75"
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          <MenuCards
            data={filteredRestaurants.map((rest) => ({
              slug: rest.slug,
              name: rest.name,
              offers: rest.offersCount,
              image: rest.logo || rest.coverImage || null,
              plan: rest.plan,
              featuredSlider: rest.featuredSlider || null,
              hasPaidPromo: rest.hasPaidPromo,
            }))}
          />
        </>
      ) : (
        <div className="rounded-3xl border border-dashed border-[hsl(var(--border))] bg-[hsl(var(--card))]/50 p-8 sm:p-10 text-center space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center mx-auto">
            <UtensilsCrossed className="w-7 h-7" />
          </div>
          <h3 className="text-lg font-extrabold text-[hsl(var(--foreground))]">
            {labels.emptyTitle}
          </h3>
          <p className="text-xs sm:text-sm text-[hsl(var(--muted-foreground))] max-w-lg mx-auto">
            {labels.emptyDesc}
          </p>
          <div className="pt-2">
            <Link
              href="/dashboard/offers"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold shadow-md transition-all"
            >
              <ChefHat className="w-4 h-4" />
              <span>{labels.openDashboard}</span>
            </Link>
          </div>
        </div>
      )}
    </section>
  );
}
