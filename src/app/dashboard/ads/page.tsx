"use client";
import React, { useState, useEffect } from "react";
import axios from "axios";
import Link from "next/link";
import { getApiUrl } from "@/lib/utils";
import { useAuth } from "@/context/AuthContext";
import { useI18n } from "@/i18n";
import {
  Megaphone,
  Sparkles,
  Crown,
  MapPin,
  Utensils,
  TrendingUp,
  CheckCircle2,
  Clock,
  CreditCard,
  Lock,
  Loader2,
  X,
  Trash2,
  Star,
  ArrowRight,
  Flame,
} from "lucide-react";

interface AdPackageConfig {
  type: "menu_dish_ad" | "recommended_restaurant" | "discover_badge_map" | "vip_package";
  titleHy: string;
  titleEn: string;
  titleRu: string;
  descHy: string;
  descEn: string;
  descRu: string;
  perksHy: string[];
  perksEn: string[];
  badgeHy?: string;
  badgeEn?: string;
  colorClass: string;
  iconName: "utensils" | "star" | "map" | "crown";
  durations: Array<{ days: number; price: number }>;
}

const AD_PACKAGES: AdPackageConfig[] = [
  {
    type: "menu_dish_ad",
    titleHy: "Մենյուի Ուտեստի / Սեթի Գովազդ",
    titleEn: "Menu Dish / Set Spotlight Ad",
    titleRu: "Реклама блюда / сета на главной",
    descHy: "Ցուցադրեք ձեր ամենահամեղ ուտեստը կամ սեթը գլխավոր էջի դիզայներական մենյուի բաժնում՝ հատուկ գովազդային առաջարկով:",
    descEn: "Promote a signature dish or combo set directly in the Homepage Menu Showcase with your custom promotional offer.",
    descRu: "Продвигайте фирменное блюдо или сет прямо в витрине меню на главной странице.",
    perksHy: [
      "Գլխավոր էջի «Գովազդվող Առաջարկ» բաժնում տեղադրում",
      "Անմիջական անցում դեպի ռեստորանի մենյու և պատվեր",
      "«Հատուկ Առաջարկ» վառ պիտակ նկարի վրա",
    ],
    perksEn: [
      "Featured placement in Homepage Menu Spotlight",
      "Direct click-through to your restaurant menu & custom order",
      "Eye-catching Promoted Offer badge on the dish card",
    ],
    colorClass: "from-emerald-500 to-teal-600",
    iconName: "utensils",
    durations: [
      { days: 7, price: 12000 },
      { days: 14, price: 20000 },
      { days: 30, price: 35000 },
    ],
  },
  {
    type: "recommended_restaurant",
    titleHy: "Առաջարկվող Ռեստորանների Ցանկ",
    titleEn: "Recommended Restaurants Placement",
    titleRu: "Попадание в список рекомендуемых",
    descHy: "Հայտնվեք գլխավոր էջի «Առաջարկվող Ռեստորաններ» բաժնում և ստացեք առաջնահերթ տեսանելիություն այցելուների շրջանում:",
    descEn: "Get featured in the Homepage Recommended Restaurants carousel and priority ranking across the platform.",
    descRu: "Попадите в карусель рекомендуемых ресторанов на главной и получите приоритет в поиске.",
    perksHy: [
      "Ցուցադրում գլխավոր էջի «Առաջարկվող» սլայդերում",
      "Տեսանելիության 3x աճ ամենօրյա այցելուների համար",
      "Առաջնահերթ դիրք կատալոգի վերևում",
    ],
    perksEn: [
      "Featured inside the Homepage Recommended slider",
      "Up to 3x higher profile visibility for daily visitors",
      "Priority ranking boost at top of directory",
    ],
    colorClass: "from-blue-500 to-indigo-600",
    iconName: "star",
    durations: [
      { days: 7, price: 15000 },
      { days: 14, price: 25000 },
      { days: 30, price: 45000 },
    ],
  },
  {
    type: "discover_badge_map",
    titleHy: "Discover Տարբերանշան + Քարտեզի VIP Պին",
    titleEn: "Discover Badge & Distinct Map Marker",
    titleRu: "Значок «Рекомендуем» + VIP метка на карте",
    descHy: "Առանձնացեք Discover էջում ոսկեգույն «Առաջարկվում է» տարբերանշանով և քարտեզի վրա տարբերվող ոսկեգույն մարկերով:",
    descEn: "Stand out on Discover with a glowing golden Recommended badge and a distinct gold star marker on the map.",
    descRu: "Выделитесь в каталоге Discover золотым значком и особой золотой меткой на карте.",
    perksHy: [
      "Ոսկեգույն «Առաջարկվում է» տարբերանշան քարտի վրա",
      "Տարբերվող ոսկեգույն թագ/աստղ պին քարտեզի վրա",
      "Առաջնահերթ տեսակավորում Discover ցանկում",
    ],
    perksEn: [
      "Glowing golden Recommended badge on Discover card",
      "Distinct golden crown/star marker on interactive map",
      "Higher placement in Discover search results",
    ],
    badgeHy: "ՀԱՅՏՆԻ ԸՆՏՐՈՒԹՅՈՒՆ",
    badgeEn: "POPULAR",
    colorClass: "from-amber-500 to-orange-600",
    iconName: "map",
    durations: [
      { days: 7, price: 10000 },
      { days: 14, price: 18000 },
      { days: 30, price: 32000 },
    ],
  },
  {
    type: "vip_package",
    titleHy: "Ամբողջական VIP Առաջխաղացում (Բոլորը Մեկում)",
    titleEn: "All-In VIP Growth Spotlight",
    titleRu: "VIP Продвижение (Всё включено)",
    descHy: "Առավելագույն տեսանելիություն ամբողջ կայքում՝ Գլխավոր էջի ուտեստի գովազդ + Առաջարկվող ցանկ + Discover տարբերանշան + Քարտեզի ոսկե պին:",
    descEn: "Maximum exposure everywhere: Homepage Dish Ad + Recommended Slider + Discover Badge + Distinct Gold Map Pin.",
    descRu: "Максимальный охват: реклама блюда + рекомендуемый список + значок Discover + золотая метка на карте.",
    perksHy: [
      "Ներառում է բոլոր 3 գովազդային ծառայությունները միասին",
      "Ամենաբարձր դիրքը Discover-ում և գլխավոր էջում",
      "Մինչև 35% խնայողություն առանձին փաթեթների համեմատ",
    ],
    perksEn: [
      "Includes all 3 advertising placements combined",
      "Top #1 priority position across Homepage & Discover",
      "Save up to 35% compared to individual boosts",
    ],
    badgeHy: "ԱՌԱՎԵԼԱԳՈՒՅՆ ԱՐԴՅՈՒՆՔ",
    badgeEn: "BEST VALUE",
    colorClass: "from-amber-400 via-yellow-500 to-orange-500",
    iconName: "crown",
    durations: [
      { days: 14, price: 38000 },
      { days: 30, price: 65000 },
    ],
  },
];

export default function DashboardAdsPage() {
  const { currentUser } = useAuth();
  const { locale } = useI18n();

  const [business, setBusiness] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [selectedDurations, setSelectedDurations] = useState<Record<string, number>>({
    menu_dish_ad: 14,
    recommended_restaurant: 14,
    discover_badge_map: 14,
    vip_package: 30,
  });

  // Checkout Modal State
  const [checkoutPkg, setCheckoutPkg] = useState<AdPackageConfig | null>(null);
  const [selectedTargetItemKey, setSelectedTargetItemKey] = useState("");
  const [adTagline, setAdTagline] = useState("");
  const [cardNumber, setCardNumber] = useState("");
  const [expiry, setExpiry] = useState("");
  const [cvc, setCvc] = useState("");
  const [cardName, setCardName] = useState("");
  const [paying, setPaying] = useState(false);
  const [paySuccess, setPaySuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadBusiness = async () => {
    setLoading(true);
    try {
      const token = typeof window !== "undefined" ? window.localStorage.getItem("token") : null;
      if (!token) {
        setLoading(false);
        return;
      }
      const res = await axios.get(`${getApiUrl()}/businesses/me/all`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.data?.success && res.data.data?.length > 0) {
        const bId = res.data.data[0]._id;
        const fullRes = await axios.get(`${getApiUrl()}/businesses/${bId}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        setBusiness(fullRes.data?.data || res.data.data[0]);
      }
    } catch (err) {
      console.error("Failed to load business for ads:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBusiness();
  }, [currentUser]);

  const catalogOptions = [
    ...((business?.menu || []).map((m: any, i: number) => ({
      key: `dish:${m._id || i}`,
      id: String(m._id || `dish-${i}`),
      type: "dish",
      name: m.name,
      price: m.price,
      image: m.image || "",
    })) || []),
    ...((business?.sets || []).map((s: any, i: number) => ({
      key: `set:${s._id || i}`,
      id: String(s._id || `set-${i}`),
      type: "set",
      name: s.name,
      price: s.price,
      image: s.image || "",
    })) || []),
  ];

  const openCheckout = (pkg: AdPackageConfig) => {
    setErrorMsg(null);
    setPaySuccess(false);
    setCheckoutPkg(pkg);
    setAdTagline(
      locale === "hy"
        ? "Հատուկ առաջարկ մեր մենյուից"
        : locale === "ru"
        ? "Специальное предложение из меню"
        : "Special Dish Spotlight"
    );
    if (catalogOptions.length > 0) {
      setSelectedTargetItemKey(catalogOptions[0].key);
    } else {
      setSelectedTargetItemKey("");
    }
  };

  const handleActivateAd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business?._id || !checkoutPkg) return;
    setPaying(true);
    setErrorMsg(null);

    const days = selectedDurations[checkoutPkg.type] || checkoutPkg.durations[0].days;
    const durObj = checkoutPkg.durations.find((d) => d.days === days) || checkoutPkg.durations[0];
    const targetItem = catalogOptions.find((c) => c.key === selectedTargetItemKey);

    try {
      const token = typeof window !== "undefined" ? window.localStorage.getItem("token") : null;
      await axios.post(
        `${getApiUrl()}/businesses/${business._id}/promotions`,
        {
          type: checkoutPkg.type,
          title: locale === "hy" ? checkoutPkg.titleHy : locale === "ru" ? checkoutPkg.titleRu : checkoutPkg.titleEn,
          targetItemId: targetItem?.id,
          targetItemName: targetItem?.name || business.name,
          targetItemImage: targetItem?.image || business.logo || "",
          targetItemPrice: targetItem?.price || 0,
          targetItemType: targetItem?.type || "dish",
          tagline: adTagline.trim(),
          durationDays: durObj.days,
          pricePaid: durObj.price,
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      setPaySuccess(true);
      await loadBusiness();
      setTimeout(() => {
        setCheckoutPkg(null);
        setPaySuccess(false);
        setCardNumber("");
        setExpiry("");
        setCvc("");
        setCardName("");
      }, 1400);
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || "Failed to activate promotion");
    } finally {
      setPaying(false);
    }
  };

  const handleCancelPromotion = async (promoId: string) => {
    if (!business?._id) return;
    try {
      const token = typeof window !== "undefined" ? window.localStorage.getItem("token") : null;
      await axios.delete(`${getApiUrl()}/businesses/${business._id}/promotions/${promoId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      await loadBusiness();
    } catch (err) {
      console.error("Failed to cancel promotion:", err);
    }
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-emerald-500" />
      </div>
    );
  }

  if (!business) {
    return (
      <div className="max-w-2xl mx-auto mt-10 p-8 text-center bg-[hsl(var(--card))] border border-[hsl(var(--border))] rounded-3xl">
        <p className="text-sm text-[hsl(var(--muted-foreground))]">
          {locale === "hy"
            ? "Գովազդներ միացնելու համար նախ ստեղծեք ձեր բիզնես էջը:"
            : "Please create your business profile first before launching promotions."}
        </p>
        <Link href="/dashboard/profile" className="btn-primary mt-4 px-5 py-2.5 rounded-xl inline-block text-sm font-semibold">
          {locale === "hy" ? "Ստեղծել բիզնես էջ" : "Go to Profile"}
        </Link>
      </div>
    );
  }

  const now = new Date();
  const activePromos = (business.promotions || []).filter(
    (p: any) => p.active && (!p.expiresAt || new Date(p.expiresAt) > now)
  );

  return (
    <div className="max-w-6xl mx-auto space-y-8 pb-12">
      {/* Hero Header */}
      <div className="relative overflow-hidden rounded-3xl border border-amber-500/30 bg-gradient-to-br from-amber-500/10 via-emerald-500/5 to-transparent p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-600 dark:text-amber-400 text-xs font-bold">
              <Megaphone className="w-3.5 h-3.5" />
              <span>{locale === "hy" ? "Բիզնեսի Առաջխաղացում և Գովազդ" : locale === "ru" ? "Реклама и Продвижение" : "Advertising & Growth"}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
              {locale === "hy"
                ? "Ավելացրեք ձեր տեսանելիությունը և ներգրավեք նոր հաճախորդներ"
                : locale === "ru"
                ? "Увеличьте видимость и привлекайте новых клиентов"
                : "Boost Your Visibility & Attract More Customers"}
            </h1>
            <p className="text-xs sm:text-sm text-[hsl(var(--muted-foreground))] leading-relaxed">
              {locale === "hy"
                ? "Ընտրեք գովազդային ծառայություններ՝ ձեր ուտեստները գլխավոր էջում գովազդելու, «Առաջարկվող Ռեստորաններ» ցանկում հայտնվելու և Discover քարտի ու քարտեզի վրա առանձնանալու համար:"
                : "Activate targeted promotions to spotlight dishes on the homepage, rank inside Recommended Restaurants, and stand out with a VIP badge & distinct map pin."}
            </p>
          </div>

          <div className="flex items-center gap-4 shrink-0 bg-[hsl(var(--card))]/90 backdrop-blur-md border border-[hsl(var(--border))] rounded-2xl p-4 shadow-sm">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-white flex items-center justify-center shadow-md">
              <TrendingUp className="w-6 h-6" />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[hsl(var(--muted-foreground))]">
                {locale === "hy" ? "Ակտիվ Գովազդներ" : "Active Ads"}
              </p>
              <p className="text-2xl font-black text-emerald-500">{activePromos.length}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Active Promotions List */}
      {activePromos.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-lg font-bold flex items-center gap-2">
            <Flame className="w-5 h-5 text-amber-500" />
            <span>{locale === "hy" ? "Ակտիվացված Գովազդներ" : "Active Promotions"}</span>
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {activePromos.map((promo: any) => (
              <div
                key={promo._id}
                className="rounded-2xl border border-emerald-500/30 bg-[hsl(var(--card))] p-4 shadow-sm flex items-start justify-between gap-4"
              >
                <div className="flex items-start gap-3 min-w-0">
                  {promo.targetItemImage ? (
                    <img
                      src={promo.targetItemImage}
                      alt={promo.targetItemName || promo.title}
                      className="w-14 h-14 rounded-xl object-cover shrink-0 border border-[hsl(var(--border))]"
                    />
                  ) : (
                    <div className="w-14 h-14 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center shrink-0">
                      <Sparkles className="w-6 h-6" />
                    </div>
                  )}
                  <div className="min-w-0 space-y-1">
                    <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                      <span>{locale === "hy" ? "Ակտիվ է" : "Active"}</span>
                    </div>
                    <h4 className="font-bold text-sm truncate">{promo.title}</h4>
                    {promo.targetItemName && (
                      <p className="text-xs text-[hsl(var(--muted-foreground))] truncate">
                        {promo.targetItemName} {promo.tagline ? `• "${promo.tagline}"` : ""}
                      </p>
                    )}
                    <div className="flex items-center gap-3 text-[11px] text-[hsl(var(--muted-foreground))] pt-1">
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {locale === "hy" ? "Մինչև" : "Until"} {new Date(promo.expiresAt).toLocaleDateString()}
                      </span>
                      <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                        {Number(promo.pricePaid || 0).toLocaleString()} AMD
                      </span>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleCancelPromotion(promo._id)}
                  className="p-2 rounded-xl text-[hsl(var(--muted-foreground))] hover:text-red-500 hover:bg-red-500/10 transition-colors cursor-pointer shrink-0"
                  title={locale === "hy" ? "Կանգնեցնել" : "Stop Ad"}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Available Advertising Packages */}
      <div className="space-y-4">
        <h2 className="text-xl font-bold flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-amber-500" />
          <span>{locale === "hy" ? "Առաջարկվող Գովազդային Ծառայություններ" : "Available Advertising Packages"}</span>
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {AD_PACKAGES.map((pkg) => {
            const selectedDays = selectedDurations[pkg.type] || pkg.durations[0].days;
            const currentDur = pkg.durations.find((d) => d.days === selectedDays) || pkg.durations[0];
            const perks = locale === "en" ? pkg.perksEn : pkg.perksHy;

            return (
              <div
                key={pkg.type}
                className="relative rounded-3xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-6 shadow-sm hover:shadow-xl hover:border-amber-500/40 transition-all flex flex-col justify-between space-y-6"
              >
                {pkg.badgeHy && (
                  <div className={`absolute top-4 right-4 px-3 py-1 rounded-full bg-gradient-to-r ${pkg.colorClass} text-white text-[10px] font-black tracking-wider shadow-md`}>
                    {locale === "hy" ? pkg.badgeHy : pkg.badgeEn}
                  </div>
                )}

                <div className="space-y-4">
                  <div className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${pkg.colorClass} text-white flex items-center justify-center shadow-lg`}>
                    {pkg.iconName === "utensils" && <Utensils className="w-6 h-6" />}
                    {pkg.iconName === "star" && <Star className="w-6 h-6" />}
                    {pkg.iconName === "map" && <MapPin className="w-6 h-6" />}
                    {pkg.iconName === "crown" && <Crown className="w-6 h-6" />}
                  </div>

                  <div>
                    <h3 className="text-lg font-extrabold pr-24">
                      {locale === "hy" ? pkg.titleHy : locale === "ru" ? pkg.titleRu : pkg.titleEn}
                    </h3>
                    <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1.5 leading-relaxed">
                      {locale === "hy" ? pkg.descHy : locale === "ru" ? pkg.descRu : pkg.descEn}
                    </p>
                  </div>

                  <ul className="space-y-2 pt-2">
                    {perks.map((perk, idx) => (
                      <li key={idx} className="flex items-start gap-2 text-xs font-medium">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                        <span>{perk}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-4 pt-4 border-t border-[hsl(var(--border))]/60">
                  {/* Duration Selector */}
                  <div className="flex items-center gap-2">
                    {pkg.durations.map((d) => {
                      const active = d.days === currentDur.days;
                      return (
                        <button
                          key={d.days}
                          type="button"
                          onClick={() =>
                            setSelectedDurations((prev) => ({ ...prev, [pkg.type]: d.days }))
                          }
                          className={`flex-1 py-2 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                            active
                              ? "border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                              : "border-[hsl(var(--border))] text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted))]/40"
                          }`}
                        >
                          <div>{d.days} {locale === "hy" ? "օր" : "days"}</div>
                          <div className="text-[11px] font-black mt-0.5">
                            {d.price.toLocaleString()} ֏
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => openCheckout(pkg)}
                    className={`w-full py-3 px-5 rounded-xl bg-gradient-to-r ${pkg.colorClass} text-white font-bold text-sm shadow-lg hover:opacity-95 active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer`}
                  >
                    <span>
                      {locale === "hy"
                        ? `Միացնել Գովազդը • ${currentDur.price.toLocaleString()} AMD`
                        : `Activate Promotion • ${currentDur.price.toLocaleString()} AMD`}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Checkout & Payment Modal */}
      {checkoutPkg && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm">
          <div className="bg-[hsl(var(--card))] border border-[hsl(var(--border))] rounded-3xl shadow-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto p-6 space-y-5 relative">
            <button
              type="button"
              onClick={() => setCheckoutPkg(null)}
              className="absolute top-4 right-4 p-2 rounded-full hover:bg-[hsl(var(--muted))] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            {paySuccess ? (
              <div className="py-10 text-center space-y-3">
                <div className="w-16 h-16 rounded-full bg-emerald-500/15 text-emerald-500 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-9 h-9" />
                </div>
                <h3 className="text-xl font-black">
                  {locale === "hy" ? "Գովազդը Հաջողությամբ Ակտիվացվեց:" : "Promotion Activated!"}
                </h3>
                <p className="text-xs text-[hsl(var(--muted-foreground))]">
                  {locale === "hy"
                    ? "Ձեր բիզնեսը և/կամ ուտեստը արդեն ցուցադրվում է կայքի գովազդային հատվածներում:"
                    : "Your promotion is now live across the platform."}
                </p>
              </div>
            ) : (
              <form onSubmit={handleActivateAd} className="space-y-4">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-amber-500">
                    {locale === "hy" ? "Գովազդի Վճարում և Միացում" : "Ad Checkout"}
                  </span>
                  <h3 className="text-lg font-extrabold mt-0.5">
                    {locale === "hy" ? checkoutPkg.titleHy : checkoutPkg.titleEn}
                  </h3>
                </div>

                {/* Dish/Set Picker for Menu Dish Ad or VIP */}
                {(checkoutPkg.type === "menu_dish_ad" || checkoutPkg.type === "vip_package") && (
                  <div className="p-4 rounded-2xl bg-[hsl(var(--muted))]/30 border border-[hsl(var(--border))] space-y-3">
                    <div>
                      <label className="block text-xs font-bold mb-1">
                        {locale === "hy" ? "Ընտրեք գովազդվող ուտեստը կամ սեթը" : "Select Dish or Set to Promote"}
                      </label>
                      {catalogOptions.length > 0 ? (
                        <select
                          value={selectedTargetItemKey}
                          onChange={(e) => setSelectedTargetItemKey(e.target.value)}
                          className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3 py-2 text-xs outline-none focus:border-emerald-500"
                        >
                          {catalogOptions.map((opt) => (
                            <option key={opt.key} value={opt.key}>
                              {opt.type === "set" ? "🍱 [Set] " : "🍽️ "}
                              {opt.name} — {Number(opt.price || 0).toLocaleString()} AMD
                            </option>
                          ))}
                        </select>
                      ) : (
                        <p className="text-xs text-amber-500">
                          {locale === "hy"
                            ? "Մենյուի բաժնում դեռ ուտեստ չկա (կգովազդվի ձեր ռեստորանը):"
                            : "No dishes added yet — your restaurant card will be spotlighted."}
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-bold mb-1">
                        {locale === "hy" ? "Գովազդային տեքստ / Հայտարարություն" : "Promotional Tagline"}
                      </label>
                      <input
                        type="text"
                        value={adTagline}
                        onChange={(e) => setAdTagline(e.target.value)}
                        placeholder={locale === "hy" ? "օր. Շեֆի հատուկ առաջարկ -20%" : "e.g. Chef's Special Offer"}
                        className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3 py-2 text-xs outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>
                )}

                {/* Order Summary Box */}
                {(() => {
                  const days = selectedDurations[checkoutPkg.type] || checkoutPkg.durations[0].days;
                  const durObj = checkoutPkg.durations.find((d) => d.days === days) || checkoutPkg.durations[0];
                  return (
                    <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-between text-xs font-bold">
                      <span>
                        {locale === "hy" ? `Տևողություն՝ ${durObj.days} օր` : `Duration: ${durObj.days} days`}
                      </span>
                      <span className="text-base text-emerald-600 dark:text-emerald-400">
                        {durObj.price.toLocaleString()} AMD
                      </span>
                    </div>
                  );
                })()}

                {/* Payment Card Fields */}
                <div className="space-y-3 pt-1">
                  <div>
                    <label className="block text-xs font-bold mb-1">
                      {locale === "hy" ? "Քարտի համարը" : "Card Number"}
                    </label>
                    <div className="relative">
                      <CreditCard className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[hsl(var(--muted-foreground))]" />
                      <input
                        required
                        type="text"
                        inputMode="numeric"
                        maxLength={19}
                        value={cardNumber}
                        onChange={(e) => {
                          const v = e.target.value.replace(/\D/g, "").slice(0, 16);
                          setCardNumber(v.match(/.{1,4}/g)?.join(" ") || "");
                        }}
                        placeholder="4000 1234 5678 9010"
                        className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] text-sm font-mono outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold mb-1">MM / YY</label>
                      <input
                        required
                        type="text"
                        maxLength={5}
                        value={expiry}
                        onChange={(e) => {
                          const v = e.target.value.replace(/\D/g, "").slice(0, 4);
                          setExpiry(v.length > 2 ? `${v.slice(0, 2)}/${v.slice(2)}` : v);
                        }}
                        placeholder="12/28"
                        className="w-full px-3 py-2.5 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] text-sm font-mono outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold mb-1">CVC</label>
                      <input
                        required
                        type="password"
                        maxLength={4}
                        value={cvc}
                        onChange={(e) => setCvc(e.target.value.replace(/\D/g, "").slice(0, 4))}
                        placeholder="123"
                        className="w-full px-3 py-2.5 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] text-sm font-mono outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold mb-1">
                      {locale === "hy" ? "Քարտապանի անունը" : "Cardholder Name"}
                    </label>
                    <input
                      required
                      type="text"
                      value={cardName}
                      onChange={(e) => setCardName(e.target.value)}
                      placeholder="ARMEN ARMENYAN"
                      className="w-full px-3 py-2.5 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] text-sm uppercase outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                {errorMsg && (
                  <p className="text-xs text-red-500 font-semibold">{errorMsg}</p>
                )}

                <button
                  type="submit"
                  disabled={paying}
                  className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-sm shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2 cursor-pointer"
                >
                  {paying ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Lock className="w-4 h-4" />
                  )}
                  <span>
                    {paying
                      ? locale === "hy"
                        ? "Մշակվում է..."
                        : "Processing..."
                      : locale === "hy"
                      ? "Վճարել և Ակտիվացնել"
                      : "Pay & Activate"}
                  </span>
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
