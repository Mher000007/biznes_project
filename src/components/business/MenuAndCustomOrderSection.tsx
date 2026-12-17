"use client";
import React, { useState, useMemo, useRef, useEffect } from "react";
import Link from "next/link";
import axios from "axios";
import {
  saveCustomMenuDraft,
  loadCustomMenuDraft,
  clearCustomMenuDraft,
  savePendingMenuReturn,
  getPendingMenuReturnData,
  clearPendingMenuReturn,
} from "@/lib/pendingCustomMenu";
import { QRCodeSVG } from "qrcode.react";
import { getApiUrl } from "@/lib/utils";
import { useAuth } from "@/context/AuthContext";
import { useI18n } from "@/i18n";
import { useToast } from "@/context/ToastContext";
import { useAlert } from "@/context/AlertContext";
import { InternationalPhoneInput } from "@/components/ui/InternationalPhoneInput";
import { isValidInternationalPhone, parseInternationalPhone } from "@/lib/phone";
import StatusRibbon from "@/components/common/StatusRibbon";
import { DISH_CATEGORIES, getDishCategoryLabel } from "@/lib/dishCategories";
import {
  Utensils,
  Layers,
  Plus,
  Minus,
  Scale,
  Users,
  ShoppingBag,
  ArrowRight,
  CheckCircle2,
  CreditCard,
  Lock,
  Loader2,
  X,
  Copy,
  Check,
  Calendar,
  Clock,
  MapPin,
  FileEdit,
  Trash2,
  QrCode,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Coins,
  Search,
} from "lucide-react";
import {
  resolveMenuCoinsPercent,
  calculateMenuCoins,
  formatCoinsPercent,
} from "@/lib/menuLoyalty";

interface MenuAndCustomOrderProps {
  business: any;
  isBusinessUser: boolean;
  isClosed?: boolean;
}

interface CustomCartEntry {
  key: string;
  itemId: string;
  name: string;
  itemType: "dish" | "set";
  unitPrice: number;
  weight?: string;
  quantity: number;
  image?: string;
}

function AnimatedNumber({ value }: { value: number }) {
  const [displayValue, setDisplayValue] = useState(value);
  const currentRef = useRef(value);

  useEffect(() => {
    const from = currentRef.current;
    const to = value;
    if (from === to) return;

    const duration = 340;
    const start = performance.now();
    let rafId = 0;

    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = Math.round(from + (to - from) * eased);
      currentRef.current = next;
      setDisplayValue(next);
      if (progress < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        currentRef.current = to;
        setDisplayValue(to);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [value]);

  return <span className="tabular-nums">{displayValue.toLocaleString()}</span>;
}

export default function MenuAndCustomOrderSection({
  business,
  isBusinessUser,
}: MenuAndCustomOrderProps) {
  const { locale } = useI18n();
  const { currentUser } = useAuth();
  const { showToast } = useToast();
  const { showAlert } = useAlert();

  const dishes: any[] = useMemo(() => {
    const raw = Array.isArray(business?.menu) ? [...business.menu] : [];
    return raw.sort((a, b) => {
      if (Boolean(a.isSpecialOffer) !== Boolean(b.isSpecialOffer)) return a.isSpecialOffer ? -1 : 1;
      if (Boolean(a.isPromoted) !== Boolean(b.isPromoted)) return a.isPromoted ? -1 : 1;
      return 0;
    });
  }, [business]);
  const sets: any[] = useMemo(() => {
    const raw = Array.isArray(business?.sets) ? [...business.sets] : [];
    return raw.sort((a, b) => {
      if (Boolean(a.isSpecialOffer) !== Boolean(b.isSpecialOffer)) return a.isSpecialOffer ? -1 : 1;
      if (Boolean(a.isPromoted) !== Boolean(b.isPromoted)) return a.isPromoted ? -1 : 1;
      return 0;
    });
  }, [business]);

  const [activeTab, setActiveTab] = useState<"all" | "dishes" | "sets">("all");
  const [activeDishCategory, setActiveDishCategory] = useState<string>("all");
  const setsScrollRef = useRef<HTMLDivElement>(null);
  const dishesScrollRef = useRef<HTMLDivElement>(null);

  const dishCategoryOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const d of dishes) {
      const cat = typeof d.category === "string" ? d.category.trim() : "";
      if (cat) counts.set(cat, (counts.get(cat) || 0) + 1);
    }
    const ordered: Array<{ id: string; label: string; count: number }> = [];
    for (const c of DISH_CATEGORIES) {
      const count = counts.get(c.id) || 0;
      if (count > 0) {
        ordered.push({ id: c.id, label: getDishCategoryLabel(c.id, locale), count });
        counts.delete(c.id);
      }
    }
    for (const [extraId, count] of counts.entries()) {
      ordered.push({ id: extraId, label: extraId, count });
    }
    return ordered;
  }, [dishes, locale]);

  const visibleDishes = useMemo(() => {
    const indexed = dishes.map((item: any, idx: number) => ({ item, idx }));
    if (activeDishCategory === "all") return indexed;
    return indexed.filter(({ item }) => (item.category || "").trim() === activeDishCategory);
  }, [dishes, activeDishCategory]);

  const scrollCarousel = (ref: React.RefObject<HTMLDivElement | null>, dir: "prev" | "next") => {
    const el = ref.current;
    if (!el) return;
    el.scrollBy({ left: dir === "next" ? 330 : -330, behavior: "smooth" });
  };
  const [cart, setCart] = useState<Record<string, CustomCartEntry>>({});
  const [customWrittenNote, setCustomWrittenNote] = useState("");
  const [customWrittenItems, setCustomWrittenItems] = useState<string[]>([]);
  const [isMenuPickerOpen, setIsMenuPickerOpen] = useState(false);
  const [menuPickerQuery, setMenuPickerQuery] = useState("");
  const [authPromptMessage, setAuthPromptMessage] = useState(false);
  const [restoredDraftNotice, setRestoredDraftNotice] = useState(false);
  const pickerContainerRef = useRef<HTMLDivElement>(null);
  const customOrderSectionRef = useRef<HTMLElement>(null);
  const hasHydratedDraftRef = useRef(false);

  const businessKey = String(business?.id || business?._id || business?.slug || "");
  const [authReturnHref, setAuthReturnHref] = useState("/signin");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const returnPath = `${window.location.pathname}${window.location.search}#custom-order-section`;
    setAuthReturnHref(`/signin?redirect=${encodeURIComponent(returnPath)}`);
  }, [businessKey]);

  // Restore saved custom menu draft on mount and highlight section after auth return
  useEffect(() => {
    if (!businessKey || isBusinessUser) return;

    if (!hasHydratedDraftRef.current) {
      const savedDraft = loadCustomMenuDraft(businessKey);
      if (savedDraft) {
        if (savedDraft.cart && typeof savedDraft.cart === "object") {
          setCart(savedDraft.cart);
        }
        if (typeof savedDraft.customWrittenNote === "string") {
          setCustomWrittenNote(savedDraft.customWrittenNote);
        }
        if (Array.isArray(savedDraft.customWrittenItems)) {
          setCustomWrittenItems(savedDraft.customWrittenItems);
        }
      }
      hasHydratedDraftRef.current = true;
    }

    if (currentUser) {
      setAuthPromptMessage(false);
      const pendingData = getPendingMenuReturnData(false);
      const decodedPendingPath = pendingData?.returnPath
        ? (() => {
            try {
              return decodeURIComponent(pendingData.returnPath);
            } catch {
              return pendingData.returnPath;
            }
          })()
        : "";
      const matchesPending = Boolean(
        pendingData &&
          ((pendingData.businessKey && pendingData.businessKey === businessKey) ||
            (business?.slug && decodedPendingPath.includes(business.slug)) ||
            (businessKey && decodedPendingPath.includes(businessKey)))
      );
      const hasReturnedFromAuth = Boolean(
        matchesPending ||
          (typeof window !== "undefined" &&
            window.location.hash === "#custom-order-section" &&
            loadCustomMenuDraft(businessKey))
      );

      if (hasReturnedFromAuth) {
        clearPendingMenuReturn();
        setRestoredDraftNotice(true);
        setTimeout(() => {
          customOrderSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
        }, 250);
      }
    }
  }, [businessKey, business?.slug, isBusinessUser, currentUser]);

  // Continuously persist custom menu draft whenever edited
  useEffect(() => {
    if (!hasHydratedDraftRef.current || !businessKey || isBusinessUser) return;
    saveCustomMenuDraft(businessKey, {
      cart,
      customWrittenNote,
      customWrittenItems,
    });
  }, [cart, customWrittenNote, customWrittenItems, businessKey, isBusinessUser]);

  useEffect(() => {
    if (!isMenuPickerOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (pickerContainerRef.current && !pickerContainerRef.current.contains(e.target as Node)) {
        setIsMenuPickerOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsMenuPickerOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleEsc);
    };
  }, [isMenuPickerOpen]);

  const selectableCatalog = useMemo(() => {
    const mappedSets = sets.map((s: any, idx: number) => ({
      key: `set:${s._id || s.id || idx}`,
      itemId: String(s._id || s.id || idx),
      itemType: "set" as const,
      name: String(s.name || ""),
      price: Number(s.specialPrice && s.specialPrice > 0 ? s.specialPrice : s.price || 0),
      ingredients: String(s.ingredients || s.description || ""),
      weight: s.weight ? String(s.weight) : undefined,
      pax: s.pax,
      category: locale === "hy" ? "Սեթ" : locale === "ru" ? "Сет" : "Set",
      image: s.image ? String(s.image) : undefined,
    }));
    const mappedDishes = dishes.map((d: any, idx: number) => ({
      key: `dish:${d._id || d.id || idx}`,
      itemId: String(d._id || d.id || idx),
      itemType: "dish" as const,
      name: String(d.name || ""),
      price: Number(d.specialPrice && d.specialPrice > 0 ? d.specialPrice : d.price || 0),
      ingredients: String(d.ingredients || d.description || ""),
      weight: d.weight ? String(d.weight) : undefined,
      pax: undefined,
      category: d.category ? getDishCategoryLabel(String(d.category), locale) : "",
      rawCategory: d.category ? String(d.category) : "",
      image: d.image ? String(d.image) : undefined,
    }));
    return [...mappedSets, ...mappedDishes];
  }, [sets, dishes, locale]);

  const filteredCatalog = useMemo(() => {
    const q = menuPickerQuery.trim().toLowerCase();
    if (!q) return selectableCatalog;
    return selectableCatalog.filter(
      (item: any) =>
        item.name.toLowerCase().includes(q) ||
        item.ingredients.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        String(item.rawCategory || "").toLowerCase().includes(q)
    );
  }, [selectableCatalog, menuPickerQuery]);

  // Checkout Modal States: "summary" -> "payment" -> "ticket"
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [checkoutStep, setCheckoutStep] = useState<"summary" | "payment" | "ticket">("summary");

  // Booking Details
  const [customerName, setCustomerName] = useState(currentUser?.name || currentUser?.username || "");
  const [customerPhone, setCustomerPhone] = useState(
    currentUser?.phone ? parseInternationalPhone(currentUser.phone).e164 : ""
  );
  const [bookingDate, setBookingDate] = useState("");
  const [bookingTime, setBookingTime] = useState("");
  const [bookingLocation, setBookingLocation] = useState(
    business?.locations?.[0]?._id || business?.locations?.[0]?.id || ""
  );

  // Payment Card States
  const [cardNumber, setCardNumber] = useState("");
  const [expiry, setExpiry] = useState("");
  const [cvc, setCvc] = useState("");
  const [cardHolder, setCardHolder] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Generated Order Ticket
  const [confirmedTicket, setConfirmedTicket] = useState<{
    id: string;
    verificationCode: string;
    totalPrice: number;
    depositAmount: number;
    earnedCoins?: number;
    date: string;
    timeSlot: string;
  } | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const cartItems = useMemo(() => Object.values(cart).filter((c) => c.quantity > 0), [cart]);
  const itemsSubtotal = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
    [cartItems]
  );
  const serviceFeeAmount = useMemo(() => Math.round(itemsSubtotal * 0.05), [itemsSubtotal]);
  const totalPrice = itemsSubtotal + serviceFeeAmount;
  const depositAmount = Math.round(totalPrice / 2);
  const menuCoinsPercent = useMemo(
    () => resolveMenuCoinsPercent(business),
    [business?.venueSubtype, business?.menuCoinsPercent]
  );
  const earnedCoins = useMemo(
    () => calculateMenuCoins(itemsSubtotal, menuCoinsPercent),
    [itemsSubtotal, menuCoinsPercent]
  );

  const updateCartQty = (
    key: string,
    itemId: string,
    name: string,
    itemType: "dish" | "set",
    unitPrice: number,
    weight: string | undefined,
    image: string | undefined,
    delta: number
  ) => {
    if (isBusinessUser) return;
    setCart((prev) => {
      const current = prev[key];
      const nextQty = (current?.quantity || 0) + delta;
      if (nextQty <= 0) {
        const copy = { ...prev };
        delete copy[key];
        return copy;
      }
      return {
        ...prev,
        [key]: {
          key,
          itemId,
          name,
          itemType,
          unitPrice: Number(unitPrice) || 0,
          weight,
          image,
          quantity: nextQty,
        },
      };
    });
  };

  const openCheckoutFlow = () => {
    if (isBusinessUser) return;
    const hasDraftItems =
      cartItems.length > 0 || customWrittenItems.length > 0 || Boolean(customWrittenNote.trim());

    if (!currentUser) {
      const returnPath =
        typeof window !== "undefined"
          ? `${window.location.pathname}${window.location.search}#custom-order-section`
          : `/business/${business?.slug || ""}`;
      if (hasDraftItems) {
        saveCustomMenuDraft(businessKey, {
          cart,
          customWrittenNote,
          customWrittenItems,
        });
        setAuthPromptMessage(true);
      }
      savePendingMenuReturn(returnPath, businessKey);
      showToast({
        type: "auth",
        redirectTo: returnPath,
        ...(hasDraftItems
          ? {
              message:
                locale === "hy"
                  ? "Ձեր հավաքած անհատական մենյուն պահպանված է։ Մուտք գործեք կամ գրանցվեք՝ խմբագրելու և պատվերը հաստատելու համար:"
                  : locale === "ru"
                  ? "Ваше меню сохранено. Войдите или зарегистрируйтесь, чтобы продолжить редактирование и оформить заказ."
                  : "Your custom menu has been saved. Sign in or register to review, edit, and confirm your order.",
            }
          : {}),
      });
      return;
    }

    if (!hasDraftItems) {
      showAlert({
        message:
          locale === "hy"
            ? "Նախ ընտրեք ուտեստներ կամ գրեք ձեր անհատական մենյուն:"
            : "Please select dishes or write your custom menu first.",
        type: "error",
      });
      return;
    }
    if (currentUser?.name || currentUser?.username) {
      setCustomerName(currentUser.name || currentUser.username || "");
    }
    if (currentUser?.phone && !customerPhone) {
      setCustomerPhone(parseInternationalPhone(currentUser.phone).e164);
    }
    setCheckoutStep("summary");
    setIsCheckoutOpen(true);
  };

  const handleProceedToPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !isValidInternationalPhone(customerPhone) || !bookingDate || !bookingTime) {
      showAlert({
        message:
          locale === "hy"
            ? "Խնդրում ենք լրացնել ամսաթիվը, ժամը և կոնտակտային տվյալները:"
            : "Please fill in date, time, and contact info.",
        type: "error",
      });
      return;
    }
    setCheckoutStep("payment");
  };

  const handleConfirmAndPayDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const fullCustomerPhone = parseInternationalPhone(customerPhone).e164 || "+37400000000";
      const customLinesCombined = [
        ...customWrittenItems,
        ...(customWrittenNote.trim() ? [customWrittenNote.trim()] : []),
      ].join(" | ");

      const summaryTitle =
        cartItems.length > 0
          ? `${locale === "hy" ? "Անհատական Մենյու" : "Custom Menu"} (${cartItems.map((c) => `${c.name} ×${c.quantity}`).join(", ")})`
          : locale === "hy"
          ? "Անհատական Մենյու Պատվեր"
          : "Custom Menu Order";

      const token = typeof window !== "undefined" ? window.localStorage.getItem("token") : null;
      const last4 = cardNumber.replace(/\D/g, "").slice(-4) || "0000";

      const payload = {
        businessId: business.id || business._id,
        customerName: customerName.trim(),
        customerPhone: fullCustomerPhone,
        date: bookingDate,
        timeSlot: bookingTime,
        serviceName: summaryTitle.slice(0, 180),
        totalPrice,
        depositAmount,
        paidAmount: depositAmount,
        paymentStatus: depositAmount > 0 ? "deposit_paid" : "unpaid",
        paymentCardLast4: last4,
        customMenuItems: cartItems.map((c) => ({
          itemId: c.itemId,
          name: c.name,
          itemType: c.itemType,
          quantity: c.quantity,
          unitPrice: c.unitPrice,
          weight: c.weight,
        })),
        customRequests: customLinesCombined || undefined,
        notes: [
          customLinesCombined ? `${locale === "hy" ? "Անհատական մենյու" : "Custom Menu"}: ${customLinesCombined}` : "",
          serviceFeeAmount > 0 ? `${locale === "hy" ? "Միջնորդավճար 5%" : "Service fee 5%"}: ${serviceFeeAmount} AMD` : "",
        ]
          .filter(Boolean)
          .join(" | ") || undefined,
        locationId: bookingLocation || undefined,
      };

      const res = await axios.post(`${getApiUrl()}/bookings`, payload, {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });

      const created = res.data?.data;
      const generatedCode =
        created?.verificationCode ||
        created?.qrToken ||
        `TR-${Math.random().toString(36).substring(2, 6).toUpperCase()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;

      // Sync to localStorage bookings cache too
      if (typeof window !== "undefined") {
        try {
          const userBookings = JSON.parse(window.localStorage.getItem("armbiz_user_bookings") || "[]");
          const localBookings = JSON.parse(window.localStorage.getItem("armbiz-local-bookings") || "[]");
          const entry = {
            id: created?._id || `booking-${Date.now()}`,
            businessId: business.id || business._id,
            businessName: business.name,
            businessSlug: business.slug,
            userKey: currentUser?.username || currentUser?.email || currentUser?.name || customerName,
            userEmail: currentUser?.email || "",
            customerName: customerName.trim(),
            customerPhone: fullCustomerPhone,
            date: bookingDate,
            time: bookingTime,
            timeSlot: bookingTime,
            service: summaryTitle,
            serviceName: summaryTitle,
            totalPrice,
            depositAmount,
            paidAmount: depositAmount,
            paymentStatus: "deposit_paid",
            customMenuItems: payload.customMenuItems,
            customRequests: customLinesCombined,
            notes: payload.notes,
            status: "confirmed",
            qrToken: generatedCode,
            verificationCode: generatedCode,
            createdAt: new Date().toISOString(),
          };
          userBookings.unshift(entry);
          localBookings.unshift(entry);
          window.localStorage.setItem("armbiz_user_bookings", JSON.stringify(userBookings));
          window.localStorage.setItem("armbiz-local-bookings", JSON.stringify(localBookings));
          window.dispatchEvent(new Event("bookingsUpdated"));
        } catch { }
      }

      setConfirmedTicket({
        id: created?._id || String(Date.now()),
        verificationCode: generatedCode,
        totalPrice,
        depositAmount,
        earnedCoins: typeof created?.earnedCoins === "number" ? created.earnedCoins : earnedCoins,
        date: bookingDate,
        timeSlot: bookingTime,
      });
      setCheckoutStep("ticket");
      setCart({});
      setCustomWrittenItems([]);
      setCustomWrittenNote("");
      clearCustomMenuDraft(businessKey);
      clearPendingMenuReturn();
      setRestoredDraftNotice(false);
      setCardNumber("");
      setExpiry("");
      setCvc("");
      setCardHolder("");
    } catch (err: any) {
      showAlert({
        message: err?.response?.data?.message || "Failed to confirm order. Please try again.",
        type: "error",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const hasAnyMenuOrSets = dishes.length > 0 || sets.length > 0;
  const isHoreca =
    (business?.category?.slug || "").toLowerCase() === "horeca" ||
    (business?.category?.name || "").toLowerCase().includes("horeca") ||
    (business?.category?.name || "").toLowerCase().includes("restaurant") ||
    hasAnyMenuOrSets;

  if (!isHoreca && !hasAnyMenuOrSets) {
    return null;
  }

  const getMenuItemRibbonLabel = (item: any, isSet = false): string | null => {
    const hasDiscount = Boolean(
      item?.specialPrice &&
        Number(item.specialPrice) > 0 &&
        Number(item.price) > Number(item.specialPrice)
    );
    if (hasDiscount || item?.isSpecialOffer) {
      return locale === "hy" ? "Զեղչված" : locale === "ru" ? "Со скидкой" : "Discounted";
    }
    if (item?.isPromoted) {
      if (isSet) {
        return locale === "hy" ? "Առաջարկվող Սեթ" : locale === "ru" ? "Рекомендуемый сет" : "Featured Set";
      }
      return locale === "hy" ? "Առաջարկվող" : locale === "ru" ? "Рекомендуем" : "Featured";
    }
    return null;
  };

  return (
    <>
      {/* ── Section 1: Restaurant Menu Showcase (Sets & Dishes) ── */}
      {hasAnyMenuOrSets && (
        <section id="menu-section" className="my-10 space-y-8">
          {/* Section Header */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[hsl(var(--border))] pb-4">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-500 uppercase tracking-wider mb-1">
                <Utensils className="w-3.5 h-3.5" />
                <span>{locale === "hy" ? "Մենյու" : locale === "ru" ? "Меню" : "Menu"}</span>
              </div>
              <h2 className="text-2xl font-black tracking-tight">
                {locale === "hy" ? "Ուտեստներ և Սեթեր" : locale === "ru" ? "Блюда и Сеты" : "Dishes & Combo Sets"}
              </h2>
              <p className="text-xs sm:text-sm text-[hsl(var(--muted-foreground))] mt-1">
                {locale === "hy"
                  ? "Ծանոթացեք հաստատության ուտեստներին ու հատուկ սեթերին:"
                  : locale === "ru"
                  ? "Ознакомьтесь с блюдами и сетами заведения."
                  : "Browse the venue's signature dishes and combo sets."}
              </p>
            </div>

            {/* Category Filter Tabs */}
            <div className="flex items-center gap-1.5 p-1 rounded-xl bg-[hsl(var(--muted))]/40 border border-[hsl(var(--border))] self-start">
              {[
                { id: "all", label: locale === "hy" ? "Բոլորը" : locale === "ru" ? "Все" : "All" },
                { id: "dishes", label: locale === "hy" ? `Ուտեստներ (${dishes.length})` : `Dishes (${dishes.length})` },
                { id: "sets", label: locale === "hy" ? `Սեթեր (${sets.length})` : `Sets (${sets.length})` },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    activeTab === tab.id
                      ? "bg-emerald-500 text-white shadow-sm"
                      : "text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Sets Grid / Carousel (>3 items) */}
          {(activeTab === "all" || activeTab === "sets") && sets.length > 0 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-extrabold flex items-center gap-2">
                  <Layers className="w-4 h-4 text-amber-500" />
                  <span>{locale === "hy" ? "Հատուկ Սեթեր" : locale === "ru" ? "Сеты" : "Signature Sets"}</span>
                </h3>
                {sets.length > 3 && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => scrollCarousel(setsScrollRef, "prev")}
                      aria-label="Previous sets"
                      className="w-8 h-8 rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--card))] hover:bg-[hsl(var(--muted))] flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollCarousel(setsScrollRef, "next")}
                      aria-label="Next sets"
                      className="w-8 h-8 rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--card))] hover:bg-[hsl(var(--muted))] flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>

              <div
                ref={setsScrollRef}
                className={
                  sets.length > 3
                    ? "flex gap-5 overflow-x-auto snap-x snap-mandatory pt-1 pb-2 px-3 -mx-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                    : "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
                }
              >
                {sets.map((s: any, idx: number) => {
                  const key = `set:${s._id || s.id || idx}`;
                  const qty = cart[key]?.quantity || 0;
                  const setRibbonLabel = getMenuItemRibbonLabel(s, true);
                  return (
                    <div
                      key={key}
                      className={`relative rounded-2xl border bg-[hsl(var(--card))] transition-all flex flex-col justify-between ${
                        sets.length > 3 ? "shrink-0 w-[280px] sm:w-[310px] snap-start " : ""
                      }${
                        qty > 0
                          ? "border-amber-500 ring-1 ring-amber-500/30 shadow-lg"
                          : "border-[hsl(var(--border))] hover:border-amber-500/40 shadow-sm"
                      }`}
                    >
                      {setRibbonLabel && <StatusRibbon label={setRibbonLabel} />}
                      <div>
                        <div className="relative h-44 rounded-t-[15px] bg-[hsl(var(--muted))]/40 overflow-hidden">
                          {s.image ? (
                            <img src={s.image} alt={s.name} className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-amber-500/40">
                              <Layers className="w-10 h-10" />
                            </div>
                          )}
                        </div>

                        <div className="p-4 space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <h4 className="font-bold text-base">{s.name}</h4>
                            <div className="text-right shrink-0 tabular-nums">
                              {s.specialPrice && s.specialPrice > 0 && s.price > s.specialPrice ? (
                                <div className="flex items-baseline gap-1.5 justify-end">
                                  <span className="text-xs line-through text-[hsl(var(--muted-foreground))]">
                                    {Number(s.price).toLocaleString()}
                                  </span>
                                  <span className="font-black text-sm text-amber-600 dark:text-amber-400">
                                    {Number(s.specialPrice).toLocaleString()} ֏
                                  </span>
                                </div>
                              ) : (
                                <span className="font-black text-sm text-amber-600 dark:text-amber-400">
                                  {Number(s.price || 0).toLocaleString()} ֏
                                </span>
                              )}
                            </div>
                          </div>
                          {s.promoTagline && (s.isSpecialOffer || s.isPromoted) && (
                            <p className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                              {s.promoTagline}
                            </p>
                          )}
                          {(s.ingredients || s.description) && (
                            <p className="text-xs text-[hsl(var(--muted-foreground))] leading-relaxed">
                              <span className="font-semibold text-[hsl(var(--foreground))]/80">
                                {locale === "hy" ? "Բաղադրություն․ " : "Contents: "}
                              </span>
                              {s.ingredients || s.description}
                            </p>
                          )}
                          <div className="flex items-center gap-2 pt-1 text-[11px] font-semibold text-[hsl(var(--muted-foreground))]">
                            {s.weight && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[hsl(var(--muted))]/60">
                                <Scale className="w-3 h-3 text-amber-500" />
                                {s.weight}
                              </span>
                            )}
                            {s.pax && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[hsl(var(--muted))]/60">
                                <Users className="w-3 h-3 text-emerald-500" />
                                {s.pax} {locale === "hy" ? "անձ" : "pax"}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Dishes Grid / Carousel (>3 items) */}
          {(activeTab === "all" || activeTab === "dishes") && dishes.length > 0 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-extrabold flex items-center gap-2">
                  <Utensils className="w-4 h-4 text-emerald-500" />
                  <span>{locale === "hy" ? "Ուտեստներ" : locale === "ru" ? "Блюда" : "Menu Dishes"}</span>
                </h3>
                {visibleDishes.length > 3 && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => scrollCarousel(dishesScrollRef, "prev")}
                      aria-label="Previous dishes"
                      className="w-8 h-8 rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--card))] hover:bg-[hsl(var(--muted))] flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollCarousel(dishesScrollRef, "next")}
                      aria-label="Next dishes"
                      className="w-8 h-8 rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--card))] hover:bg-[hsl(var(--muted))] flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>

              {dishCategoryOptions.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveDishCategory("all")}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                      activeDishCategory === "all"
                        ? "bg-emerald-500 text-white border-emerald-500 shadow-sm"
                        : "bg-[hsl(var(--card))] text-[hsl(var(--muted-foreground))] border-[hsl(var(--border))] hover:text-[hsl(var(--foreground))]"
                    }`}
                  >
                    {locale === "hy" ? "Բոլորը" : locale === "ru" ? "Все" : "All"} ({dishes.length})
                  </button>
                  {dishCategoryOptions.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setActiveDishCategory(cat.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                        activeDishCategory === cat.id
                          ? "bg-emerald-500 text-white border-emerald-500 shadow-sm"
                          : "bg-[hsl(var(--card))] text-[hsl(var(--muted-foreground))] border-[hsl(var(--border))] hover:text-[hsl(var(--foreground))]"
                      }`}
                    >
                      {cat.label} ({cat.count})
                    </button>
                  ))}
                </div>
              )}

              <div
                ref={dishesScrollRef}
                className={
                  visibleDishes.length > 3
                    ? "flex gap-5 overflow-x-auto snap-x snap-mandatory pt-1 pb-2 px-3 -mx-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                    : "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
                }
              >
                {visibleDishes.map(({ item: d, idx }) => {
                  const key = `dish:${d._id || d.id || idx}`;
                  const qty = cart[key]?.quantity || 0;
                  const dishRibbonLabel = getMenuItemRibbonLabel(d, false);
                  return (
                    <div
                      key={key}
                      className={`relative rounded-2xl border bg-[hsl(var(--card))] transition-all flex flex-col justify-between ${
                        visibleDishes.length > 3 ? "shrink-0 w-[265px] sm:w-[300px] snap-start " : ""
                      }${
                        qty > 0
                          ? "border-emerald-500 ring-1 ring-emerald-500/30 shadow-lg"
                          : "border-[hsl(var(--border))] hover:border-emerald-500/40 shadow-sm"
                      }`}
                    >
                      {dishRibbonLabel && <StatusRibbon label={dishRibbonLabel} />}
                      <div>
                        <div className="relative h-40 rounded-t-[15px] bg-[hsl(var(--muted))]/40 overflow-hidden">
                          {d.image ? (
                            <img src={d.image} alt={d.name} className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-emerald-500/40">
                              <Utensils className="w-9 h-9" />
                            </div>
                          )}
                          {d.category && (
                            <span className="absolute bottom-2.5 left-2.5 px-2 py-0.5 rounded-lg bg-black/65 backdrop-blur-md text-white text-[10px] font-semibold">
                              {getDishCategoryLabel(d.category, locale)}
                            </span>
                          )}
                        </div>

                        <div className="p-4 space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <h4 className="font-bold text-sm sm:text-base">{d.name}</h4>
                            <div className="text-right shrink-0 tabular-nums">
                              {d.specialPrice && d.specialPrice > 0 && d.price > d.specialPrice ? (
                                <div className="flex items-baseline gap-1.5 justify-end">
                                  <span className="text-xs line-through text-[hsl(var(--muted-foreground))]">
                                    {Number(d.price).toLocaleString()}
                                  </span>
                                  <span className="font-black text-sm text-emerald-600 dark:text-emerald-400">
                                    {Number(d.specialPrice).toLocaleString()} ֏
                                  </span>
                                </div>
                              ) : (
                                <span className="font-black text-sm text-emerald-600 dark:text-emerald-400">
                                  {Number(d.price || 0).toLocaleString()} ֏
                                </span>
                              )}
                            </div>
                          </div>
                          {d.promoTagline && (d.isSpecialOffer || d.isPromoted) && (
                            <p className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                              {d.promoTagline}
                            </p>
                          )}
                          {(d.ingredients || d.description) && (
                            <p className="text-xs text-[hsl(var(--muted-foreground))] leading-relaxed line-clamp-2">
                              <span className="font-semibold text-[hsl(var(--foreground))]/80">
                                {locale === "hy" ? "Բաղադրություն․ " : "Ingredients: "}
                              </span>
                              {d.ingredients || d.description}
                            </p>
                          )}
                          {d.weight && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[hsl(var(--muted))]/60 text-[11px] font-semibold text-[hsl(var(--muted-foreground))]">
                              <Scale className="w-3 h-3 text-emerald-500" />
                              {d.weight}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {/* ── Section 2: Dedicated Custom Menu & 50% Deposit Pre-Order ── */}
      {!isBusinessUser && (
        <section ref={customOrderSectionRef} id="custom-order-section" className="my-12 pt-10 border-t border-[hsl(var(--border))] space-y-4">
          {restoredDraftNotice && currentUser && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-[13px] text-emerald-700 dark:text-emerald-300">
              <span className="font-medium">
                {locale === "hy"
                  ? "Ձեր պահպանած անհատական մենյուն վերականգնված է։ Կարող եք խմբագրել ուտեստներն ու շարունակել պատվերը։"
                  : locale === "ru"
                  ? "Ваше сохранённое индивидуальное меню восстановлено. Вы можете изменить блюда и подтвердить заказ."
                  : "Your saved custom menu has been restored. Feel free to edit items before confirming your order."}
              </span>
              <button
                type="button"
                onClick={() => setRestoredDraftNotice(false)}
                className="p-1 rounded-md hover:bg-emerald-500/15 shrink-0 cursor-pointer"
                aria-label="Dismiss"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {authPromptMessage && !currentUser && (
            <div className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--muted))]/40 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs sm:text-[13px]">
              <div className="flex items-center gap-2.5 text-[hsl(var(--foreground))]">
                <Lock className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span className="font-medium">
                  {locale === "hy"
                    ? "Ձեր հավաքած անհատական մենյուն պահպանված է։ Մուտք գործեք կամ գրանցվեք՝ պատվերը հաստատելու և խմբագրելու համար։"
                    : locale === "ru"
                    ? "Ваше меню сохранено. Войдите или зарегистрируйтесь, чтобы редактировать и оформить заказ."
                    : "Your custom menu is saved. Sign in or register to edit and complete your reservation."}
                </span>
              </div>
              <Link
                href={authReturnHref}
                onClick={() => {
                  const returnPath =
                    typeof window !== "undefined"
                      ? `${window.location.pathname}${window.location.search}#custom-order-section`
                      : `/business/${business?.slug || ""}`;
                  saveCustomMenuDraft(businessKey, {
                    cart,
                    customWrittenNote,
                    customWrittenItems,
                  });
                  savePendingMenuReturn(returnPath, businessKey);
                }}
                className="px-4 py-2 rounded-lg bg-[hsl(var(--foreground))] text-[hsl(var(--background))] hover:opacity-90 text-xs font-semibold shrink-0 text-center transition-opacity"
              >
                {locale === "hy" ? "Մուտք / Գրանցում" : locale === "ru" ? "Войти / Регистрация" : "Sign In / Register"}
              </Link>
            </div>
          )}

          <div className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))]">
          <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[hsl(var(--border))]">
            {/* Left: Custom Requests & Table Notes */}
            <div className="lg:col-span-7 p-5 sm:p-7 flex flex-col justify-between gap-6 rounded-t-2xl lg:rounded-t-none lg:rounded-l-2xl">
              <div className="space-y-5">
                <div className="space-y-1">
                  <h3 className="text-lg font-bold tracking-tight text-[hsl(var(--foreground))]">
                    {locale === "hy"
                      ? "Անհատական մենյու և նշումներ"
                      : locale === "ru"
                      ? "Индивидуальное меню и пожелания"
                      : "Custom Menu & Requests"}
                  </h3>
                  <p className="text-[13px] text-[hsl(var(--muted-foreground))] leading-relaxed">
                    {locale === "hy"
                      ? "Ընտրեք ուտեստներ ցանկից կամ ավելացրեք նշումներ՝ 50% կանխավճարով ամրագրելու համար:"
                      : locale === "ru"
                      ? "Выберите блюда из списка или добавьте пожелания для бронирования с предоплатой 50%."
                      : "Choose dishes from the selector or add notes to reserve with a 50% deposit."}
                  </p>
                </div>

                {/* Menu Dish / Set Interactive Floating Picker */}
                <div ref={pickerContainerRef} className="space-y-2.5 relative">
                  <label className="block text-xs font-semibold text-[hsl(var(--foreground))]">
                    {locale === "hy"
                      ? "Ընտրել ուտեստներ և սեթեր մենյուից"
                      : locale === "ru"
                      ? "Выбрать блюда и сеты из меню"
                      : "Select dishes & sets from menu"}
                  </label>

                  {!isMenuPickerOpen ? (
                    <button
                      type="button"
                      onClick={() => setIsMenuPickerOpen(true)}
                      className="w-full h-11 rounded-xl border px-3.5 bg-[hsl(var(--background))] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer border-[hsl(var(--border))] hover:border-[hsl(var(--foreground))]/50"
                    >
                      <span className="text-sm text-[hsl(var(--muted-foreground))] truncate">
                        {cartItems.length > 0
                          ? locale === "hy"
                            ? `Ընտրված է ${cartItems.reduce((acc, c) => acc + c.quantity, 0)} ուտեստ / սեթ • Սեղմեք ավելացնելու համար`
                            : locale === "ru"
                            ? `Выбрано: ${cartItems.reduce((acc, c) => acc + c.quantity, 0)} • Нажмите, чтобы изменить`
                            : `${cartItems.reduce((acc, c) => acc + c.quantity, 0)} selected • Click to add or edit`
                          : locale === "hy"
                          ? "Սեղմեք՝ ուտեստները նկարով և բաղադրությամբ տեսնելու համար"
                          : locale === "ru"
                          ? "Нажмите, чтобы выбрать блюда с фото и составом"
                          : "Click to browse dishes with photos & ingredients"}
                      </span>
                      <ChevronDown className="w-4 h-4 shrink-0 text-[hsl(var(--muted-foreground))]" />
                    </button>
                  ) : (
                    <div className="w-full h-11 rounded-xl border border-[hsl(var(--foreground))] px-3.5 bg-[hsl(var(--background))] flex items-center gap-2.5">
                      <Search className="w-4 h-4 text-[hsl(var(--muted-foreground))] shrink-0" />
                      <input
                        type="text"
                        autoFocus
                        value={menuPickerQuery}
                        onChange={(e) => setMenuPickerQuery(e.target.value)}
                        placeholder={
                          locale === "hy"
                            ? "Որոնել ուտեստի անունով կամ բաղադրությամբ..."
                            : locale === "ru"
                            ? "Поиск по названию или составу..."
                            : "Search by dish name or ingredients..."
                        }
                        className="flex-1 min-w-0 bg-transparent text-sm outline-none placeholder:text-[hsl(var(--muted-foreground))]/70"
                      />
                      {menuPickerQuery && (
                        <button
                          type="button"
                          onClick={() => setMenuPickerQuery("")}
                          className="p-1 text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] cursor-pointer shrink-0"
                          aria-label="Clear search"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setIsMenuPickerOpen(false)}
                        className="p-1 text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] cursor-pointer shrink-0"
                        aria-label="Close menu picker"
                      >
                        <ChevronDown className="w-4 h-4 rotate-180" />
                      </button>
                    </div>
                  )}

                  {isMenuPickerOpen && (
                    <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-40 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] shadow-xl overflow-hidden">

                      {filteredCatalog.length === 0 ? (
                        <div className="p-6 text-center text-xs text-[hsl(var(--muted-foreground))]">
                          {selectableCatalog.length === 0
                            ? locale === "hy"
                              ? "Այս հաստատությունը դեռ ուտեստներ չի ավելացրել մենյուում:"
                              : locale === "ru"
                              ? "Заведение ещё не добавило блюда в меню."
                              : "This venue has not added menu dishes yet."
                            : locale === "hy"
                            ? "Որոնմանը համապատասխան ուտեստ չի գտնվել:"
                            : locale === "ru"
                            ? "По запросу ничего не найдено."
                            : "No matching dishes found."}
                        </div>
                      ) : (
                        <div className="max-h-64 overflow-y-auto divide-y divide-[hsl(var(--border))]/60">
                          {filteredCatalog.map((item) => {
                            const qty = cart[item.key]?.quantity || 0;
                            return (
                              <div
                                key={item.key}
                                onClick={() => {
                                  if (qty === 0) {
                                    updateCartQty(
                                      item.key,
                                      item.itemId,
                                      item.name,
                                      item.itemType,
                                      item.price,
                                      item.weight,
                                      item.image,
                                      1
                                    );
                                  }
                                }}
                                className={`p-3 flex items-start gap-3 transition-colors ${
                                  qty === 0 ? "cursor-pointer hover:bg-[hsl(var(--muted))]/35" : "bg-[hsl(var(--muted))]/20"
                                }`}
                              >
                                <div className="w-14 h-14 rounded-lg bg-[hsl(var(--muted))]/50 overflow-hidden shrink-0 flex items-center justify-center">
                                  {item.image ? (
                                    <img src={item.image} alt={item.name} className="w-full h-full object-cover" />
                                  ) : item.itemType === "set" ? (
                                    <Layers className="w-5 h-5 text-[hsl(var(--muted-foreground))]/60" />
                                  ) : (
                                    <Utensils className="w-5 h-5 text-[hsl(var(--muted-foreground))]/60" />
                                  )}
                                </div>

                                <div className="min-w-0 flex-1 space-y-1">
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                      <span className="text-[13px] font-semibold text-[hsl(var(--foreground))] leading-snug block truncate">
                                        {item.name}
                                      </span>
                                      {item.category && (
                                        <span className="text-[10px] font-medium text-[hsl(var(--muted-foreground))]">
                                          {item.category}
                                          {item.weight ? ` · ${item.weight}` : ""}
                                          {item.pax ? ` · ${item.pax} ${locale === "hy" ? "անձ" : "pax"}` : ""}
                                        </span>
                                      )}
                                    </div>
                                    <span className="text-xs font-bold tabular-nums shrink-0 text-[hsl(var(--foreground))]">
                                      {item.price.toLocaleString()} ֏
                                    </span>
                                  </div>

                                  {item.ingredients && (
                                    <p className="text-[11px] text-[hsl(var(--muted-foreground))] leading-relaxed line-clamp-2">
                                      <span className="font-medium text-[hsl(var(--foreground))]/80">
                                        {locale === "hy" ? "Բաղադրություն․ " : locale === "ru" ? "Состав: " : "Ingredients: "}
                                      </span>
                                      {item.ingredients}
                                    </p>
                                  )}
                                </div>

                                <div className="shrink-0 self-center" onClick={(e) => e.stopPropagation()}>
                                  {qty === 0 ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateCartQty(
                                          item.key,
                                          item.itemId,
                                          item.name,
                                          item.itemType,
                                          item.price,
                                          item.weight,
                                          item.image,
                                          1
                                        )
                                      }
                                      className="w-8 h-8 rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--card))] hover:bg-[hsl(var(--foreground))] hover:text-[hsl(var(--background))] transition-colors cursor-pointer inline-flex items-center justify-center"
                                      aria-label={locale === "hy" ? "Ավելացնել" : locale === "ru" ? "Добавить" : "Add"}
                                    >
                                      <Plus className="w-3.5 h-3.5" />
                                    </button>
                                  ) : (
                                    <div className="inline-flex items-center rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--card))]">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          updateCartQty(
                                            item.key,
                                            item.itemId,
                                            item.name,
                                            item.itemType,
                                            item.price,
                                            item.weight,
                                            item.image,
                                            -1
                                          )
                                        }
                                        className="p-1.5 text-[hsl(var(--muted-foreground))] hover:text-red-500 cursor-pointer"
                                        aria-label="Decrease quantity"
                                      >
                                        <Minus className="w-3 h-3" />
                                      </button>
                                      <span className="px-1.5 text-xs font-bold tabular-nums">{qty}</span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          updateCartQty(
                                            item.key,
                                            item.itemId,
                                            item.name,
                                            item.itemType,
                                            item.price,
                                            item.weight,
                                            item.image,
                                            1
                                          )
                                        }
                                        className="p-1.5 text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] cursor-pointer"
                                        aria-label="Increase quantity"
                                      >
                                        <Plus className="w-3 h-3" />
                                      </button>
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Custom Added Lines List */}
                {customWrittenItems.length > 0 && (
                  <div className="border border-[hsl(var(--border))] rounded-xl bg-[hsl(var(--background))] divide-y divide-[hsl(var(--border))]/60">
                    {customWrittenItems.map((line, i) => (
                      <div
                        key={i}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-[13px]"
                      >
                        <span className="text-[hsl(var(--foreground))] truncate">{line}</span>
                        <button
                          type="button"
                          onClick={() => setCustomWrittenItems((prev) => prev.filter((_, idx) => idx !== i))}
                          className="text-[hsl(var(--muted-foreground))] hover:text-red-500 transition-colors cursor-pointer shrink-0 p-0.5"
                          aria-label="Remove item"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Additional Notes */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[hsl(var(--foreground))]">
                  {locale === "hy" ? "Լրացուցիչ նշումներ" : locale === "ru" ? "Комментарий к заказу" : "Additional notes"}
                </label>
                <textarea
                  rows={2}
                  value={customWrittenNote}
                  onChange={(e) => setCustomWrittenNote(e.target.value)}
                  placeholder={
                    locale === "hy"
                      ? "Նշումներ սեղանի ձևավորման, մատուցման ժամի կամ հատուկ պայմանների մասին..."
                      : locale === "ru"
                      ? "Пожелания по сервировке, времени подачи или рассадке..."
                      : "Notes about serving time, table setup, or dietary needs..."
                  }
                  className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3.5 py-2.5 text-sm outline-none focus:border-[hsl(var(--foreground))] transition-colors resize-none placeholder:text-[hsl(var(--muted-foreground))]/70"
                />
              </div>
            </div>

            {/* Right: Clean Invoice-Style Summary */}
            <div className="lg:col-span-5 bg-[hsl(var(--muted))]/20 p-5 sm:p-7 flex flex-col justify-between gap-5 rounded-b-2xl lg:rounded-b-none lg:rounded-r-2xl">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-[hsl(var(--border))]">
                  <h4 className="text-sm font-bold text-[hsl(var(--foreground))]">
                    {locale === "hy" ? "Պատվերի ամփոփում" : locale === "ru" ? "Сводка заказа" : "Order summary"}
                  </h4>
                  <span className="text-xs text-[hsl(var(--muted-foreground))] tabular-nums">
                    {cartItems.reduce((acc, c) => acc + c.quantity, 0) + customWrittenItems.length}{" "}
                    {locale === "hy" ? "դիրք" : locale === "ru" ? "поз." : "items"}
                  </span>
                </div>

                {(cartItems.length > 0 || customWrittenItems.length > 0 || Boolean(customWrittenNote.trim())) && (
                  <div className="divide-y divide-[hsl(var(--border))]/60 max-h-56 overflow-y-auto pr-1">
                    {cartItems.map((item) => (
                      <div key={item.key} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="text-[13px] font-medium text-[hsl(var(--foreground))] truncate">
                            {item.name}
                          </div>
                          <div className="text-[11px] text-[hsl(var(--muted-foreground))] tabular-nums">
                            {item.unitPrice.toLocaleString()} AMD
                          </div>
                        </div>
                        <div className="flex items-center gap-2.5 shrink-0">
                          <div className="inline-flex items-center rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--background))]">
                            <button
                              type="button"
                              onClick={() =>
                                updateCartQty(item.key, item.itemId, item.name, item.itemType, item.unitPrice, item.weight, item.image, -1)
                              }
                              className="p-1 text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] cursor-pointer"
                              aria-label="Decrease quantity"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="px-1.5 text-xs font-semibold tabular-nums">{item.quantity}</span>
                            <button
                              type="button"
                              onClick={() =>
                                updateCartQty(item.key, item.itemId, item.name, item.itemType, item.unitPrice, item.weight, item.image, 1)
                              }
                              className="p-1 text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] cursor-pointer"
                              aria-label="Increase quantity"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                          <span className="text-[13px] font-semibold tabular-nums min-w-[68px] text-right">
                            {(item.unitPrice * item.quantity).toLocaleString()} ֏
                          </span>
                        </div>
                      </div>
                    ))}

                    {customWrittenItems.map((line, idx) => (
                      <div key={`custom-${idx}`} className="py-2 flex items-center justify-between gap-2 text-xs">
                        <span className="truncate text-[hsl(var(--foreground))]">{line}</span>
                        <span className="text-[11px] text-[hsl(var(--muted-foreground))] shrink-0">
                          {locale === "hy" ? "Անհատական" : locale === "ru" ? "Пожелание" : "Custom"}
                        </span>
                      </div>
                    ))}

                    {customWrittenNote.trim() && (
                      <div className="py-2 text-xs text-[hsl(var(--muted-foreground))]">
                        {customWrittenNote.trim()}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Totals Breakdown + Primary Action */}
              <div className="space-y-3 pt-4 border-t border-[hsl(var(--border))]">
                <div className="space-y-1.5 text-[13px]">
                  <div className="flex items-center justify-between text-[hsl(var(--muted-foreground))]">
                    <span>{locale === "hy" ? "Ուտեստների արժեք" : locale === "ru" ? "Стоимость блюд" : "Subtotal"}</span>
                    <span className="font-medium text-[hsl(var(--foreground))] tabular-nums">
                      <AnimatedNumber value={itemsSubtotal} /> AMD
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[hsl(var(--muted-foreground))]">
                    <span>{locale === "hy" ? "Միջնորդավճար (5%)" : locale === "ru" ? "Сервисный сбор (5%)" : "Service fee (5%)"}</span>
                    <span className="font-medium text-[hsl(var(--foreground))] tabular-nums">
                      +<AnimatedNumber value={serviceFeeAmount} /> AMD
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-1.5 border-t border-[hsl(var(--border))]/60 text-[hsl(var(--foreground))] font-semibold">
                    <span>{locale === "hy" ? "Ընդհանուր արժեք" : locale === "ru" ? "Общая сумма" : "Total"}</span>
                    <span className="tabular-nums">
                      <AnimatedNumber value={totalPrice} /> AMD
                    </span>
                  </div>
                  <div className="flex items-center justify-between font-bold text-sm text-[hsl(var(--foreground))]">
                    <span>{locale === "hy" ? "Կանխավճար (50%)" : locale === "ru" ? "Предоплата (50%)" : "Deposit due now (50%)"}</span>
                    <span className="text-emerald-600 dark:text-emerald-400 tabular-nums">
                      <AnimatedNumber value={depositAmount} /> AMD
                    </span>
                  </div>
                  {totalPrice > 0 && (
                    <div className="flex items-center justify-between text-xs text-[hsl(var(--muted-foreground))]">
                      <span>{locale === "hy" ? "Վճարում տեղում (50%)" : locale === "ru" ? "Остаток на месте (50%)" : "Remaining at venue (50%)"}</span>
                      <span className="tabular-nums">
                        <AnimatedNumber value={totalPrice - depositAmount} /> AMD
                      </span>
                    </div>
                  )}
                  {menuCoinsPercent > 0 && (
                    <div className="flex items-center justify-between gap-2.5 px-3 py-2 mt-1.5 rounded-xl border border-amber-500/25 bg-amber-500/[0.06] dark:bg-amber-500/[0.09]">
                      <div className="flex items-center gap-2 min-w-0">
                        <Coins className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                        <div className="min-w-0">
                          <span className="text-xs font-semibold text-[hsl(var(--foreground))] block leading-tight">
                            {locale === "hy"
                              ? "Կուտակվող միավորներ"
                              : locale === "ru"
                              ? "Начисляемые баллы"
                              : "Earned Coins"}
                          </span>
                          <span className="text-[10px] text-[hsl(var(--muted-foreground))] block leading-tight">
                            {locale === "hy"
                              ? `Մենյուի արժեքից (${formatCoinsPercent(menuCoinsPercent)})`
                              : locale === "ru"
                              ? `От суммы меню (${formatCoinsPercent(menuCoinsPercent)})`
                              : `From menu value (${formatCoinsPercent(menuCoinsPercent)})`}
                          </span>
                        </div>
                      </div>
                      <span className="text-sm font-black text-amber-700 dark:text-amber-300 tabular-nums whitespace-nowrap shrink-0">
                        +<AnimatedNumber value={earnedCoins} />{" "}
                        {locale === "hy" ? "միավոր" : "Coin"}
                      </span>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={openCheckoutFlow}
                  className="btn-primary !text-white w-full h-11 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span className="!text-white">
                    {locale === "hy"
                      ? "Ամփոփել և անցնել առաջ"
                      : locale === "ru"
                      ? "Перейти к оформлению"
                      : "Review & continue"}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
          </div>
        </section>
      )}

      {/* Multi-Step Checkout Modal: Summary -> 50% Deposit Payment -> Generated QR & Text Code */}
      {isCheckoutOpen && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm">
          <div className="relative w-full max-w-lg max-h-[92vh] overflow-y-auto bg-[hsl(var(--card))] border border-[hsl(var(--border))] rounded-3xl shadow-2xl p-6 space-y-5">
            <button
              type="button"
              onClick={() => setIsCheckoutOpen(false)}
              className="absolute top-4 right-4 p-2 rounded-full hover:bg-[hsl(var(--muted))] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            {checkoutStep === "summary" && (
              <form onSubmit={handleProceedToPayment} className="space-y-4">
                <div>
                  <span className="text-[11px] font-bold uppercase text-emerald-500">
                    {locale === "hy" ? "Քայլ 1 / 2 • Ամփոփում և Ամրագրում" : "Step 1 / 2 • Summary & Reservation"}
                  </span>
                  <h3 className="text-xl font-black mt-0.5">
                    {locale === "hy" ? "Ստուգեք Ձեր Անհատական Մենյուն" : "Confirm Your Custom Menu"}
                  </h3>
                </div>

                <div className="p-4 rounded-2xl bg-[hsl(var(--muted))]/30 border border-[hsl(var(--border))] space-y-2 text-xs max-h-44 overflow-y-auto">
                  {cartItems.map((c) => (
                    <div key={c.key} className="flex justify-between font-medium">
                      <span>{c.name} × {c.quantity}</span>
                      <span className="font-bold">{(c.unitPrice * c.quantity).toLocaleString()} AMD</span>
                    </div>
                  ))}
                  {customWrittenItems.map((line, idx) => (
                    <div key={idx} className="text-[hsl(var(--muted-foreground))] italic">
                      + {line}
                    </div>
                  ))}
                  {customWrittenNote.trim() && (
                    <div className="text-[hsl(var(--muted-foreground))] italic">
                      {locale === "hy" ? "Նշում․ " : "Note: "}{customWrittenNote}
                    </div>
                  )}
                  <div className="pt-2 border-t border-[hsl(var(--border))] space-y-1">
                    <div className="flex justify-between text-xs text-[hsl(var(--muted-foreground))]">
                      <span>{locale === "hy" ? "Ուտեստների արժեք" : locale === "ru" ? "Стоимость блюд" : "Subtotal"}</span>
                      <span>{itemsSubtotal.toLocaleString()} AMD</span>
                    </div>
                    <div className="flex justify-between text-xs text-[hsl(var(--muted-foreground))]">
                      <span>{locale === "hy" ? "Միջնորդավճար (5%)" : locale === "ru" ? "Сервисный сбор (5%)" : "Service fee (5%)"}</span>
                      <span>+{serviceFeeAmount.toLocaleString()} AMD</span>
                    </div>
                    <div className="flex justify-between font-black text-sm pt-1">
                      <span>{locale === "hy" ? "Ընդհանուր արժեք" : "Total"}</span>
                      <span>{totalPrice.toLocaleString()} AMD</span>
                    </div>
                  </div>
                  <div className="flex justify-between font-black text-sm text-emerald-600 dark:text-emerald-400">
                    <span>{locale === "hy" ? "50% Կանխավճար (Հաստատման համար)" : "50% Prepayment"}</span>
                    <span>{depositAmount.toLocaleString()} AMD</span>
                  </div>
                  {menuCoinsPercent > 0 && earnedCoins > 0 && (
                    <div className="flex justify-between items-center text-xs pt-1 text-amber-700 dark:text-amber-300 font-semibold">
                      <span className="inline-flex items-center gap-1.5">
                        <Coins className="w-3.5 h-3.5" />
                        {locale === "hy"
                          ? `Կուտակվելիք միավորներ (${formatCoinsPercent(menuCoinsPercent)})`
                          : locale === "ru"
                          ? `Начислится (${formatCoinsPercent(menuCoinsPercent)})`
                          : `Coins to earn (${formatCoinsPercent(menuCoinsPercent)})`}
                      </span>
                      <span className="font-black tabular-nums">
                        +{earnedCoins.toLocaleString()} {locale === "hy" ? "միավոր" : "Coins"}
                      </span>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold mb-1">
                      {locale === "hy" ? "Անուն Ազգանուն *" : "Full Name *"}
                    </label>
                    <input
                      required
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3 py-2 text-sm outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1">
                      {locale === "hy" ? "Հեռախոսահամար *" : "Phone *"}
                    </label>
                    <InternationalPhoneInput
                      value={customerPhone}
                      onChange={(e164) => setCustomerPhone(e164)}
                      required
                      compact
                    />
                  </div>
                </div>

                {business?.locations?.length > 0 && (
                  <div>
                    <label className="block text-xs font-bold mb-1">
                      <MapPin className="w-3.5 h-3.5 inline mr-1 text-emerald-500" />
                      {locale === "hy" ? "Մասնաճյուղ" : "Branch"}
                    </label>
                    <select
                      value={bookingLocation}
                      onChange={(e) => setBookingLocation(e.target.value)}
                      className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3 py-2 text-sm outline-none focus:border-emerald-500"
                    >
                      {business.locations.map((loc: any) => (
                        <option key={loc._id || loc.id} value={loc._id || loc.id}>
                          {loc.address} {loc.city ? `(${loc.city})` : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold mb-1">
                      <Calendar className="w-3.5 h-3.5 inline mr-1 text-emerald-500" />
                      {locale === "hy" ? "Ամսաթիվ *" : "Date *"}
                    </label>
                    <input
                      required
                      type="date"
                      min={new Date().toISOString().split("T")[0]}
                      value={bookingDate}
                      onChange={(e) => setBookingDate(e.target.value)}
                      className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3 py-2 text-sm outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1">
                      <Clock className="w-3.5 h-3.5 inline mr-1 text-emerald-500" />
                      {locale === "hy" ? "Ժամ *" : "Time *"}
                    </label>
                    <input
                      required
                      type="time"
                      value={bookingTime}
                      onChange={(e) => setBookingTime(e.target.value)}
                      className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3 py-2 text-sm outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full py-3 rounded-xl btn-primary font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>
                    {locale === "hy"
                      ? `Անցնել Առաջ • Վճարել ${depositAmount.toLocaleString()} AMD (50%)`
                      : `Continue to 50% Deposit (${depositAmount.toLocaleString()} AMD)`}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            )}

            {checkoutStep === "payment" && (
              <form onSubmit={handleConfirmAndPayDeposit} className="space-y-4">
                <div>
                  <span className="text-[11px] font-bold uppercase text-amber-500">
                    {locale === "hy" ? "Քայլ 2 / 2 • 50% Կանխավճարի Կատարում" : "Step 2 / 2 • 50% Deposit Payment"}
                  </span>
                  <h3 className="text-xl font-black mt-0.5">
                    {locale === "hy" ? "Ամրագրման Հաստատում" : "Confirm Reservation"}
                  </h3>
                </div>

                <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 space-y-1 text-xs">
                  <div className="flex justify-between text-[hsl(var(--muted-foreground))]">
                    <span>{locale === "hy" ? "Պատվերի ընդհանուր արժեքը․" : "Order Total:"}</span>
                    <span className="font-bold">{totalPrice.toLocaleString()} AMD</span>
                  </div>
                  <div className="flex justify-between text-base font-black text-emerald-600 dark:text-emerald-400">
                    <span>{locale === "hy" ? "Վճարվում է հիմա (50%)․" : "Paying Now (50%):"}</span>
                    <span>{depositAmount.toLocaleString()} AMD</span>
                  </div>
                  <div className="flex justify-between text-[11px] text-[hsl(var(--muted-foreground))]">
                    <span>{locale === "hy" ? "Մնացորդը տեղում․" : "Remaining at venue:"}</span>
                    <span>{(totalPrice - depositAmount).toLocaleString()} AMD</span>
                  </div>
                </div>

                <div className="space-y-3">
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
                      <label className="block text-xs font-bold mb-1">MM/YY</label>
                      <input
                        required
                        type="text"
                        maxLength={5}
                        value={expiry}
                        onChange={(e) => {
                          const v = e.target.value.replace(/\D/g, "").slice(0, 4);
                          setExpiry(v.length > 2 ? `${v.slice(0, 2)}/${v.slice(2)}` : v);
                        }}
                        placeholder="08/28"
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
                      value={cardHolder}
                      onChange={(e) => setCardHolder(e.target.value)}
                      placeholder="ARMEN PETROSYAN"
                      className="w-full px-3 py-2.5 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] text-sm uppercase outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setCheckoutStep("summary")}
                    className="px-4 py-3 rounded-xl border border-[hsl(var(--border))] text-xs font-bold cursor-pointer"
                  >
                    {locale === "hy" ? "Հետ" : "Back"}
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex-1 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-sm shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
                    <span>
                      {submitting
                        ? locale === "hy"
                          ? "Հաստատվում է..."
                          : "Confirming..."
                        : locale === "hy"
                        ? `Վճարել ${depositAmount.toLocaleString()} AMD և Ստանալ QR Կոդ`
                        : `Pay ${depositAmount.toLocaleString()} AMD & Get QR`}
                    </span>
                  </button>
                </div>
              </form>
            )}

            {checkoutStep === "ticket" && confirmedTicket && (
              <div className="py-4 text-center space-y-5">
                <div className="w-14 h-14 rounded-full bg-emerald-500/15 text-emerald-500 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-8 h-8" />
                </div>

                <div>
                  <h3 className="text-xl font-black">
                    {locale === "hy" ? "Ամրագրումը Հաստատված է:" : "Reservation Confirmed!"}
                  </h3>
                  <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1 leading-relaxed">
                    {locale === "hy"
                      ? "50% կանխավճարը հաջողությամբ գրանցվել է: Ներկայացրեք QR կոդը կամ տեքստային կոդը ռեստորանում: Ստուգելուց հետո կոդը ավտոմատ կհեռացվի ձեր էջից:"
                      : "50% deposit recorded! Show this QR or text code at the restaurant. Once verified, the code is automatically removed from your page."}
                  </p>
                </div>

                <div className="p-4 bg-[#fcfbf8] rounded-2xl border border-[hsl(var(--border))] inline-block mx-auto">
                  <QRCodeSVG value={confirmedTicket.verificationCode} size={170} />
                </div>

                <div className="p-3.5 rounded-2xl bg-[hsl(var(--muted))]/40 border border-[hsl(var(--border))] flex items-center justify-between">
                  <div className="text-left">
                    <span className="text-[10px] font-bold uppercase text-[hsl(var(--muted-foreground))] block">
                      {locale === "hy" ? "Անհատական Ստուգման Կոդ" : "Individual Verification Code"}
                    </span>
                    <span className="font-mono text-base font-black tracking-widest text-emerald-600 dark:text-emerald-400">
                      {confirmedTicket.verificationCode}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyCode(confirmedTicket.verificationCode)}
                    className="px-3 py-2 rounded-xl bg-[hsl(var(--card))] border border-[hsl(var(--border))] hover:border-emerald-500 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedCode ? (locale === "hy" ? "Պատճենվեց" : "Copied") : (locale === "hy" ? "Պատճենել" : "Copy")}</span>
                  </button>
                </div>

                <div className="text-xs text-[hsl(var(--muted-foreground))] flex items-center justify-center gap-4 flex-wrap">
                  <span><Calendar className="w-3.5 h-3.5 inline mr-1" />{confirmedTicket.date}</span>
                  <span><Clock className="w-3.5 h-3.5 inline mr-1" />{confirmedTicket.timeSlot}</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400">
                    {confirmedTicket.depositAmount.toLocaleString()} AMD {locale === "hy" ? "վճարված" : "paid"}
                  </span>
                </div>
                {typeof confirmedTicket.earnedCoins === "number" && confirmedTicket.earnedCoins > 0 && (
                  <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs font-bold text-amber-700 dark:text-amber-300 tabular-nums">
                    <span>
                      {locale === "hy"
                        ? `+${confirmedTicket.earnedCoins.toLocaleString()} միավոր (այցելությունը հաստատվելուց հետո)`
                        : locale === "ru"
                        ? `+${confirmedTicket.earnedCoins.toLocaleString()} Coin (после подтверждения визита)`
                        : `+${confirmedTicket.earnedCoins.toLocaleString()} Coins (credited upon check-in)`}
                    </span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setIsCheckoutOpen(false)}
                  className="w-full py-3 rounded-xl btn-primary text-sm font-bold cursor-pointer"
                >
                  {locale === "hy" ? "Պատրաստ է" : "Done"}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
