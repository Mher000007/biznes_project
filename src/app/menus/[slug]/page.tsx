"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import axios from "axios";
import { useI18n } from "@/i18n";
import { useAuth } from "@/context/AuthContext";
import { getApiUrl } from "@/lib/utils";
import { getOpenStatus } from "@/components/discover/BusinessCard";
import MenuAndCustomOrderSection from "@/components/business/MenuAndCustomOrderSection";
import StatusRibbon, { resolveFeaturedStatusDisplay } from "@/components/common/StatusRibbon";
import {
  ArrowLeft,
  Building2,
  MapPin,
  Star,
  Gift,
  Users,
  CheckCircle2,
  UtensilsCrossed,
  Layers,
  Loader2,
  ExternalLink,
} from "lucide-react";

interface RestaurantOffer {
  _id: string;
  packageName: string;
  pricingMode?: "per_person" | "flat_package";
  pricePerPerson?: number;
  minGuests?: number;
  maxGuests?: number;
  image?: string;
  description?: string;
  foodItems?: Array<{ id: string; name: string; weight?: string }>;
  extraServices?: Array<{ id: string; name: string; price: number }>;
  dishes?: string[];
  dishesEn?: string[];
  dishesRu?: string[];
  pax?: number;
  price?: number;
  inclusions?: string[];
  location?: string;
  atmosphere?: string;
}

export default function RestaurantMenuDetailsPage() {
  const params = useParams();
  const slug = typeof params?.slug === "string" ? params.slug : Array.isArray(params?.slug) ? params.slug[0] : "";
  const { locale, t } = useI18n();
  const { currentUser } = useAuth();

  const [loading, setLoading] = useState(true);
  const [business, setBusiness] = useState<any>(null);
  const [offers, setOffers] = useState<RestaurantOffer[]>([]);

  const isBusinessUser =
    currentUser?.role === "business_owner" || currentUser?.accountType === "business";

  useEffect(() => {
    if (!slug) return;
    let mounted = true;

    async function loadRestaurantAndOffers() {
      setLoading(true);
      try {
        const api = getApiUrl();
        const bizRes = await axios.get(`${api}/businesses/slug/${slug}`);
        if (bizRes.data?.success && bizRes.data?.data) {
          const biz = bizRes.data.data;
          biz.operatingHours = biz.operatingHours || biz.metadata?.operatingHours || [];
          if (!mounted) return;
          setBusiness(biz);

          if (biz._id) {
            try {
              const offRes = await axios.get(`${api}/offers/business/${biz._id}`);
              if (mounted && offRes.data?.success && Array.isArray(offRes.data.data)) {
                setOffers(offRes.data.data);
              }
            } catch {
              // ignore offers failure
            }
          }
        }
      } catch (err) {
        console.warn("Failed to load restaurant menu page:", err);
      } finally {
        if (mounted) setLoading(false);
      }
    }

    loadRestaurantAndOffers();
    return () => {
      mounted = false;
    };
  }, [slug]);

  const labels = {
    hy: {
      backToMenus: "Բոլոր ռեստորանների մենյուները",
      openFullProfile: "Ռեստորանի ամբողջական էջը",
      recommended: "Առաջարկվող",
      dishesCount: "ուտեստ",
      setsCount: "սեթ",
      offersCount: "առաջարկ",
      offersSectionTitle: "Ռեստորանի Հատուկ Առաջարկներ և Փաթեթներ",
      offersSectionSubtitle: "Պատրաստի տոնական, ընտանեկան և խմբակային առաջարկներ տվյալ ռեստորանից:",
      servicesSectionTitle: "Այլ Առաջարկներ և Ծառայություններ",
      pax: "անձ",
      includedDishes: "Ներառված ուտեստներ՝",
      inclusions: "Հավելյալ ներառումներ՝",
      bookOffer: "Ամրագրել ռեստորանի էջում",
      notFoundTitle: "Ռեստորանը չի գտնվել",
      notFoundDesc: "Ստուգեք հղումը կամ վերադարձեք ռեստորանների մենյուների ցանկ:",
      noOffers: "Տվյալ ռեստորանը դեռ հավելյալ փաթեթային առաջարկներ չի տեղադրել:",
    },
    ru: {
      backToMenus: "Все меню ресторанов",
      openFullProfile: "Страница заведения",
      recommended: "Рекомендуем",
      dishesCount: "блюд",
      setsCount: "сетов",
      offersCount: "предлож.",
      offersSectionTitle: "Специальные предложения и пакеты",
      offersSectionSubtitle: "Готовые праздничные и групповые предложения этого ресторана:",
      servicesSectionTitle: "Услуги и предложения",
      pax: "перс.",
      includedDishes: "Включённые блюда:",
      inclusions: "Включено дополнительно:",
      bookOffer: "Забронировать на странице",
      notFoundTitle: "Ресторан не найден",
      notFoundDesc: "Проверьте ссылку или вернитесь к списку ресторанов.",
      noOffers: "Дополнительные пакетные предложения пока не добавлены.",
    },
    en: {
      backToMenus: "All Restaurant Menus",
      openFullProfile: "Full Venue Profile",
      recommended: "Featured",
      dishesCount: "dishes",
      setsCount: "sets",
      offersCount: "offers",
      offersSectionTitle: "Restaurant Special Offers & Packages",
      offersSectionSubtitle: "Curated group, celebration, and banquet offers from this restaurant:",
      servicesSectionTitle: "Services & Venue Offers",
      pax: "pax",
      includedDishes: "Included Dishes:",
      inclusions: "Extra Inclusions:",
      bookOffer: "Reserve on Venue Page",
      notFoundTitle: "Restaurant Not Found",
      notFoundDesc: "Check the link or go back to the restaurants menu directory.",
      noOffers: "This restaurant has not added package offers yet.",
    },
  }[locale === "hy" || locale === "ru" ? locale : "en"];

  if (loading) {
    return (
      <div className="min-h-screen bg-[hsl(var(--background))] flex items-center justify-center pt-20">
        <Loader2 className="w-9 h-9 animate-spin text-emerald-500" />
      </div>
    );
  }

  if (!business) {
    return (
      <div className="min-h-screen bg-[hsl(var(--background))] text-[hsl(var(--foreground))] pt-32 pb-20 px-4">
        <div className="max-w-xl mx-auto rounded-3xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-10 text-center space-y-4">
          <Building2 className="w-12 h-12 text-emerald-500 mx-auto" />
          <h1 className="text-2xl font-black">{labels.notFoundTitle}</h1>
          <p className="text-sm text-[hsl(var(--muted-foreground))]">{labels.notFoundDesc}</p>
          <Link
            href="/menus"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 text-white text-xs font-bold"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{labels.backToMenus}</span>
          </Link>
        </div>
      </div>
    );
  }

  const openStatus = getOpenStatus(business.operatingHours, t);
  const isClosed = openStatus.isOpen === false;
  const dishesCount = Array.isArray(business.menu) ? business.menu.length : 0;
  const setsCount = Array.isArray(business.sets) ? business.sets.length : 0;
  const servicesList: any[] = Array.isArray(business.services) ? business.services : [];
  const heroRibbon = business.isPromoted
    ? resolveFeaturedStatusDisplay(
        business.menuShowcase?.active ? business.menuShowcase : business.featuredSlider,
        locale,
        true
      ) || {
        label: labels.recommended,
        bgColor: "#00c85373",
        foldColor: "#00963f66",
      }
    : null;

  return (
    <div className="min-h-screen bg-[hsl(var(--background))] text-[hsl(var(--foreground))] pt-28 pb-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        {/* Breadcrumb + Full Profile Button */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/menus"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[hsl(var(--card))] border border-[hsl(var(--border))] text-xs font-bold hover:border-emerald-500/40 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{labels.backToMenus}</span>
          </Link>

          <Link
            href={`/business/${business.slug}`}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400 text-xs font-bold hover:bg-emerald-500 hover:text-white transition-all"
          >
            <span>{labels.openFullProfile}</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
        </div>

        {/* Architectural Restaurant Identity Hero Card */}
        <div className="relative rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] shadow-lg">
          {heroRibbon && (
            <StatusRibbon
              label={heroRibbon.label}
              bgColor={heroRibbon.bgColor}
              foldColor={heroRibbon.foldColor}
            />
          )}

          <div className="h-32 sm:h-40 w-full relative overflow-hidden rounded-t-[15px] bg-slate-900">
            {business.images?.[0] ? (
              <img
                src={business.images[0]}
                alt={business.name}
                className="w-full h-full object-cover opacity-55"
              />
            ) : (
              <div className="w-full h-full bg-[#18201c]" />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[hsl(var(--card))] via-black/30 to-transparent" />
          </div>

          <div className="px-6 sm:px-8 pb-6 sm:pb-8 -mt-12 relative z-10 flex flex-col md:flex-row md:items-end gap-6">
            <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl overflow-hidden border-2 border-emerald-500/40 bg-[hsl(var(--card))] p-1 flex items-center justify-center shrink-0 shadow-xl">
              <div className="w-full h-full rounded-xl overflow-hidden bg-[hsl(var(--muted))] flex items-center justify-center">
                {business.logo ? (
                  <img src={business.logo} alt={business.name} className="w-full h-full object-cover" />
                ) : (
                  <span className="text-3xl font-black text-emerald-500">
                    {business.name?.charAt(0)?.toUpperCase() || "R"}
                  </span>
                )}
              </div>
            </div>

            <div className="flex-1 space-y-2.5 pt-2">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl sm:text-3xl font-black tracking-tight">{business.name}</h1>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                    openStatus.isOpen
                      ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                      : "bg-red-500/10 text-red-500"
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${openStatus.isOpen ? "bg-emerald-500" : "bg-red-500"}`} />
                  {openStatus.text}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs text-[hsl(var(--muted-foreground))]">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-emerald-500" />
                  {business.address ? `${business.address}, ` : ""}
                  {business.city || "Yerevan"}
                </span>
                {Number(business.rating) > 0 && (
                  <span className="inline-flex items-center gap-1 text-amber-500 font-bold">
                    <Star className="w-3.5 h-3.5 fill-amber-500" />
                    {Number(business.rating).toFixed(1)} ({business.reviewCount || 0})
                  </span>
                )}
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <a
                  href="#menu-section"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-bold transition-colors"
                >
                  <UtensilsCrossed className="w-3.5 h-3.5" />
                  {dishesCount} {labels.dishesCount}
                </a>
                <a
                  href="#menu-section"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 text-xs font-bold transition-colors"
                >
                  <Layers className="w-3.5 h-3.5" />
                  {setsCount} {labels.setsCount}
                </a>
                <a
                  href="#offers-section"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 text-xs font-bold transition-colors"
                >
                  <Gift className="w-3.5 h-3.5" />
                  {offers.length + servicesList.length} {labels.offersCount}
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* Dishes, Combo Sets & Custom Menu Builder (50% prepayment + QR + Text Code) */}
        <MenuAndCustomOrderSection
          business={business}
          isBusinessUser={isBusinessUser}
          isClosed={isClosed}
        />

        {/* Restaurant Banquet / Package Offers */}
        <section id="offers-section" className="space-y-6">
          <div className="space-y-1">
            <h2 className="text-2xl font-black tracking-tight flex items-center gap-2.5">
              <Gift className="w-6 h-6 text-amber-500" />
              <span>{labels.offersSectionTitle}</span>
            </h2>
            <p className="text-sm text-[hsl(var(--muted-foreground))]">{labels.offersSectionSubtitle}</p>
          </div>

          {offers.length > 0 || servicesList.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {offers.map((offer) => {
                const isPerPerson =
                  offer.pricingMode === "per_person" ||
                  (offer.pricingMode !== "flat_package" && (Number(offer.pricePerPerson) || 0) > 0);
                const displayOfferPrice = isPerPerson
                  ? Number(offer.pricePerPerson) || 0
                  : Number(offer.price) || 0;
                const dishList =
                  Array.isArray(offer.foodItems) && offer.foodItems.length > 0
                    ? offer.foodItems.map((f) => f.name)
                    : locale === "hy"
                      ? offer.dishes || []
                      : locale === "ru"
                        ? offer.dishesRu?.length ? offer.dishesRu : offer.dishes || []
                        : offer.dishesEn?.length ? offer.dishesEn : offer.dishes || [];
                const serviceChips =
                  Array.isArray(offer.extraServices) && offer.extraServices.length > 0
                    ? offer.extraServices
                    : null;

                return (
                  <div
                    key={offer._id}
                    className="rounded-3xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] overflow-hidden shadow-sm hover:shadow-xl hover:border-emerald-500/40 transition-all flex flex-col justify-between"
                  >
                    <div>
                      {offer.image && (
                        <div className="h-40 w-full relative overflow-hidden border-b border-[hsl(var(--border))] bg-[hsl(var(--muted))]">
                          <img src={offer.image} alt={offer.packageName} className="w-full h-full object-cover" />
                          <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-black/65 text-white text-[10px] font-bold backdrop-blur-sm">
                            {isPerPerson
                              ? locale === "hy" ? "Աթոռավճարով փաթեթ" : locale === "ru" ? "Оплата за гостя" : "Per-Seat Package"
                              : locale === "hy" ? "Փաթեթ" : "Package"}
                          </span>
                        </div>
                      )}

                      <div className="p-6 space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <h3 className="text-lg font-extrabold text-[hsl(var(--foreground))]">
                            {offer.packageName}
                          </h3>
                          {displayOfferPrice > 0 && (
                            <span className="px-3 py-1 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 text-sm font-black shrink-0 tabular-nums">
                              {displayOfferPrice.toLocaleString()} ֏{isPerPerson ? (locale === "hy" ? "/անձ" : "/seat") : ""}
                            </span>
                          )}
                        </div>

                        {offer.description && (
                          <p className="text-xs text-[hsl(var(--muted-foreground))] line-clamp-2 leading-relaxed">
                            {offer.description}
                          </p>
                        )}

                        <div className="flex flex-wrap gap-2 text-xs text-[hsl(var(--muted-foreground))]">
                          {(offer.minGuests || offer.pax) && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[hsl(var(--muted))]/60 font-semibold">
                              <Users className="w-3.5 h-3.5 text-emerald-500" />
                              {isPerPerson && offer.maxGuests
                                ? `${offer.minGuests || offer.pax || 10}–${offer.maxGuests}`
                                : offer.pax}{" "}
                              {labels.pax}
                            </span>
                          )}
                          {offer.atmosphere && (
                            <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-semibold capitalize">
                              {offer.atmosphere}
                            </span>
                          )}
                        </div>

                        {dishList.length > 0 && (
                          <div className="space-y-1.5 pt-1">
                            <p className="text-xs font-bold text-[hsl(var(--foreground))]/80">
                              {labels.includedDishes}
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {dishList.slice(0, 6).map((d, i) => (
                                <span
                                  key={i}
                                  className="px-2.5 py-1 rounded-lg bg-[hsl(var(--muted))]/50 border border-[hsl(var(--border))] text-[11px] font-medium"
                                >
                                  {d}
                                </span>
                              ))}
                              {dishList.length > 6 && (
                                <span className="px-2 py-1 text-[11px] text-[hsl(var(--muted-foreground))] font-semibold">
                                  +{dishList.length - 6}
                                </span>
                              )}
                            </div>
                          </div>
                        )}

                        {serviceChips ? (
                          <div className="space-y-1 pt-1">
                            <p className="text-xs font-bold text-[hsl(var(--foreground))]/80">
                              {locale === "hy" ? "Լրացուցիչ ծառայություններ" : labels.inclusions}
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {serviceChips.map((srv) => (
                                <span
                                  key={srv.id}
                                  className="px-2 py-0.5 rounded-md bg-[hsl(var(--muted))]/60 border border-[hsl(var(--border))] text-[11px]"
                                >
                                  {srv.name}
                                </span>
                              ))}
                            </div>
                          </div>
                        ) : (
                          offer.inclusions &&
                          offer.inclusions.length > 0 && (
                            <div className="space-y-1 pt-1">
                              <p className="text-xs font-bold text-[hsl(var(--foreground))]/80">
                                {labels.inclusions}
                              </p>
                              <ul className="space-y-1">
                                {offer.inclusions.map((inc, i) => (
                                  <li key={i} className="text-xs text-[hsl(var(--muted-foreground))] flex items-center gap-1.5">
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                                    <span>{inc}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )
                        )}
                      </div>
                    </div>

                    <div className="px-6 pb-6 pt-1">
                      <Link
                        href={offer._id ? `/packages/${offer._id}` : `/business/${business.slug}`}
                        className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold text-center transition-colors inline-flex items-center justify-center gap-1.5"
                      >
                        <span>
                          {locale === "hy"
                            ? "Ուսումնասիրել և հաշվել գինը"
                            : locale === "ru"
                              ? "Изучить и рассчитать цену"
                              : "Explore & Customize Package"}
                        </span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                );
              })}

              {servicesList.map((srv: any, idx: number) => (
                <div
                  key={srv._id || srv.id || idx}
                  className="rounded-3xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-6 shadow-sm flex flex-col justify-between space-y-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-base font-extrabold">{srv.name}</h3>
                      {srv.price > 0 && (
                        <span className="px-3 py-1 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-xs font-black shrink-0">
                          {Number(srv.price).toLocaleString()} ֏
                        </span>
                      )}
                    </div>
                    {srv.description && (
                      <p className="text-xs text-[hsl(var(--muted-foreground))] leading-relaxed">
                        {srv.description}
                      </p>
                    )}
                  </div>

                  <Link
                    href={`/business/${business.slug}`}
                    className="w-full py-2.5 px-4 rounded-xl bg-[hsl(var(--muted))]/70 hover:bg-emerald-500 hover:text-white text-xs font-bold text-center transition-colors"
                  >
                    {labels.bookOffer}
                  </Link>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-[hsl(var(--border))] p-8 text-center text-sm text-[hsl(var(--muted-foreground))]">
              {labels.noOffers}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
