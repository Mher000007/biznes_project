"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import axios from "axios";
import { useI18n } from "@/i18n";
import { getApiUrl } from "@/lib/utils";
import type { ShowcaseRestaurant } from "@/components/landing/MenuShowcaseSection";
import { LocationSelect } from "@/components/ui/LocationSelect";
import { doesBusinessMatchLocation } from "@/lib/locationMatcher";
import { DISH_CATEGORIES, getDishCategoryLabel } from "@/lib/dishCategories";
import { trackAdClick, trackAdImpressions } from "@/lib/adTracker";
import {
  Search,
  ChefHat,
  UtensilsCrossed,
  Sparkles,
  MapPin,
  Star,
  Store,
  Loader2,
  X,
  ArrowUpRight,
  ChevronRight,
  PanelLeft,
  Scale,
} from "lucide-react";

interface MenuDish {
  _id?: string;
  id?: string;
  name: string;
  description?: string;
  ingredients?: string;
  price?: number;
  specialPrice?: number;
  isSpecialOffer?: boolean;
  promoTagline?: string;
  promoBadgeLabel?: string;
  weight?: string;
  category?: string;
  image?: string;
  isPromoted?: boolean;
}

export default function MenusDirectoryPage() {
  const { t, locale } = useI18n();

  const [loadingList, setLoadingList] = useState(true);
  const [restaurants, setRestaurants] = useState<ShowcaseRestaurant[]>([]);

  // Sidebar search & city filter
  const [query, setQuery] = useState("");
  const [cityFilter, setCityFilter] = useState<string>("");
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  // Selected business & its dishes
  const [selectedSlug, setSelectedSlug] = useState<string>("");
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [selectedBusiness, setSelectedBusiness] = useState<any>(null);
  const [dishCategory, setDishCategory] = useState<string>("all");

  useEffect(() => {
    let mounted = true;
    async function loadDirectory() {
      try {
        const [res, bizRes] = await Promise.allSettled([
          axios.get(`${getApiUrl()}/businesses/showcase-menus`),
          axios.get(`${getApiUrl()}/businesses`, { params: { limit: 100 } }),
        ]);

        const extraBySlug = new Map<string, { city?: string; address?: string; locations?: any[] }>();
        if (bizRes.status === "fulfilled" && bizRes.value.data?.success && Array.isArray(bizRes.value.data.data)) {
          for (const b of bizRes.value.data.data) {
            if (b?.slug) {
              extraBySlug.set(b.slug, {
                city: b.city,
                address: b.address,
                locations: Array.isArray(b.locations) ? b.locations : [],
              });
            }
          }
        }

        if (mounted && res.status === "fulfilled" && res.value.data?.success && res.value.data?.data) {
          const rawList: ShowcaseRestaurant[] = res.value.data.data.restaurants || [];
          const list: ShowcaseRestaurant[] = rawList.map((r) => {
            const extra = extraBySlug.get(r.slug);
            return {
              ...r,
              city: r.city || extra?.city || "Yerevan",
              address: r.address || extra?.address || "",
              locations:
                Array.isArray(r.locations) && r.locations.length > 0
                  ? r.locations
                  : extra?.locations || [],
            };
          });
          setRestaurants(list);

          const promotedMenuRest = list
            .filter((r) => Boolean(r.hasMenuShowcasePromo || r.isPromoted) && Boolean(r.id))
            .map((r) => ({
              businessId: r.id,
              type: (r.hasMenuShowcasePromo ? "menu_showcase_logo" : "menu_dish_ad") as "menu_showcase_logo" | "menu_dish_ad",
            }));
          if (promotedMenuRest.length > 0) {
            trackAdImpressions(promotedMenuRest);
          }

          const urlParam =
            typeof window !== "undefined"
              ? new URLSearchParams(window.location.search).get("restaurant")
              : null;
          if (urlParam && list.some((r) => r.slug === urlParam)) {
            setSelectedSlug(urlParam);
          } else if (list.length > 0) {
            const firstWithDishes = list.find((r) => r.dishesCount > 0) || list[0];
            setSelectedSlug(firstWithDishes.slug);
          }
        }
      } catch (err) {
        console.warn("Failed to load restaurant menus directory:", err);
      } finally {
        if (mounted) setLoadingList(false);
      }
    }
    loadDirectory();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedSlug) {
      setSelectedBusiness(null);
      return;
    }

    let mounted = true;
    async function loadSelectedBusiness() {
      setLoadingDetail(true);
      setDishCategory("all");
      try {
        const res = await axios.get(`${getApiUrl()}/businesses/slug/${selectedSlug}`);
        if (mounted && res.data?.success && res.data?.data) {
          setSelectedBusiness(res.data.data);
        }
      } catch (err) {
        console.warn("Failed to load selected business dishes:", err);
      } finally {
        if (mounted) setLoadingDetail(false);
      }
    }

    loadSelectedBusiness();
    return () => {
      mounted = false;
    };
  }, [selectedSlug]);

  const handleSelectRestaurant = (slug: string) => {
    setSelectedSlug(slug);
    setMobileSidebarOpen(false);
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setTimeout(
        () =>
          document
            .getElementById("dishes-canvas")
            ?.scrollIntoView({ behavior: "smooth", block: "start" }),
        60
      );
    }
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("restaurant", slug);
      window.history.replaceState({}, "", url.toString());
    }
  };

  const filteredRestaurants = useMemo(() => {
    const q = query.trim().toLowerCase();
    const base = restaurants.filter((r) => {
      if (cityFilter && !doesBusinessMatchLocation(r, cityFilter)) return false;
      if (q) {
        const matchName = r.name.toLowerCase().includes(q);
        const matchCity = (r.city || "").toLowerCase().includes(q) || doesBusinessMatchLocation(r, q);
        const matchItems = (r.sampleItems || []).some((s) => s.toLowerCase().includes(q));
        if (!matchName && !matchCity && !matchItems) return false;
      }
      return true;
    });

    return [...base].sort((a, b) => {
      // Preserve backend menuShowcase pinned & ordered ranking first
      const showcaseA = Boolean(a.hasMenuShowcasePromo || a.menuShowcase?.active);
      const showcaseB = Boolean(b.hasMenuShowcasePromo || b.menuShowcase?.active);
      if (showcaseA && showcaseB) return 0;
      if (showcaseA !== showcaseB) return showcaseA ? -1 : 1;
      if (Boolean(b.isPromoted) !== Boolean(a.isPromoted)) {
        return Number(Boolean(b.isPromoted)) - Number(Boolean(a.isPromoted));
      }
      return (b.dishesCount || 0) - (a.dishesCount || 0);
    });
  }, [restaurants, query, cityFilter]);

  const dishes: MenuDish[] = useMemo(() => {
    if (!Array.isArray(selectedBusiness?.menu)) return [];
    return [...selectedBusiness.menu].sort((a: MenuDish, b: MenuDish) => {
      if (Boolean(a.isSpecialOffer) !== Boolean(b.isSpecialOffer)) return a.isSpecialOffer ? -1 : 1;
      if (Boolean(a.isPromoted) !== Boolean(b.isPromoted)) return a.isPromoted ? -1 : 1;
      return 0;
    });
  }, [selectedBusiness]);

  const dishCategories = useMemo(() => {
    const set = new Set<string>(DISH_CATEGORIES.map((c) => c.id));
    for (const d of dishes) {
      if (d.category && d.category.trim()) set.add(d.category.trim());
    }
    return Array.from(set);
  }, [dishes]);

  const visibleDishes = useMemo(() => {
    if (dishCategory === "all") return dishes;
    return dishes.filter((d) => (d.category || "").trim() === dishCategory);
  }, [dishes, dishCategory]);

  const labels = {
    hy: {
      badge: "ՄԵՆՅՈՒՆԵՐ",
      titleMain: "Ռեստորանների",
      titleAccent: "Առաջարկվող Ուտեստները",
      sidebarTitle: "Բոլոր ռեստորանները",
      toggleSidebar: "Ընտրել ռեստորան",
      searchPlaceholder: "Որոնել ռեստորան կամ ուտեստ...",
      allCities: "Բոլոր քաղաքները",
      promotedGroup: "Առաջարկվող",
      allGroup: "Բոլոր ռեստորանները",
      dishesUnit: "ուտեստ",
      offeredDishesHeading: "Առաջարկվող ուտեստներ",
      allCategories: "Բոլորը",
      ingredients: "Բաղադրություն՝",
      featuredDish: "Առաջարկվող",
      openVenue: "Բիզնեսի էջը",
      orderDish: "Պատվիրել",
      emptyDishes: "Այս ռեստորանը դեռ առաջարկվող ուտեստներ չի ավելացրել։",
      emptyCategoryDishes: "Այս բաժնում դեռ ուտեստներ չկան։",
      emptySidebar: "Համապատասխան ռեստորան չի գտնվել։",
      selectPrompt: "Ընտրեք ռեստորան ցանկից՝ առաջարկվող ուտեստները տեսնելու համար։",
    },
    ru: {
      badge: "МЕНЮ",
      titleMain: "Предлагаемые блюда",
      titleAccent: "Ресторанов",
      sidebarTitle: "Все рестораны",
      toggleSidebar: "Выбрать ресторан",
      searchPlaceholder: "Поиск ресторана или блюда...",
      allCities: "Все города",
      promotedGroup: "Рекомендуемые",
      allGroup: "Все рестораны",
      dishesUnit: "блюд",
      offeredDishesHeading: "Предлагаемые блюда",
      allCategories: "Все",
      ingredients: "Состав:",
      featuredDish: "Рекомендуем",
      openVenue: "Страница заведения",
      orderDish: "Заказать",
      emptyDishes: "Этот ресторан ещё не добавил блюда.",
      emptyCategoryDishes: "В этой категории пока нет блюд.",
      emptySidebar: "Подходящие рестораны не найдены.",
      selectPrompt: "Выберите ресторан из списка, чтобы увидеть его блюда.",
    },
    en: {
      badge: "MENUS",
      titleMain: "Restaurant",
      titleAccent: "Offered Dishes",
      sidebarTitle: "All Restaurants",
      toggleSidebar: "Choose Restaurant",
      searchPlaceholder: "Search restaurant or dish...",
      allCities: "All Cities",
      promotedGroup: "Recommended",
      allGroup: "All Restaurants",
      dishesUnit: "dishes",
      offeredDishesHeading: "Offered Dishes",
      allCategories: "All",
      ingredients: "Ingredients:",
      featuredDish: "Featured",
      openVenue: "Venue Page",
      orderDish: "Order",
      emptyDishes: "This restaurant has not added any dishes yet.",
      emptyCategoryDishes: "No dishes in this category yet.",
      emptySidebar: "No matching restaurants found.",
      selectPrompt: "Select a restaurant from the list to view its offered dishes.",
    },
  }[locale === "hy" || locale === "ru" ? locale : "en"];

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="p-4 border-b border-[hsl(var(--border))] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-black tracking-tight flex items-center gap-1.5">
            <Store className="w-4 h-4 text-emerald-500" />
            <span>{labels.sidebarTitle}</span>
          </h2>
          <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-xs font-black tabular-nums">
            {filteredRestaurants.length}
          </span>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[hsl(var(--muted-foreground))] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={labels.searchPlaceholder}
            className="w-full pl-8 pr-8 py-2 rounded-xl bg-[hsl(var(--background))] border border-[hsl(var(--border))] text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {restaurants.length > 0 && (
          <LocationSelect
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value)}
            placeholder={t.discover?.allLocations || labels.allCities}
            disablePlaceholder={false}
            className={`px-3 py-2 rounded-xl border text-xs transition-all cursor-pointer ${
              cityFilter
                ? "bg-emerald-500/10 border-emerald-500/50 text-emerald-700 dark:text-emerald-300 shadow-sm"
                : "bg-[hsl(var(--background))] border-[hsl(var(--border))] hover:border-emerald-500/40"
            }`}
          />
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 space-y-2 max-h-[68vh] lg:max-h-[calc(100vh-250px)]">
        {loadingList ? (
          <div className="space-y-2 p-2">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-16 rounded-xl bg-[hsl(var(--muted))]/60 animate-pulse" />
            ))}
          </div>
        ) : filteredRestaurants.length > 0 ? (
          filteredRestaurants.map((rest, rIdx) => {
            const isSelected = rest.slug === selectedSlug;
            const prevPromoted = rIdx > 0 ? Boolean(filteredRestaurants[rIdx - 1].isPromoted) : null;
            const showGroupLabel = rIdx === 0 || prevPromoted !== Boolean(rest.isPromoted);

            return (
              <React.Fragment key={rest.id}>
                {showGroupLabel && (
                  <div className="px-1 pt-2 pb-1 flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.16em] text-[hsl(var(--muted-foreground))]">
                    {rest.isPromoted ? (
                      <Sparkles className="w-3 h-3 text-amber-500" />
                    ) : (
                      <Store className="w-3 h-3 text-emerald-500" />
                    )}
                    <span>{rest.isPromoted ? labels.promotedGroup : labels.allGroup}</span>
                    <span className="flex-1 h-px bg-[hsl(var(--border))]" />
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    if (rest.id && (rest.hasMenuShowcasePromo || rest.isPromoted)) {
                      trackAdClick({
                        businessId: rest.id,
                        type: rest.hasMenuShowcasePromo ? "menu_showcase_logo" : "menu_dish_ad",
                      });
                    }
                    handleSelectRestaurant(rest.slug);
                  }}
                  className={`w-full text-left p-3 rounded-xl border transition-all flex items-center gap-3 cursor-pointer group ${
                    isSelected
                      ? "bg-emerald-500/12 border-emerald-500 shadow-md shadow-emerald-500/10"
                      : rest.isPromoted
                      ? "bg-amber-500/[0.04] border-amber-500/35 hover:border-amber-500"
                      : "bg-[hsl(var(--background))]/70 border-[hsl(var(--border))] hover:border-emerald-500/40"
                  }`}
                >
                  <div
                    className={`w-11 h-11 rounded-xl overflow-hidden border shrink-0 bg-[hsl(var(--muted))] flex items-center justify-center ${
                      isSelected
                        ? "border-emerald-500 ring-2 ring-emerald-500/25"
                        : "border-[hsl(var(--border))]"
                    }`}
                  >
                    {rest.logo || rest.coverImage ? (
                      <img
                        src={rest.logo || rest.coverImage}
                        alt={rest.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-base font-black text-emerald-500">
                        {rest.name?.charAt(0)?.toUpperCase() || "R"}
                      </span>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p
                        className={`text-sm font-extrabold truncate ${
                          isSelected
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-[hsl(var(--foreground))]"
                        }`}
                      >
                        {rest.name}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 text-[11px] text-[hsl(var(--muted-foreground))] mt-0.5">
                      <span className="truncate">{rest.city || "Yerevan"}</span>
                      {Number(rest.rating) > 0 && (
                        <span className="inline-flex items-center gap-0.5 text-amber-500 font-bold shrink-0">
                          <Star className="w-2.5 h-2.5 fill-amber-500" />
                          {Number(rest.rating).toFixed(1)}
                        </span>
                      )}
                    </div>

                    <div className="mt-1">
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold">
                        <UtensilsCrossed className="w-2.5 h-2.5" />
                        {rest.dishesCount} {labels.dishesUnit}
                      </span>
                    </div>
                  </div>

                  <ChevronRight
                    className={`w-4 h-4 shrink-0 transition-transform ${
                      isSelected
                        ? "text-emerald-500 translate-x-0.5"
                        : "text-[hsl(var(--muted-foreground))] opacity-40 group-hover:opacity-100"
                    }`}
                  />
                </button>
              </React.Fragment>
            );
          })
        ) : (
          <div className="p-6 text-center text-xs text-[hsl(var(--muted-foreground))]">
            {labels.emptySidebar}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[hsl(var(--background))] text-[hsl(var(--foreground))] pt-28 pb-20 relative overflow-x-clip">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 opacity-[0.025] dark:opacity-[0.045]"
        style={{
          backgroundImage:
            "linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)",
          backgroundSize: "48px 48px",
        }}
      />

      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 space-y-6 relative z-10">
        {/* Mobile Sidebar Toggle */}
        <div className="flex lg:hidden items-center justify-end">
          <button
            type="button"
            onClick={() => setMobileSidebarOpen((v) => !v)}
            className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-emerald-500 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-md cursor-pointer"
          >
            <PanelLeft className="w-4 h-4" />
            <span className="text-white">
              {labels.toggleSidebar} ({filteredRestaurants.length})
            </span>
          </button>
        </div>

        {/* Mobile Quick Restaurant Chips */}
        {!loadingList && filteredRestaurants.length > 0 && (
          <div className="flex lg:hidden items-center gap-2 overflow-x-auto pb-1">
            {filteredRestaurants.map((rest) => {
              const active = rest.slug === selectedSlug;
              return (
                <button
                  key={rest.id}
                  type="button"
                  onClick={() => handleSelectRestaurant(rest.slug)}
                  className={`flex items-center gap-2 px-3 py-2 rounded-xl border shrink-0 transition-all cursor-pointer ${
                    active
                      ? "bg-emerald-500 text-white border-emerald-500 shadow-md"
                      : "bg-[hsl(var(--card))] border-[hsl(var(--border))] text-[hsl(var(--foreground))]"
                  }`}
                >
                  <div className="w-6 h-6 rounded-lg overflow-hidden bg-[hsl(var(--muted))] flex items-center justify-center shrink-0">
                    {rest.logo || rest.coverImage ? (
                      <img
                        src={rest.logo || rest.coverImage}
                        alt={rest.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-[11px] font-black">{rest.name?.charAt(0)}</span>
                    )}
                  </div>
                  <span className="text-xs font-bold whitespace-nowrap">{rest.name}</span>
                </button>
              );
            })}
          </div>
        )}

        {mobileSidebarOpen && (
          <div className="lg:hidden rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] shadow-xl overflow-hidden">
            {renderSidebarContent()}
          </div>
        )}

        {/* Sidebar + Offered Dishes Only */}
        <div className="flex flex-col lg:flex-row items-start gap-6">
          <aside className="hidden lg:block w-[320px] xl:w-[340px] shrink-0 sticky top-24 rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] shadow-lg overflow-hidden">
            {renderSidebarContent()}
          </aside>

          <main id="dishes-canvas" className="flex-1 min-w-0 w-full space-y-5 scroll-mt-28">
            {loadingDetail ? (
              <div className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] py-24 flex items-center justify-center">
                <Loader2 className="w-8 h-8 animate-spin text-emerald-500" />
              </div>
            ) : selectedBusiness ? (
              <>
                {/* Compact Selected Restaurant Bar */}
                <div className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] px-5 py-4 flex flex-wrap items-center justify-between gap-4 shadow-sm">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-12 h-12 rounded-xl overflow-hidden border border-[hsl(var(--border))] bg-[hsl(var(--muted))] flex items-center justify-center shrink-0">
                      {selectedBusiness.logo ? (
                        <img
                          src={selectedBusiness.logo}
                          alt={selectedBusiness.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-lg font-black text-emerald-500">
                          {selectedBusiness.name?.charAt(0)?.toUpperCase() || "R"}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h2 className="text-lg sm:text-xl font-black truncate">
                          {selectedBusiness.name}
                        </h2>
                        <span className="px-2 py-0.5 rounded-lg bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 text-[11px] font-extrabold shrink-0">
                          {dishes.length} {labels.dishesUnit}
                        </span>
                      </div>
                      <p className="text-xs text-[hsl(var(--muted-foreground))] flex items-center gap-1.5 mt-0.5">
                        <MapPin className="w-3 h-3 text-emerald-500 shrink-0" />
                        <span className="truncate">{selectedBusiness.city || "Yerevan"}</span>
                        <span>•</span>
                        <span>{labels.offeredDishesHeading}</span>
                      </p>
                    </div>
                  </div>

                  <Link
                    href={`/business/${selectedBusiness.slug}#menu-section`}
                    className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors shrink-0"
                  >
                    <span className="text-white">{labels.openVenue}</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </Link>
                </div>

                {/* Category Chips */}
                {dishes.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setDishCategory("all")}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                        dishCategory === "all"
                          ? "bg-emerald-500 text-white border-emerald-500"
                          : "bg-[hsl(var(--card))] text-[hsl(var(--muted-foreground))] border-[hsl(var(--border))] hover:text-[hsl(var(--foreground))]"
                      }`}
                    >
                      {labels.allCategories} ({dishes.length})
                    </button>
                    {dishCategories.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setDishCategory(cat)}
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                          dishCategory === cat
                            ? "bg-emerald-500 text-white border-emerald-500"
                            : "bg-[hsl(var(--card))] text-[hsl(var(--muted-foreground))] border-[hsl(var(--border))] hover:text-[hsl(var(--foreground))]"
                        }`}
                      >
                        {getDishCategoryLabel(cat, locale)}
                      </button>
                    ))}
                  </div>
                )}

                {/* Offered Dishes Grid ONLY */}
                {visibleDishes.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
                    {visibleDishes.map((dish, idx) => (
                      <div
                        key={dish._id || dish.id || `${dish.name}-${idx}`}
                        className={`group rounded-2xl border overflow-hidden bg-[hsl(var(--card))] transition-all duration-300 hover:-translate-y-1 hover:shadow-xl flex flex-col justify-between ${
                          dish.isPromoted
                            ? "border-amber-500/50 shadow-md shadow-amber-500/10"
                            : "border-[hsl(var(--border))] hover:border-emerald-500/45 shadow-sm"
                        }`}
                      >
                        <div>
                          <div className="relative h-48 overflow-hidden bg-[hsl(var(--muted))]/40">
                            {dish.image ? (
                              <img
                                src={dish.image}
                                alt={dish.name}
                                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-emerald-500/10 via-teal-500/5 to-amber-500/10">
                                <UtensilsCrossed className="w-11 h-11 text-emerald-500/40" />
                              </div>
                            )}

                            <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/10 to-transparent" />

                            <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                              {dish.category && (
                                <span className="px-2.5 py-1 rounded-lg bg-black/60 backdrop-blur-md text-white text-[10px] font-bold">
                                  {getDishCategoryLabel(dish.category, locale)}
                                </span>
                              )}
                              {(dish.isSpecialOffer || dish.isPromoted) && (
                                <span className="ml-auto inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 text-white text-[10px] font-black shadow">
                                  <Sparkles className="w-3 h-3" />
                                  {dish.promoBadgeLabel ||
                                    (dish.isSpecialOffer
                                      ? locale === "hy"
                                        ? "Հատուկ առաջարկ"
                                        : locale === "ru"
                                        ? "Спецпредложение"
                                        : "Special Offer"
                                      : labels.featuredDish)}
                                </span>
                              )}
                            </div>

                            <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between gap-2">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="px-3 py-1 rounded-xl bg-emerald-500 text-white font-black text-sm shadow-lg tabular-nums">
                                  {Number(
                                    dish.specialPrice && dish.specialPrice > 0
                                      ? dish.specialPrice
                                      : dish.price || 0
                                  ).toLocaleString()}{" "}
                                  ֏
                                </span>
                                {dish.specialPrice &&
                                  dish.price &&
                                  dish.price > dish.specialPrice && (
                                    <span className="px-2 py-0.5 rounded-lg bg-black/65 backdrop-blur-md text-white/85 text-xs line-through tabular-nums">
                                      {Number(dish.price).toLocaleString()} ֏
                                    </span>
                                  )}
                              </div>
                              {dish.weight && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-black/65 backdrop-blur-md text-white text-[11px] font-bold">
                                  <Scale className="w-3 h-3 text-emerald-400" />
                                  {dish.weight}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="p-4 space-y-2">
                            <h3 className="text-base font-extrabold text-[hsl(var(--foreground))] group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors line-clamp-1">
                              {dish.name}
                            </h3>
                            {dish.promoTagline && (dish.isSpecialOffer || dish.isPromoted) && (
                              <p className="text-[11px] font-bold text-amber-600 dark:text-amber-400">
                                {dish.promoTagline}
                              </p>
                            )}
                            {(dish.ingredients || dish.description) && (
                              <p className="text-xs text-[hsl(var(--muted-foreground))] leading-relaxed line-clamp-2">
                                <span className="font-bold text-[hsl(var(--foreground))]/80 mr-1">
                                  {labels.ingredients}
                                </span>
                                {dish.ingredients || dish.description}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="px-4 pb-4 pt-2 border-t border-[hsl(var(--border))]/50">
                          <Link
                            href={`/business/${selectedBusiness.slug}#menu-section`}
                            onClick={() => {
                              if (selectedBusiness?._id && (dish.isSpecialOffer || dish.isPromoted)) {
                                trackAdClick({
                                  businessId: selectedBusiness._id,
                                  type: "menu_dish_ad",
                                  targetItemId: dish._id || dish.id,
                                  targetItemName: dish.name,
                                });
                              }
                            }}
                            className="w-full py-2.5 px-3 rounded-xl bg-emerald-500/10 hover:bg-emerald-500 text-emerald-600 dark:text-emerald-400 hover:text-white border border-emerald-500/20 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-all"
                          >
                            <span>{labels.orderDish}</span>
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </Link>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-dashed border-[hsl(var(--border))] bg-[hsl(var(--card))]/60 p-12 text-center space-y-3">
                    <UtensilsCrossed className="w-9 h-9 text-emerald-500/50 mx-auto" />
                    <p className="text-sm text-[hsl(var(--muted-foreground))]">
                      {dishes.length > 0 && dishCategory !== "all"
                        ? labels.emptyCategoryDishes
                        : labels.emptyDishes}
                    </p>
                    {dishes.length > 0 && dishCategory !== "all" && (
                      <button
                        type="button"
                        onClick={() => setDishCategory("all")}
                        className="px-4 py-1.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500 text-emerald-600 dark:text-emerald-400 hover:text-white border border-emerald-500/20 text-xs font-bold transition-colors cursor-pointer"
                      >
                        {labels.allCategories} ({dishes.length})
                      </button>
                    )}
                  </div>
                )}
              </>
            ) : (
              <div className="rounded-2xl border border-dashed border-[hsl(var(--border))] bg-[hsl(var(--card))]/60 p-14 text-center space-y-2">
                <Store className="w-9 h-9 text-emerald-500 mx-auto opacity-75" />
                <p className="text-sm text-[hsl(var(--muted-foreground))]">
                  {labels.selectPrompt}
                </p>
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
