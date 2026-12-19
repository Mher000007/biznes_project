"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import axios from "axios";
import { QRCodeSVG } from "qrcode.react";
import {
  ArrowLeft,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Coins,
  Copy,
  CreditCard,
  Loader2,
  Lock,
  MapPin,
  Mic2,
  Minus,
  Music,
  Plus,
  RotateCcw,
  ShieldCheck,
  Star,
  Users,
  Utensils,
  Wand2,
  X,
  Briefcase,
  Cake,
} from "lucide-react";
import { getApiUrl } from "@/lib/utils";
import { useAuth } from "@/context/AuthContext";
import { useI18n } from "@/i18n";
import { useToast } from "@/context/ToastContext";
import { InternationalPhoneInput } from "@/components/ui/InternationalPhoneInput";
import { isValidInternationalPhone, parseInternationalPhone } from "@/lib/phone";
import { formatCoinsPercent, resolveMenuCoinsPercent } from "@/lib/menuLoyalty";
import {
  calculateSeatPackageQuote,
  ExtraMenuAddonInput,
  getDefaultFoodQuantities,
  getServiceKindLabel,
  normalizeSeatPackageOffer,
  OfferServiceKind,
} from "@/lib/seatPackages";

interface PackageBusinessInfo {
  _id: string;
  name: string;
  slug: string;
  logo?: string;
  images?: string[];
  shortDescription?: string;
  description?: string;
  city?: string;
  address?: string;
  locations?: Array<{ _id?: string; city?: string; address?: string; active?: boolean }>;
  rating?: number;
  reviewCount?: number;
  venueSubtype?: string;
  menuCoinsPercent?: number;
  phone?: string;
  menu?: any[];
  sets?: any[];
}

interface SeatPackageCustomizerProps {
  rawOffer: any;
  business: PackageBusinessInfo;
}

function getServiceIcon(kind: OfferServiceKind) {
  switch (kind) {
    case "photo_video":
      return Camera;
    case "music":
      return Music;
    case "host":
      return Mic2;
    case "cake":
      return Cake;
    case "decor":
      return Wand2;
    default:
      return Briefcase;
  }
}

export default function SeatPackageCustomizer({ rawOffer, business }: SeatPackageCustomizerProps) {
  const router = useRouter();
  const { currentUser } = useAuth();
  const { locale } = useI18n();
  const { showToast } = useToast();

  const offer = useMemo(() => normalizeSeatPackageOffer(rawOffer), [rawOffer]);
  const coinsPercent = useMemo(() => resolveMenuCoinsPercent(business), [business]);
  const isPerPerson = offer.pricingMode === "per_person";

  const [guests, setGuests] = useState<number>(() =>
    Math.max(offer.minGuests, Math.min(offer.maxGuests, offer.pax || offer.minGuests))
  );
  const [foodQuantities, setFoodQuantities] = useState<Record<string, number>>(() =>
    getDefaultFoodQuantities(offer)
  );
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [extraMenuQtyMap, setExtraMenuQtyMap] = useState<Record<string, number>>({});
  const [showRestaurantMenu, setShowRestaurantMenu] = useState(false);
  const [customNotes, setCustomNotes] = useState("");

  // Checkout Modal State
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [checkoutStep, setCheckoutStep] = useState<"details" | "payment" | "ticket">("details");
  const [bookingDate, setBookingDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [bookingTime, setBookingTime] = useState("18:00");
  const [bookingLocation, setBookingLocation] = useState("");
  const [customerName, setCustomerName] = useState(currentUser?.name || "");
  const [customerPhone, setCustomerPhone] = useState(currentUser?.phone || "");
  const [cardNumber, setCardNumber] = useState("");
  const [expiry, setExpiry] = useState("");
  const [cvc, setCvc] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [confirmedTicket, setConfirmedTicket] = useState<{
    verificationCode: string;
    date: string;
    timeSlot: string;
    depositAmount: number;
    totalPrice: number;
    earnedCoins?: number;
  } | null>(null);

  useEffect(() => {
    if (currentUser?.name && !customerName) setCustomerName(currentUser.name);
    if (currentUser?.phone && !customerPhone) setCustomerPhone(currentUser.phone);
  }, [currentUser?.name, currentUser?.phone, customerName, customerPhone]);

  // Restore saved package customization if user returned from /signin
  useEffect(() => {
    if (typeof window === "undefined") return;
    const key = `treeo_pending_package_${offer._id}`;
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return;
    try {
      const saved = JSON.parse(raw);
      if (typeof saved.guests === "number") setGuests(saved.guests);
      if (saved.foodQuantities && typeof saved.foodQuantities === "object") {
        setFoodQuantities(saved.foodQuantities);
      }
      if (Array.isArray(saved.selectedServiceIds)) {
        setSelectedServiceIds(saved.selectedServiceIds);
      }
      if (saved.extraMenuQtyMap && typeof saved.extraMenuQtyMap === "object") {
        setExtraMenuQtyMap(saved.extraMenuQtyMap);
      }
      if (typeof saved.customNotes === "string") setCustomNotes(saved.customNotes);
      if (currentUser) {
        window.sessionStorage.removeItem(key);
        setCheckoutStep("details");
        setIsCheckoutOpen(true);
      }
    } catch {
      window.sessionStorage.removeItem(key);
    }
  }, [offer._id, currentUser]);

  const restaurantCatalog = useMemo(() => {
    const dishes = (Array.isArray(business.menu) ? business.menu : []).map((d: any, idx: number) => ({
      id: String(d._id || `menu-dish-${idx}`),
      itemType: "dish" as const,
      name: String(d.name || "").trim(),
      price: Math.max(0, Number(d.specialPrice ?? d.price) || 0),
      weight: d.weight || "",
      category: d.category || "",
      image: d.image || "",
    }));
    const sets = (Array.isArray(business.sets) ? business.sets : []).map((s: any, idx: number) => ({
      id: String(s._id || `menu-set-${idx}`),
      itemType: "set" as const,
      name: String(s.name || "").trim(),
      price: Math.max(0, Number(s.specialPrice ?? s.price) || 0),
      weight: s.weight || "",
      category: s.pax ? `${s.pax} pax` : "Set",
      image: s.image || "",
    }));
    return [...dishes, ...sets].filter((item) => item.name);
  }, [business.menu, business.sets]);

  const extraMenuAddons: ExtraMenuAddonInput[] = useMemo(() => {
    return restaurantCatalog
      .filter((item) => (extraMenuQtyMap[item.id] || 0) > 0)
      .map((item) => ({
        id: item.id,
        name: item.name,
        price: item.price,
        quantity: extraMenuQtyMap[item.id] || 0,
        pricingMode: "per_event",
        weight: item.weight,
      }));
  }, [restaurantCatalog, extraMenuQtyMap]);

  const quote = useMemo(
    () =>
      calculateSeatPackageQuote({
        offer,
        guests,
        foodQuantities,
        selectedServiceIds,
        extraMenuAddons,
        coinsPercent,
      }),
    [offer, guests, foodQuantities, selectedServiceIds, extraMenuAddons, coinsPercent]
  );

  const guestQuickPresets = useMemo(() => {
    if (!isPerPerson) return [];
    const span = offer.maxGuests - offer.minGuests;
    const raw = [
      offer.minGuests,
      Math.round(offer.minGuests + span * 0.25),
      Math.round(offer.minGuests + span * 0.5),
      offer.maxGuests,
    ];
    return Array.from(new Set(raw)).sort((a, b) => a - b);
  }, [isPerPerson, offer.minGuests, offer.maxGuests]);

  const activeBranches = useMemo(
    () =>
      (Array.isArray(business.locations) ? business.locations : []).filter(
        (loc) => loc && loc.active !== false && (loc.address || loc.city)
      ),
    [business.locations]
  );

  const toggleService = (serviceId: string) => {
    setSelectedServiceIds((prev) =>
      prev.includes(serviceId) ? prev.filter((id) => id !== serviceId) : [...prev, serviceId]
    );
  };

  const updateFoodQty = (itemId: string, nextQty: number, minQty: number, maxQty: number) => {
    const clamped = Math.max(minQty, Math.min(maxQty, Math.round(nextQty)));
    setFoodQuantities((prev) => ({ ...prev, [itemId]: clamped }));
  };

  const resetFoodBaseline = () => {
    setFoodQuantities(getDefaultFoodQuantities(offer));
  };

  const handleOpenBooking = () => {
    if (!currentUser && typeof window !== "undefined") {
      window.sessionStorage.setItem(
        `treeo_pending_package_${offer._id}`,
        JSON.stringify({
          guests,
          foodQuantities,
          selectedServiceIds,
          extraMenuQtyMap,
          customNotes,
        })
      );
      router.push(`/signin?redirect=${encodeURIComponent(`/packages/${offer._id}`)}`);
      return;
    }
    setCheckoutStep("details");
    setConfirmedTicket(null);
    setIsCheckoutOpen(true);
  };

  const handleProceedToPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !isValidInternationalPhone(customerPhone)) {
      showToast({
        type: "error",
        message:
          locale === "hy"
            ? "Խնդրում ենք լրացնել ճիշտ անուն և հեռախոսահամար"
            : locale === "ru"
              ? "Укажите корректное имя и номер телефона"
              : "Please enter a valid name and phone number",
      });
      return;
    }
    setCheckoutStep("payment");
  };

  const handleConfirmPackageBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const fullCustomerPhone = parseInternationalPhone(customerPhone).e164 || "+37400000000";
      const customMenuItems: any[] = [
        {
          itemId: offer._id,
          name: `${offer.packageName} (${quote.guests} ${locale === "hy" ? "անձ" : "guests"})`,
          itemType: "package",
          quantity: 1,
          unitPrice: quote.foodAndSeatSubtotal,
          notes:
            quote.foodAdjustmentAmount !== 0
              ? `Food delta: ${quote.foodAdjustmentAmount > 0 ? "+" : ""}${quote.foodAdjustmentAmount} AMD`
              : undefined,
        },
        ...quote.selectedServices.map(({ service, totalCost }) => ({
          itemId: service.id,
          name: service.name,
          itemType: "service",
          quantity: service.pricingType === "per_person" ? quote.guests : 1,
          unitPrice: service.price,
          notes: `Service total: ${totalCost} AMD`,
        })),
        ...extraMenuAddons.map((addon) => ({
          itemId: addon.id,
          name: addon.name,
          itemType: "dish",
          quantity: addon.quantity,
          unitPrice: addon.price,
          weight: addon.weight,
        })),
      ];

      const modifiedFoodsNote = quote.foodLineDeltas
        .filter((d) => d.diff !== 0)
        .map((d) => `${d.item.name}: ${d.qty === 0 ? "հանված" : `×${d.qty}`}`)
        .join(", ");

      const combinedNotes = [
        `${locale === "hy" ? "Հյուրերի քանակ" : "Guests"}: ${quote.guests}`,
        modifiedFoodsNote ? `${locale === "hy" ? "Մենյուի փոփոխություն" : "Menu changes"}: ${modifiedFoodsNote}` : "",
        customNotes.trim() ? `${locale === "hy" ? "Նշումներ" : "Notes"}: ${customNotes.trim()}` : "",
        quote.serviceFeeAmount > 0 ? `5% Service Fee: ${quote.serviceFeeAmount} AMD` : "",
      ]
        .filter(Boolean)
        .join(" | ");

      const token = typeof window !== "undefined" ? window.localStorage.getItem("token") : null;
      const last4 = cardNumber.replace(/\D/g, "").slice(-4) || "0000";

      const payload = {
        businessId: business._id,
        eventPackageId: offer._id,
        guestCount: quote.guests,
        customerName: customerName.trim(),
        customerPhone: fullCustomerPhone,
        date: bookingDate,
        timeSlot: bookingTime,
        serviceName: `${offer.packageName} · ${quote.guests} ${locale === "hy" ? "անձ" : "guests"}`.slice(0, 180),
        totalPrice: quote.totalPrice,
        depositAmount: quote.depositAmount,
        paidAmount: quote.depositAmount,
        paymentStatus: quote.depositAmount > 0 ? "deposit_paid" : "unpaid",
        paymentCardLast4: last4,
        customMenuItems,
        customRequests: modifiedFoodsNote || customNotes.trim() || undefined,
        notes: combinedNotes || undefined,
        locationId: bookingLocation || undefined,
      };

      const res = await axios.post(`${getApiUrl()}/bookings`, payload, {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });

      const created = res.data?.data;
      const verificationCode =
        created?.verificationCode ||
        created?.qrToken ||
        `TR-${Math.random().toString(36).substring(2, 6).toUpperCase()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;

      if (typeof window !== "undefined") {
        try {
          const userBookings = JSON.parse(window.localStorage.getItem("treeo_user_bookings") || "[]");
          userBookings.unshift({
            id: created?._id || `pkg-booking-${Date.now()}`,
            businessId: business._id,
            businessName: business.name,
            businessSlug: business.slug,
            userKey: currentUser?.username || currentUser?.email || customerName,
            customerName: customerName.trim(),
            customerPhone: fullCustomerPhone,
            date: bookingDate,
            time: bookingTime,
            timeSlot: bookingTime,
            serviceName: payload.serviceName,
            totalPrice: quote.totalPrice,
            depositAmount: quote.depositAmount,
            status: "confirmed",
            verificationCode,
            qrToken: verificationCode,
            createdAt: new Date().toISOString(),
          });
          window.localStorage.setItem("treeo_user_bookings", JSON.stringify(userBookings));
        } catch {}
      }

      setConfirmedTicket({
        verificationCode,
        date: bookingDate,
        timeSlot: bookingTime,
        depositAmount: quote.depositAmount,
        totalPrice: quote.totalPrice,
        earnedCoins: created?.earnedCoins ?? quote.earnedCoins,
      });
      setCheckoutStep("ticket");
    } catch (err: any) {
      showToast({
        type: "error",
        message:
          err?.response?.data?.message ||
          (locale === "hy" ? "Չհաջողվեց գրանցել ամրագրումը" : "Failed to submit reservation"),
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyCode = (code: string) => {
    navigator.clipboard?.writeText(code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const coverHeroImage =
    offer.image ||
    (Array.isArray(business.images) && business.images[0]) ||
    business.logo ||
    "";

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-8">
      {/* Top Navigation & Restaurant Identity */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={`/menus/${business.slug}`}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] hover:bg-[hsl(var(--muted))]/50 text-xs sm:text-sm font-semibold text-[hsl(var(--foreground))] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>
            {locale === "hy"
              ? `${business.name} — բոլոր մենյուները`
              : locale === "ru"
                ? `${business.name} — меню и пакеты`
                : `${business.name} — Menus & Packages`}
          </span>
        </Link>

        <Link
          href={`/business/${business.slug}`}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] hover:border-emerald-500/40 text-xs font-semibold text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] transition-colors"
        >
          {business.logo && (
            <img
              src={business.logo}
              alt={business.name}
              className="w-5 h-5 rounded-full object-cover border border-[hsl(var(--border))]"
            />
          )}
          <span>{business.name}</span>
          {Number(business.rating) > 0 && (
            <span className="inline-flex items-center gap-0.5 text-amber-500 font-bold">
              <Star className="w-3 h-3 fill-amber-500" />
              {Number(business.rating).toFixed(1)}
            </span>
          )}
        </Link>
      </div>

      {/* Package Hero Overview Card */}
      <section className="rounded-3xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] overflow-hidden shadow-sm">
        <div className="grid grid-cols-1 lg:grid-cols-12">
          <div className="lg:col-span-5 relative min-h-[240px] sm:min-h-[300px] bg-[hsl(var(--muted))]">
            {coverHeroImage ? (
              <img
                src={coverHeroImage}
                alt={offer.packageName}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-[hsl(var(--muted-foreground))]">
                <Utensils className="w-12 h-12 opacity-40" />
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />
            <div className="absolute top-4 left-4 flex flex-wrap gap-2">
              <span className="px-3 py-1 rounded-full bg-black/70 text-white text-[11px] font-bold backdrop-blur-sm border border-white/15">
                {isPerPerson
                  ? locale === "hy"
                    ? "Աթոռավճարով միջոցառում"
                    : locale === "ru"
                      ? "Оплата за гостя (посадка)"
                      : "Per-Seat Event Package"
                  : locale === "hy"
                    ? "Միջոցառման փաթեթ"
                    : "Banquet Package"}
              </span>
              {offer.activePromo?.badgeLabel && (
                <span className="px-3 py-1 rounded-full bg-emerald-500 text-white text-[11px] font-bold shadow">
                  {offer.activePromo.badgeLabel}
                </span>
              )}
            </div>
            <div className="absolute bottom-4 left-4 right-4 text-white flex items-end justify-between gap-3">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-white/80 font-semibold">
                  {isPerPerson
                    ? locale === "hy"
                      ? "Մեկնարկային աթոռավճար"
                      : locale === "ru"
                        ? "Базовая ставка за гостя"
                        : "Base Seat Rate"
                    : locale === "hy"
                      ? "Փաթեթի արժեք"
                      : "Package Price"}
                </div>
                <div className="flex items-baseline gap-2.5 flex-wrap">
                  <span className="text-2xl sm:text-3xl font-black tabular-nums">
                    {(isPerPerson ? offer.pricePerPerson : offer.price).toLocaleString()} AMD
                  </span>
                  {isPerPerson && (
                    <span className="text-sm font-semibold text-white/85">
                      / {locale === "hy" ? "1 անձ" : locale === "ru" ? "гость" : "person"}
                    </span>
                  )}
                  {offer.originalSeatPrice && (
                    <span className="text-sm line-through text-white/65 tabular-nums">
                      {offer.originalSeatPrice.toLocaleString()} AMD
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-5">
            <div className="space-y-3">
              <div className="flex items-center gap-2.5 flex-wrap text-xs text-[hsl(var(--muted-foreground))]">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[hsl(var(--foreground))]">
                  <MapPin className="w-3.5 h-3.5 text-emerald-500" />
                  {offer.location || business.address || business.city}
                </span>
                <span>·</span>
                <span className="inline-flex items-center gap-1.5 font-semibold text-[hsl(var(--foreground))]">
                  <Users className="w-3.5 h-3.5 text-emerald-500" />
                  {isPerPerson
                    ? `${offer.minGuests}–${offer.maxGuests} ${locale === "hy" ? "անձ" : locale === "ru" ? "гостей" : "guests"}`
                    : `${offer.pax} ${locale === "hy" ? "անձ" : "guests"}`}
                </span>
              </div>

              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-[hsl(var(--foreground))] leading-tight">
                {offer.packageName}
              </h1>

              {offer.description ? (
                <p className="text-sm text-[hsl(var(--muted-foreground))] leading-relaxed">
                  {offer.description}
                </p>
              ) : (
                <p className="text-sm text-[hsl(var(--muted-foreground))] leading-relaxed">
                  {locale === "hy"
                    ? "Ուսումնասիրեք՝ ինչ ուտեստներ են ներառված աթոռավճարում, ավելացրեք կամ պակասեցրեք դիրքերը, ընտրեք լրացուցիչ ծառայություններ և տեսեք իրական գինը։"
                    : "Explore what is included in the seat rate, adjust food items, select event services, and calculate your live event total."}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-[hsl(var(--border))]">
              <span className="px-3 py-1.5 rounded-xl bg-[hsl(var(--muted))]/60 border border-[hsl(var(--border))] text-xs font-semibold text-[hsl(var(--foreground))]">
                {offer.foodItems.length} {locale === "hy" ? "կարգավորվող ուտեստ" : "food items"}
              </span>
              {offer.extraServices.length > 0 && (
                <span className="px-3 py-1.5 rounded-xl bg-[hsl(var(--muted))]/60 border border-[hsl(var(--border))] text-xs font-semibold text-[hsl(var(--foreground))]">
                  +{offer.extraServices.length} {locale === "hy" ? "հավելյալ ծառայություն" : "event services"}
                </span>
              )}
              {coinsPercent > 0 && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs font-bold text-amber-700 dark:text-amber-300">
                  <Coins className="w-3.5 h-3.5" />
                  {locale === "hy"
                    ? `${formatCoinsPercent(coinsPercent)} Treeo Coin կուտակում`
                    : `${formatCoinsPercent(coinsPercent)} Coins Cashback`}
                </span>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Main Interactive Calculator Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* Left: Guest Count + Adjustable Food + Event Services + Menu Add-ons */}
        <div className="lg:col-span-7 space-y-6">
          {/* 1. Guest Count */}
          <section className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[hsl(var(--foreground))] flex items-center gap-2">
                  <Users className="w-4 h-4 text-emerald-500" />
                  <span>{locale === "hy" ? "1. Հյուրերի քանակը" : locale === "ru" ? "1. Количество гостей" : "1. Guest Count"}</span>
                </h2>
                <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5">
                  {isPerPerson
                    ? locale === "hy"
                      ? `Ընտրեք հյուրերի քանակը (${offer.minGuests}–${offer.maxGuests} անձ)՝ ընդհանուր բյուջեն տեսնելու համար`
                      : `Adjust guests (${offer.minGuests}–${offer.maxGuests}) to compute exact pricing`
                    : locale === "hy"
                      ? `Փաթեթը նախատեսված է ${offer.pax} անձի համար`
                      : `Fixed capacity package for ${offer.pax} guests`}
                </p>
              </div>

              {isPerPerson && (
                <div className="inline-flex items-center gap-2 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] p-1">
                  <button
                    type="button"
                    onClick={() => setGuests((g) => Math.max(offer.minGuests, g - 5))}
                    className="w-8 h-8 rounded-lg hover:bg-[hsl(var(--muted))] flex items-center justify-center cursor-pointer"
                    aria-label="Decrease guests"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <input
                    type="number"
                    min={offer.minGuests}
                    max={offer.maxGuests}
                    value={guests}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (!Number.isFinite(val)) return;
                      setGuests(Math.max(offer.minGuests, Math.min(offer.maxGuests, Math.round(val))));
                    }}
                    className="w-16 text-center text-sm font-black tabular-nums bg-transparent outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setGuests((g) => Math.min(offer.maxGuests, g + 5))}
                    className="w-8 h-8 rounded-lg hover:bg-[hsl(var(--muted))] flex items-center justify-center cursor-pointer"
                    aria-label="Increase guests"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {isPerPerson && (
              <>
                <input
                  type="range"
                  min={offer.minGuests}
                  max={offer.maxGuests}
                  value={quote.guests}
                  onChange={(e) => setGuests(Number(e.target.value))}
                  className="w-full accent-emerald-500 cursor-pointer"
                />
                <div className="flex flex-wrap gap-2">
                  {guestQuickPresets.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setGuests(preset)}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer tabular-nums ${
                        quote.guests === preset
                          ? "bg-emerald-500 text-white border-emerald-500"
                          : "border-[hsl(var(--border))] bg-[hsl(var(--background))] text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
                      }`}
                    >
                      {preset} {locale === "hy" ? "անձ" : locale === "ru" ? "гостей" : "guests"}
                    </button>
                  ))}
                </div>
              </>
            )}
          </section>

          {/* 2. Food Composition (Add / Remove / Adjust) */}
          <section className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[hsl(var(--foreground))] flex items-center gap-2">
                  <Utensils className="w-4 h-4 text-emerald-500" />
                  <span>
                    {locale === "hy"
                      ? "2. Աթոռավճարի սնունդ և ուտեստներ"
                      : locale === "ru"
                        ? "2. Состав меню и блюда"
                        : "2. Food & Dishes Included"}
                  </span>
                </h2>
                <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5">
                  {locale === "hy"
                    ? "Կարող եք կարդալ ներառված կազմը, հանել անցանկալի դիրքերը կամ ավելացնել լրացուցիչ չափաբաժին՝ գնի ավտոմատ վերահաշվարկով։"
                    : "Inspect included food items, remove dishes you do not want, or add extra servings with automatic price recalculation."}
                </p>
              </div>
              {quote.foodAdjustmentAmount !== 0 && (
                <button
                  type="button"
                  onClick={resetFoodBaseline}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[hsl(var(--border))] text-xs font-semibold hover:bg-[hsl(var(--muted))] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{locale === "hy" ? "Վերականգնել կազմը" : "Reset Menu"}</span>
                </button>
              )}
            </div>

            {quote.foodLineDeltas.length > 0 ? (
              <div className="divide-y divide-[hsl(var(--border))]">
                {quote.foodLineDeltas.map(({ item, defaultQty, qty, diff, totalDelta }) => {
                  const minQty = item.includedByDefault && !item.removable ? 1 : 0;
                  const canAdjust = item.removable || item.maxQty > 1 || !item.includedByDefault;
                  const unitSign = item.priceUnit === "per_person" ? (locale === "hy" ? "/ անձ" : "/ seat") : (locale === "hy" ? "/ միջոցառում" : "/ event");

                  return (
                    <div key={item.id} className="py-3.5 first:pt-1 last:pb-1 flex items-center justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        {item.image ? (
                          <img
                            src={item.image}
                            alt={item.name}
                            className="w-11 h-11 rounded-xl object-cover border border-[hsl(var(--border))] shrink-0"
                          />
                        ) : (
                          <div className="w-11 h-11 rounded-xl bg-[hsl(var(--muted))]/50 border border-[hsl(var(--border))] flex items-center justify-center shrink-0">
                            <Utensils className="w-4 h-4 text-[hsl(var(--muted-foreground))]" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`text-sm font-semibold ${
                                qty === 0 ? "line-through text-[hsl(var(--muted-foreground))]" : "text-[hsl(var(--foreground))]"
                              }`}
                            >
                              {item.name}
                            </span>
                            {item.weight && (
                              <span className="text-[11px] px-2 py-0.5 rounded-md bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))] font-medium">
                                {item.weight}
                              </span>
                            )}
                            {item.includedByDefault ? (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                                {locale === "hy" ? "Ներառված է" : locale === "ru" ? "Включено" : "Included"}
                              </span>
                            ) : (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))] border border-[hsl(var(--border))]">
                                {locale === "hy" ? "Լրացուցիչ" : "Optional"}
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-[hsl(var(--muted-foreground))]">
                            {item.unitPriceDelta > 0 ? (
                              <span className="tabular-nums">
                                ±{item.unitPriceDelta.toLocaleString()} AMD {unitSign}
                              </span>
                            ) : (
                              <span>
                                {locale === "hy" ? "Ֆիքսված կազմում" : "Part of seat menu"}
                              </span>
                            )}
                            {diff !== 0 && totalDelta !== 0 && (
                              <span
                                className={`font-bold tabular-nums ${
                                  totalDelta < 0
                                    ? "text-emerald-600 dark:text-emerald-400"
                                    : "text-amber-600 dark:text-amber-400"
                                }`}
                              >
                                ({totalDelta > 0 ? "+" : ""}
                                {totalDelta.toLocaleString()} AMD)
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {canAdjust && (
                        <div className="inline-flex items-center gap-1 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] p-1 shrink-0">
                          <button
                            type="button"
                            disabled={qty <= minQty}
                            onClick={() => updateFoodQty(item.id, qty - 1, minQty, item.maxQty)}
                            className="w-7 h-7 rounded-lg flex items-center justify-center text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] hover:bg-[hsl(var(--muted))] disabled:opacity-30 cursor-pointer"
                            aria-label="Decrease dish quantity"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-7 text-center text-xs font-bold tabular-nums">
                            {qty === 0 ? "0" : qty === defaultQty ? "✓" : `×${qty}`}
                          </span>
                          <button
                            type="button"
                            disabled={qty >= item.maxQty}
                            onClick={() => updateFoodQty(item.id, qty + 1, minQty, item.maxQty)}
                            className="w-7 h-7 rounded-lg flex items-center justify-center text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] hover:bg-[hsl(var(--muted))] disabled:opacity-30 cursor-pointer"
                            aria-label="Increase dish quantity"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-[hsl(var(--muted-foreground))]">
                {locale === "hy" ? "Ուտեստների ցանկը դատարկ է" : "No food items specified."}
              </p>
            )}
          </section>

          {/* 3. Optional Extra Event Services (Photo, Decor, DJ, Host...) */}
          {offer.extraServices.length > 0 && (
            <section className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-5 sm:p-6 space-y-4">
              <div>
                <h2 className="text-base font-bold text-[hsl(var(--foreground))] flex items-center gap-2">
                  <Camera className="w-4 h-4 text-emerald-500" />
                  <span>
                    {locale === "hy"
                      ? "3. Լրացուցիչ ծառայություններ (Նկարահանում, Զարդարանք և այլն)"
                      : locale === "ru"
                        ? "3. Дополнительные услуги (Фото, декор, музыка...)"
                        : "3. Optional Event Services"}
                  </span>
                </h2>
                <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5">
                  {locale === "hy"
                    ? "Նշեք այն ծառայությունները, որոնք ցանկանում եք ներառել միջոցառման մեջ։"
                    : "Select any additional event services you would like included."}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {offer.extraServices.map((svc) => {
                  const active = selectedServiceIds.includes(svc.id);
                  const Icon = getServiceIcon(svc.kind);
                  const totalCost = Math.round(
                    svc.price * (svc.pricingType === "per_person" ? quote.guests : 1)
                  );
                  return (
                    <button
                      key={svc.id}
                      type="button"
                      onClick={() => toggleService(svc.id)}
                      className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex items-start justify-between gap-3 ${
                        active
                          ? "border-emerald-500 bg-emerald-500/8 shadow-sm"
                          : "border-[hsl(var(--border))] bg-[hsl(var(--background))] hover:border-emerald-500/40"
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                            active
                              ? "bg-emerald-500 text-white border-emerald-500"
                              : "bg-[hsl(var(--muted))]/60 text-[hsl(var(--muted-foreground))] border-[hsl(var(--border))]"
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-bold text-[hsl(var(--foreground))] leading-snug">
                            {svc.name}
                          </div>
                          <div className="text-[11px] text-[hsl(var(--muted-foreground))] mt-0.5">
                            {getServiceKindLabel(svc.kind, locale)} ·{" "}
                            <span className="font-semibold text-[hsl(var(--foreground))] tabular-nums">
                              +{svc.price.toLocaleString()} ֏
                              {svc.pricingType === "per_person"
                                ? locale === "hy"
                                  ? "/անձ"
                                  : "/seat"
                                : ""}
                            </span>
                          </div>
                          {svc.pricingType === "per_person" && (
                            <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold mt-0.5 tabular-nums">
                              {quote.guests} {locale === "hy" ? "անձի համար՝" : "guests:"} {totalCost.toLocaleString()} AMD
                            </div>
                          )}
                        </div>
                      </div>
                      <div
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 mt-0.5 ${
                          active
                            ? "bg-emerald-500 border-emerald-500 text-white"
                            : "border-[hsl(var(--border))]"
                        }`}
                      >
                        {active && <Check className="w-3.5 h-3.5" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* 4. Optional Add Extra Dishes/Sets from Restaurant Menu */}
          {restaurantCatalog.length > 0 && (
            <section className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-5 sm:p-6 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm sm:text-base font-bold text-[hsl(var(--foreground))]">
                    {locale === "hy"
                      ? "Ավելացնել ուտեստներ ռեստորանի մենյուից (ըստ ցանկության)"
                      : locale === "ru"
                        ? "Добавить блюда из меню ресторана"
                        : "Add Extra Dishes from Venue Menu"}
                  </h2>
                  <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5">
                    {locale === "hy"
                      ? "Ցանկության դեպքում ավելացրեք լրացուցիչ ուտեստներ կամ սեթեր սեղանի համար։"
                      : "Optionally append individual dishes or sets on top of your event package."}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowRestaurantMenu((v) => !v)}
                  className="px-3.5 py-2 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] hover:border-emerald-500/40 text-xs font-semibold cursor-pointer shrink-0"
                >
                  {showRestaurantMenu
                    ? locale === "hy" ? "Թաքցնել մենյուն" : "Hide Menu"
                    : locale === "hy" ? `Բացել մենյուն (${restaurantCatalog.length})` : `Browse Menu (${restaurantCatalog.length})`}
                </button>
              </div>

              {showRestaurantMenu && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 max-h-80 overflow-y-auto pr-1">
                  {restaurantCatalog.map((item) => {
                    const qty = extraMenuQtyMap[item.id] || 0;
                    return (
                      <div
                        key={item.id}
                        className="p-2.5 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] flex items-center justify-between gap-2.5"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {item.image ? (
                            <img src={item.image} alt={item.name} className="w-9 h-9 rounded-lg object-cover shrink-0" />
                          ) : (
                            <div className="w-9 h-9 rounded-lg bg-[hsl(var(--muted))]/60 flex items-center justify-center shrink-0">
                              <Utensils className="w-3.5 h-3.5 text-[hsl(var(--muted-foreground))]" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="text-xs font-semibold truncate">{item.name}</div>
                            <div className="text-[11px] text-[hsl(var(--muted-foreground))] tabular-nums">
                              {item.price.toLocaleString()} AMD
                            </div>
                          </div>
                        </div>

                        <div className="inline-flex items-center gap-1 rounded-lg border border-[hsl(var(--border))] p-0.5 shrink-0">
                          <button
                            type="button"
                            disabled={qty <= 0}
                            onClick={() =>
                              setExtraMenuQtyMap((prev) => ({
                                ...prev,
                                [item.id]: Math.max(0, (prev[item.id] || 0) - 1),
                              }))
                            }
                            className="w-6 h-6 flex items-center justify-center disabled:opacity-30 cursor-pointer"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="w-5 text-center text-xs font-bold tabular-nums">{qty}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setExtraMenuQtyMap((prev) => ({
                                ...prev,
                                [item.id]: (prev[item.id] || 0) + 1,
                              }))
                            }
                            className="w-6 h-6 flex items-center justify-center cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* Notes */}
          <section className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-5 sm:p-6 space-y-2">
            <label className="block text-sm font-bold text-[hsl(var(--foreground))]">
              {locale === "hy" ? "Լրացուցիչ ցանկություններ կամ նշումներ" : locale === "ru" ? "Пожелания к мероприятию" : "Special Notes / Wishes"}
            </label>
            <textarea
              rows={2}
              placeholder={
                locale === "hy"
                  ? "Օրինակ՝ սեղանների դասավորություն, ալերգիաներ, ժամի կամ ծրագրի առանձնահատկություններ..."
                  : "Table layout, dietary notes, timing wishes..."
              }
              value={customNotes}
              onChange={(e) => setCustomNotes(e.target.value)}
              className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500 resize-none"
            />
          </section>
        </div>

        {/* Right: Sticky Live Price Estimator & Reserve CTA */}
        <aside className="lg:col-span-5 lg:sticky lg:top-24">
          <div className="rounded-3xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-6 shadow-sm space-y-5">
            <div className="flex items-start justify-between gap-3 pb-4 border-b border-[hsl(var(--border))]">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-[hsl(var(--muted-foreground))] block">
                  {locale === "hy" ? "Հաշվարկված արժեք" : locale === "ru" ? "Предварительный расчёт" : "Live Cost Estimate"}
                </span>
                <h3 className="text-lg font-black text-[hsl(var(--foreground))] mt-0.5">
                  {quote.guests} {locale === "hy" ? "հյուրի համար" : locale === "ru" ? "гостей" : "guests"}
                </h3>
              </div>
              <div className="text-right">
                <span className="text-[11px] text-[hsl(var(--muted-foreground))] block">
                  {locale === "hy" ? "1 անձի միջին գին" : locale === "ru" ? "Итого за гостя" : "Effective / seat"}
                </span>
                <span className="text-xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {quote.effectivePerPerson.toLocaleString()} AMD
                </span>
              </div>
            </div>

            {/* Breakdown rows */}
            <div className="space-y-2.5 text-xs sm:text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[hsl(var(--muted-foreground))]">
                  {isPerPerson
                    ? `${locale === "hy" ? "Աթոռավճարի բազա" : "Base seat fee"} (${offer.pricePerPerson.toLocaleString()} × ${quote.guests})`
                    : locale === "hy" ? "Փաթեթի բազային գին" : "Package base price"}
                </span>
                <span className="font-semibold tabular-nums text-[hsl(var(--foreground))]">
                  {quote.baseEventAmount.toLocaleString()} AMD
                </span>
              </div>

              {quote.foodAdjustmentAmount !== 0 && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[hsl(var(--muted-foreground))]">
                    {locale === "hy" ? "Սննդի փոփոխություններ" : locale === "ru" ? "Изменение блюд" : "Menu customizations"}
                  </span>
                  <span
                    className={`font-bold tabular-nums ${
                      quote.foodAdjustmentAmount < 0
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-amber-600 dark:text-amber-400"
                    }`}
                  >
                    {quote.foodAdjustmentAmount > 0 ? "+" : ""}
                    {quote.foodAdjustmentAmount.toLocaleString()} AMD
                  </span>
                </div>
              )}

              {quote.extraMenuAmount > 0 && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[hsl(var(--muted-foreground))]">
                    {locale === "hy" ? "Հավելյալ ուտեստներ մենյուից" : "Extra venue dishes"}
                  </span>
                  <span className="font-semibold tabular-nums text-[hsl(var(--foreground))]">
                    +{quote.extraMenuAmount.toLocaleString()} AMD
                  </span>
                </div>
              )}

              {quote.servicesAmount > 0 && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[hsl(var(--muted-foreground))]">
                    {locale === "hy" ? `Միջոցառման ծառայություններ (${quote.selectedServices.length})` : `Event services (${quote.selectedServices.length})`}
                  </span>
                  <span className="font-semibold tabular-nums text-[hsl(var(--foreground))]">
                    +{quote.servicesAmount.toLocaleString()} AMD
                  </span>
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[hsl(var(--border))]/60">
                <span className="text-[hsl(var(--muted-foreground))]">
                  {locale === "hy" ? "Սպասարկման / ամրագրման վճար (5%)" : "Platform Service Fee (5%)"}
                </span>
                <span className="font-semibold tabular-nums text-[hsl(var(--foreground))]">
                  +{quote.serviceFeeAmount.toLocaleString()} AMD
                </span>
              </div>
            </div>

            {/* Grand Total & 50% Deposit Box */}
            <div className="p-4 rounded-2xl bg-[hsl(var(--muted))]/35 border border-[hsl(var(--border))] space-y-2.5">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm font-bold text-[hsl(var(--foreground))]">
                  {locale === "hy" ? "Ընդհանուր արժեք" : locale === "ru" ? "Общая стоимость" : "Total Event Cost"}
                </span>
                <span className="text-xl font-black text-[hsl(var(--foreground))] tabular-nums">
                  {quote.totalPrice.toLocaleString()} AMD
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <span className="text-[hsl(var(--muted-foreground))]">
                  {locale === "hy" ? "50% կանխավճար (հաստատման համար)" : "50% Deposit Required"}
                </span>
                <span className="font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {quote.depositAmount.toLocaleString()} AMD
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2 text-xs text-[hsl(var(--muted-foreground))]">
                <span>{locale === "hy" ? "Մնացորդը տեղում" : "Remaining at venue"}</span>
                <span className="tabular-nums">{quote.remainingAmount.toLocaleString()} AMD</span>
              </div>
            </div>

            {quote.earnedCoins > 0 && (
              <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-amber-700 dark:text-amber-300">
                  <Coins className="w-4 h-4" />
                  {locale === "hy" ? "Կուտակվելիք Treeo Coin" : "Treeo Coins Earned"}
                </span>
                <span className="font-black text-amber-700 dark:text-amber-300 tabular-nums">
                  +{quote.earnedCoins.toLocaleString()} ({formatCoinsPercent(coinsPercent)})
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={handleOpenBooking}
              className="w-full py-3.5 px-5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm shadow-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <Calendar className="w-4 h-4" />
              <span>
                {locale === "hy"
                  ? `Ամրագրել փաթեթը · ${quote.depositAmount.toLocaleString()} AMD (50%)`
                  : `Book Package · ${quote.depositAmount.toLocaleString()} AMD (50%)`}
              </span>
            </button>

            <p className="text-[11px] text-center text-[hsl(var(--muted-foreground))] flex items-center justify-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              <span>
                {locale === "hy"
                  ? "Միջոցառման կազմն ու նախնական գինը ֆիքսվում են ամրագրման թերթիկում"
                  : "Customized dishes & services are attached directly to your reservation"}
              </span>
            </p>
          </div>
        </aside>
      </div>

      {/* Checkout Modal */}
      {isCheckoutOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          onClick={() => !submitting && setIsCheckoutOpen(false)}
        >
          <div
            className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] shadow-2xl p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[hsl(var(--border))]">
              <h3 className="text-base font-bold">
                {checkoutStep === "ticket"
                  ? locale === "hy" ? "Ամրագրման տոմս" : "Reservation Ticket"
                  : locale === "hy" ? "Փաթեթի ամրագրում" : "Reserve Event Package"}
              </h3>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setIsCheckoutOpen(false)}
                className="p-1.5 rounded-lg hover:bg-[hsl(var(--muted))] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {checkoutStep === "details" && (
              <form onSubmit={handleProceedToPayment} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold mb-1">
                      {locale === "hy" ? "Ամսաթիվ *" : "Event Date *"}
                    </label>
                    <input
                      type="date"
                      required
                      min={new Date().toISOString().split("T")[0]}
                      value={bookingDate}
                      onChange={(e) => setBookingDate(e.target.value)}
                      className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1">
                      {locale === "hy" ? "Ժամ *" : "Start Time *"}
                    </label>
                    <input
                      type="time"
                      required
                      value={bookingTime}
                      onChange={(e) => setBookingTime(e.target.value)}
                      className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                {activeBranches.length > 0 && (
                  <div>
                    <label className="block text-xs font-bold mb-1">
                      {locale === "hy" ? "Մասնաճյուղ / Սրահ" : "Branch / Location"}
                    </label>
                    <select
                      value={bookingLocation}
                      onChange={(e) => setBookingLocation(e.target.value)}
                      className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
                    >
                      <option value="">{business.address || business.city || "Default Branch"}</option>
                      {activeBranches.map((loc, idx) => (
                        <option key={loc._id || idx} value={loc._id || ""}>
                          {[loc.city, loc.address].filter(Boolean).join(" — ")}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold mb-1">
                    {locale === "hy" ? "Ձեր անունը *" : "Your Name *"}
                  </label>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder={locale === "hy" ? "Անուն Ազգանուն" : "Full Name"}
                    className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">
                    {locale === "hy" ? "Հեռախոսահամար *" : "Phone Number *"}
                  </label>
                  <InternationalPhoneInput
                    value={customerPhone}
                    onChange={setCustomerPhone}
                  />
                </div>

                <button
                  type="submit"
                  className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm cursor-pointer"
                >
                  {locale === "hy"
                    ? `Շարունակել · 50% կանխավճար (${quote.depositAmount.toLocaleString()} AMD)`
                    : `Continue to 50% Deposit (${quote.depositAmount.toLocaleString()} AMD)`}
                </button>
              </form>
            )}

            {checkoutStep === "payment" && (
              <form onSubmit={handleConfirmPackageBooking} className="space-y-4">
                <div className="p-3.5 rounded-xl bg-[hsl(var(--muted))]/40 border border-[hsl(var(--border))] space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[hsl(var(--muted-foreground))]">{locale === "hy" ? "Ընդհանուր գին" : "Total"}</span>
                    <span className="font-bold tabular-nums">{quote.totalPrice.toLocaleString()} AMD</span>
                  </div>
                  <div className="flex justify-between text-emerald-600 dark:text-emerald-400 font-bold">
                    <span>{locale === "hy" ? "Այժմ վճարվող 50%" : "Paying 50% Deposit"}</span>
                    <span className="tabular-nums">{quote.depositAmount.toLocaleString()} AMD</span>
                  </div>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold mb-1">
                      <CreditCard className="w-3.5 h-3.5 inline mr-1" />
                      {locale === "hy" ? "Քարտի համար *" : "Card Number *"}
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={19}
                      placeholder="0000 0000 0000 0000"
                      value={cardNumber}
                      onChange={(e) => setCardNumber(e.target.value)}
                      className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="text"
                      required
                      maxLength={5}
                      placeholder="MM/YY"
                      value={expiry}
                      onChange={(e) => setExpiry(e.target.value)}
                      className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
                    />
                    <input
                      type="text"
                      required
                      maxLength={4}
                      placeholder="CVC"
                      value={cvc}
                      onChange={(e) => setCvc(e.target.value)}
                      className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                <div className="flex gap-2.5">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => setCheckoutStep("details")}
                    className="px-4 py-3 rounded-xl border border-[hsl(var(--border))] text-xs font-semibold cursor-pointer"
                  >
                    {locale === "hy" ? "Հետ" : "Back"}
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex-1 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
                    <span>
                      {submitting
                        ? locale === "hy" ? "Հաստատվում է..." : "Confirming..."
                        : locale === "hy"
                          ? `Վճարել ${quote.depositAmount.toLocaleString()} AMD և Ստանալ QR`
                          : `Pay ${quote.depositAmount.toLocaleString()} AMD`}
                    </span>
                  </button>
                </div>
              </form>
            )}

            {checkoutStep === "ticket" && confirmedTicket && (
              <div className="py-2 text-center space-y-4">
                <div className="w-12 h-12 rounded-full bg-emerald-500/15 text-emerald-500 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-7 h-7" />
                </div>
                <h4 className="text-lg font-black">
                  {locale === "hy" ? "Փաթեթի ամրագրումը հաստատվեց" : "Package Reservation Confirmed"}
                </h4>
                <div className="p-4 bg-[#fcfbf8] rounded-2xl border border-[hsl(var(--border))] inline-block mx-auto">
                  <QRCodeSVG value={confirmedTicket.verificationCode} size={160} />
                </div>
                <div className="p-3 rounded-xl bg-[hsl(var(--muted))]/40 border border-[hsl(var(--border))] flex items-center justify-between">
                  <span className="font-mono text-base font-black text-emerald-600 dark:text-emerald-400">
                    {confirmedTicket.verificationCode}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyCode(confirmedTicket.verificationCode)}
                    className="px-3 py-1.5 rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--card))] text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedCode ? (locale === "hy" ? "Պատճենվեց" : "Copied") : (locale === "hy" ? "Պատճենել" : "Copy")}</span>
                  </button>
                </div>
                <div className="text-xs text-[hsl(var(--muted-foreground))] flex items-center justify-center gap-3 flex-wrap">
                  <span><Calendar className="w-3.5 h-3.5 inline mr-1" />{confirmedTicket.date}</span>
                  <span><Clock className="w-3.5 h-3.5 inline mr-1" />{confirmedTicket.timeSlot}</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400">
                    {confirmedTicket.depositAmount.toLocaleString()} AMD {locale === "hy" ? "վճարված" : "paid"}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsCheckoutOpen(false)}
                  className="w-full py-2.5 rounded-xl bg-[hsl(var(--foreground))] text-[hsl(var(--background))] text-sm font-bold cursor-pointer"
                >
                  {locale === "hy" ? "Փակել" : "Close"}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
