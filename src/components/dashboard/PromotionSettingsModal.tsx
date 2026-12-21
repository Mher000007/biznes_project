"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  X,
  SlidersHorizontal,
  Eye,
  MousePointerClick,
  Clock,
  RotateCcw,
  Save,
  PauseCircle,
  Loader2,
  Utensils,
  Sparkles,
  Check,
  CalendarPlus,
} from "lucide-react";
import api from "@/lib/api";
import { useI18n } from "@/i18n";
import StatusRibbon, { FEATURED_STATUS_PRESETS } from "@/components/common/StatusRibbon";
import {
  calculateSinglePlacementPrice,
  formatRemainingDuration,
  isPromoActive,
  isPromoExpired,
  type PromoLang,
} from "@/lib/promotionUtils";

interface PromotionSettingsModalProps {
  open: boolean;
  business: any;
  promotion: any | null;
  startInReactivateMode?: boolean;
  onClose: () => void;
  onUpdated: (updatedBusiness: any) => void;
}

const DURATION_PRESETS = [7, 14, 30, 45];
const EXTEND_PRESETS = [0, 7, 14, 30];

export default function PromotionSettingsModal({
  open,
  business,
  promotion,
  startInReactivateMode = false,
  onClose,
  onUpdated,
}: PromotionSettingsModalProps) {
  const { locale } = useI18n();
  const lang: PromoLang = locale === "hy" || locale === "ru" ? locale : "en";

  const [title, setTitle] = useState("");
  const [tagline, setTagline] = useState("");
  const [badgeLabel, setBadgeLabel] = useState("");
  const [ribbonStatus, setRibbonStatus] = useState("recommended");
  const [badgeColor, setBadgeColor] = useState("#00c85373");
  const [foldColor, setFoldColor] = useState("#00963f66");
  const [targetItemId, setTargetItemId] = useState("");
  const [specialPrice, setSpecialPrice] = useState("");
  const [renewDays, setRenewDays] = useState<number>(14);
  const [extendDays, setExtendDays] = useState<number>(0);

  const [packagesList, setPackagesList] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !business?._id) return;
    let activeFetch = true;
    api
      .get(`/offers/business/${business._id}`)
      .then((res) => {
        if (activeFetch && Array.isArray(res.data?.data)) {
          setPackagesList(res.data.data);
        }
      })
      .catch(() => {});
    return () => {
      activeFetch = false;
    };
  }, [open, business?._id]);

  const nowTs = Date.now();
  const active = promotion ? isPromoActive(promotion, nowTs) : false;
  const expired = promotion ? isPromoExpired(promotion, nowTs) : false;
  const isDishPromo = promotion?.type === "menu_dish_ad";
  const supportsRibbon = Boolean(
    promotion &&
      [
        "recommended_restaurant",
        "menu_showcase_logo",
        "discover_badge_map",
        "vip_package",
        "hero_banner",
      ].includes(promotion.type)
  );

  // Catalog items (dishes + sets + seat packages) for menu_dish_ad
  const catalogItems = useMemo(() => {
    const dishes = Array.isArray(business?.menu) ? business.menu : [];
    const sets = Array.isArray(business?.sets) ? business.sets : [];
    return [
      ...dishes.map((d: any) => ({
        id: String(d._id || d.name),
        type: "dish" as const,
        name: d.name || "",
        price: Number(d.price) || 0,
        image: d.image || "",
        isPerPerson: false,
      })),
      ...sets.map((s: any) => ({
        id: String(s._id || s.name),
        type: "set" as const,
        name: s.name || "",
        price: Number(s.price) || 0,
        image: s.image || "",
        isPerPerson: false,
      })),
      ...packagesList.map((p: any) => {
        const isPerSeat =
          p.pricingMode === "per_person" ||
          (p.pricingMode !== "flat_package" && (Number(p.pricePerPerson) || 0) > 0);
        return {
          id: String(p._id),
          type: "package" as const,
          name: p.packageName || "",
          price: isPerSeat ? Number(p.pricePerPerson) || 0 : Number(p.price) || 0,
          image: p.image || "",
          isPerPerson: isPerSeat,
        };
      }),
    ];
  }, [business, packagesList]);

  const selectedCatalogItem = useMemo(
    () => catalogItems.find((item) => item.id === targetItemId) || null,
    [catalogItems, targetItemId]
  );

  useEffect(() => {
    if (!open || !promotion) return;

    const sectionFallback =
      promotion.type === "recommended_restaurant" ||
      promotion.type === "vip_package" ||
      promotion.type === "hero_banner"
        ? business?.featuredSlider
        : promotion.type === "menu_showcase_logo"
        ? business?.menuShowcase
        : promotion.type === "discover_badge_map"
        ? business?.discoverBoost
        : promotion.type === "nearby_map_slider"
        ? business?.nearbySliderBoost
        : null;

    const initialStatus =
      promotion.ribbonStatus ||
      (sectionFallback?.status && sectionFallback.status !== "none" ? sectionFallback.status : "recommended");
    const preset = FEATURED_STATUS_PRESETS.find((p) => p.key === initialStatus) || FEATURED_STATUS_PRESETS[1];

    setTitle(promotion.title || "");
    setTagline(promotion.tagline || "");
    setBadgeLabel(
      promotion.badgeLabel ??
        sectionFallback?.statusLabel ??
        sectionFallback?.badgeLabel ??
        (promotion.type === "menu_dish_ad"
          ? lang === "hy"
            ? "Հատուկ առաջարկ"
            : lang === "ru"
            ? "Спецпредложение"
            : "Special Offer"
          : "")
    );
    setRibbonStatus(initialStatus);
    setBadgeColor(promotion.badgeColor || sectionFallback?.badgeColor || preset.bgColor);
    setFoldColor(promotion.foldColor || sectionFallback?.foldColor || preset.foldColor);
    setTargetItemId(promotion.targetItemId ? String(promotion.targetItemId) : "");
    setSpecialPrice(
      promotion.specialPrice && Number(promotion.specialPrice) > 0 ? String(promotion.specialPrice) : ""
    );
    setRenewDays(
      Math.max(1, Math.min(365, Number(promotion.durationDays) || (startInReactivateMode ? 14 : 14)))
    );
    setExtendDays(0);
    setErrorMsg(null);
    setSuccessMsg(null);
  }, [open, promotion, business, lang, startInReactivateMode]);

  // Lock background page scroll cleanly while modal is open
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, saving, onClose]);

  if (!open || !promotion || !business?._id) return null;

  const imp = Number(promotion.impressions || 0);
  const clk = Number(promotion.clicks || 0);
  const rowCtr = imp > 0 ? ((clk / imp) * 100).toFixed(1) : "0.0";
  const remainingLabel = active ? formatRemainingDuration(promotion.expiresAt, lang, nowTs) : "";

  const activeRegularPrice =
    selectedCatalogItem?.price ??
    Number(promotion.originalPrice || promotion.targetItemPrice || 0);
  const parsedSpecialPrice = Number(specialPrice);
  const liveDiscountPct =
    activeRegularPrice > 0 && parsedSpecialPrice > 0 && parsedSpecialPrice < activeRegularPrice
      ? Math.round(((activeRegularPrice - parsedSpecialPrice) / activeRegularPrice) * 100)
      : 0;

  const renewalCost = calculateSinglePlacementPrice(
    promotion.type,
    renewDays,
    Boolean(isDishPromo && (targetItemId || promotion.targetItemId))
  );
  const extensionCost =
    extendDays > 0
      ? calculateSinglePlacementPrice(
          promotion.type,
          extendDays,
          Boolean(isDishPromo && (targetItemId || promotion.targetItemId))
        )
      : 0;

  const extendedExpiryPreview = (() => {
    if (!active || extendDays <= 0) return null;
    const baseMs =
      promotion.expiresAt && new Date(promotion.expiresAt).getTime() > nowTs
        ? new Date(promotion.expiresAt).getTime()
        : nowTs;
    const dt = new Date(baseMs);
    dt.setDate(dt.getDate() + extendDays);
    return dt.toLocaleDateString();
  })();

  const labels = {
    hy: {
      modalTitle: "Գովազդի անհատական կարգավորումներ",
      activeStatus: "Ակտիվ է",
      expiredStatus: "Ժամկետը սպառվել է · Անջատված է",
      pausedStatus: "Կանգնեցված է",
      impressions: "Ցուցադրում",
      clicks: "Սեղմում",
      ctr: "CTR",
      endedAt: "Ավարտվել է՝",
      until: "Մինչև՝",
      adTitle: "Գովազդի անվանում",
      dishLabel: "Գովազդվող ուտեստ / սեթ",
      noDishOnlyBadge: "Միայն բիզնեսի տարբերանշան (/menus ցանկում)",
      regularPrice: "Սովորական գին՝",
      specialPriceLabel: "Հատուկ առաջարկի գին (֏)",
      specialPriceHint: "Թողեք դատարկ՝ առանց հատուկ զեղչի",
      taglineLabel: "Կարճ գովազդային տեքստ (Tagline)",
      taglinePlaceholder: "օր. Միայն այս շաբաթ -20% կամ Շեֆի հատուկ առաջարկ",
      badgeTextLabel: "Պիտակի / տարբերանշանի տեքստ",
      badgeTextPlaceholder: "օր. Առաջարկվող, VIP, ԹՈՓ",
      ribbonStyleLabel: "Տարբերանշանի ոճ և գույն",
      previewLabel: "Առաջադիտում քարտի վրա՝",
      extendTitle: "Երկարացնել գործող ժամկետը (ոչ պարտադիր)",
      noExtend: "Չփոխել",
      daysUnit: "օր",
      newEndLabel: "Նոր ավարտ՝",
      reactivateTitle: "Նորից միացման տևողություն",
      saveOnly: "Պահպանել փոփոխությունները",
      saveAndExtend: (d: number, cost: number) => `Պահպանել և երկարացնել (+${d} օր · ${cost.toLocaleString()} ֏)`,
      saveAndReactivate: (d: number, cost: number) => `Պահպանել և միացնել (${d} օր · ${cost.toLocaleString()} ֏)`,
      stopAd: "Կանգնեցնել",
      cancel: "Փակել",
      savedToast: "Կարգավորումները պահպանվեցին",
    },
    ru: {
      modalTitle: "Индивидуальные настройки рекламы",
      activeStatus: "Активна",
      expiredStatus: "Срок истёк · Отключена",
      pausedStatus: "Остановлена",
      impressions: "Показы",
      clicks: "Клики",
      ctr: "CTR",
      endedAt: "Завершена:",
      until: "До:",
      adTitle: "Название кампании",
      dishLabel: "Рекламируемое блюдо / сет",
      noDishOnlyBadge: "Только бейдж заведения (в списке /menus)",
      regularPrice: "Обычная цена:",
      specialPriceLabel: "Специальная цена (֏)",
      specialPriceHint: "Оставьте пустым, чтобы показывать обычную цену",
      taglineLabel: "Короткий слоган (Tagline)",
      taglinePlaceholder: "напр. Только на этой неделе -20%",
      badgeTextLabel: "Текст бейджа / ленты",
      badgeTextPlaceholder: "напр. Рекомендуем, VIP, ТОП",
      ribbonStyleLabel: "Стиль и цвет бейджа",
      previewLabel: "Предпросмотр на карточке:",
      extendTitle: "Продлить текущий срок (необязательно)",
      noExtend: "Не менять",
      daysUnit: "дн.",
      newEndLabel: "Новая дата окончания:",
      reactivateTitle: "Срок повторного запуска",
      saveOnly: "Сохранить изменения",
      saveAndExtend: (d: number, cost: number) => `Сохранить и продлить (+${d} дн. · ${cost.toLocaleString()} ֏)`,
      saveAndReactivate: (d: number, cost: number) => `Сохранить и запустить (${d} дн. · ${cost.toLocaleString()} ֏)`,
      stopAd: "Остановить",
      cancel: "Закрыть",
      savedToast: "Настройки сохранены",
    },
    en: {
      modalTitle: "Individual Ad Settings",
      activeStatus: "Active",
      expiredStatus: "Expired · Turned off",
      pausedStatus: "Paused",
      impressions: "Impressions",
      clicks: "Clicks",
      ctr: "CTR",
      endedAt: "Ended:",
      until: "Until:",
      adTitle: "Campaign title",
      dishLabel: "Featured dish / set",
      noDishOnlyBadge: "Venue badge only (in /menus directory)",
      regularPrice: "Regular price:",
      specialPriceLabel: "Special offer price (AMD)",
      specialPriceHint: "Leave empty to remove discount override",
      taglineLabel: "Short offer tagline",
      taglinePlaceholder: "e.g. Limited time -20% or Chef's choice",
      badgeTextLabel: "Badge / ribbon label",
      badgeTextPlaceholder: "e.g. Featured, VIP, TOP",
      ribbonStyleLabel: "Ribbon preset & color",
      previewLabel: "Card ribbon preview:",
      extendTitle: "Extend active duration (optional)",
      noExtend: "Keep current",
      daysUnit: "days",
      newEndLabel: "New end date:",
      reactivateTitle: "Reactivation duration",
      saveOnly: "Save settings",
      saveAndExtend: (d: number, cost: number) => `Save & Extend (+${d}d · ${cost.toLocaleString()} ֏)`,
      saveAndReactivate: (d: number, cost: number) => `Save & Reactivate (${d}d · ${cost.toLocaleString()} ֏)`,
      stopAd: "Stop ad",
      cancel: "Close",
      savedToast: "Settings saved",
    },
  }[lang];

  const handleSubmit = async (action: "save" | "reactivate" | "extend" | "pause") => {
    setSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const payload: Record<string, any> = {
        action,
        title: title.trim() || promotion.title,
        tagline: tagline.trim(),
        badgeLabel: badgeLabel.trim(),
      };

      if (supportsRibbon) {
        payload.ribbonStatus = ribbonStatus;
        payload.badgeColor = badgeColor;
        payload.foldColor = foldColor;
      }

      if (isDishPromo) {
        payload.targetItemId = targetItemId;
        payload.specialPrice =
          specialPrice.trim() && Number(specialPrice) > 0 ? Number(specialPrice) : null;
      }

      if (action === "reactivate") {
        payload.durationDays = renewDays;
        payload.addedPricePaid = renewalCost;
      } else if (action === "extend") {
        payload.addDays = extendDays;
        payload.addedPricePaid = extensionCost;
      }

      const res = await api.patch(
        `/businesses/${business._id}/promotions/${promotion._id}`,
        payload
      );

      if (res.data?.success && res.data?.data) {
        onUpdated(res.data.data);
        setSuccessMsg(labels.savedToast);
        setTimeout(() => {
          onClose();
        }, 320);
      }
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || "Failed to update promotion settings");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      onClick={() => !saving && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-xl max-h-[92vh] rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[hsl(var(--border))] bg-[hsl(var(--muted))]/30 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <SlidersHorizontal className="w-4 h-4 text-emerald-500 shrink-0" />
              <h3 className="text-base font-bold text-[hsl(var(--foreground))] truncate">
                {labels.modalTitle}
              </h3>
            </div>
            <div className="flex items-center gap-2 flex-wrap mt-1.5">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                  active
                    ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                    : expired
                    ? "bg-red-500/12 text-red-600 dark:text-red-400 border border-red-500/20"
                    : "bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))]"
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    active ? "bg-emerald-500" : expired ? "bg-red-500" : "bg-slate-400"
                  }`}
                />
                {active ? labels.activeStatus : expired ? labels.expiredStatus : labels.pausedStatus}
              </span>
              {remainingLabel && (
                <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {remainingLabel}
                </span>
              )}
              {promotion.expiresAt && (
                <span className="inline-flex items-center gap-1 text-xs text-[hsl(var(--muted-foreground))] tabular-nums">
                  <Clock className="w-3 h-3" />
                  {active ? labels.until : labels.endedAt}{" "}
                  {new Date(promotion.expiresAt).toLocaleDateString()}
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="p-1.5 rounded-full text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] hover:bg-[hsl(var(--muted))] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto overscroll-contain space-y-5">
          {/* Performance Strip */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))]/60 px-3 py-2.5">
              <div className="flex items-center gap-1.5 text-[11px] text-[hsl(var(--muted-foreground))]">
                <Eye className="w-3.5 h-3.5 text-cyan-500" />
                <span>{labels.impressions}</span>
              </div>
              <div className="text-base font-bold tabular-nums mt-0.5">{imp.toLocaleString()}</div>
            </div>
            <div className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))]/60 px-3 py-2.5">
              <div className="flex items-center gap-1.5 text-[11px] text-[hsl(var(--muted-foreground))]">
                <MousePointerClick className="w-3.5 h-3.5 text-emerald-500" />
                <span>{labels.clicks}</span>
              </div>
              <div className="text-base font-bold tabular-nums mt-0.5">{clk.toLocaleString()}</div>
            </div>
            <div className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))]/60 px-3 py-2.5">
              <div className="flex items-center gap-1.5 text-[11px] text-[hsl(var(--muted-foreground))]">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                <span>{labels.ctr}</span>
              </div>
              <div className="text-base font-bold tabular-nums mt-0.5">{rowCtr}%</div>
            </div>
          </div>

          {/* Campaign Title */}
          <div>
            <label className="block text-xs font-bold text-[hsl(var(--foreground))] mb-1.5">
              {labels.adTitle}
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={120}
              className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
            />
          </div>

          {/* Dish / Set controls for menu_dish_ad */}
          {isDishPromo && (
            <div className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))]/50 p-4 space-y-4">
              <div>
                <label className="block text-xs font-bold text-[hsl(var(--foreground))] mb-2">
                  <span className="inline-flex items-center gap-1.5">
                    <Utensils className="w-3.5 h-3.5 text-emerald-500" />
                    {labels.dishLabel}
                  </span>
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-44 overflow-y-auto overscroll-contain pr-1">
                  <button
                    type="button"
                    onClick={() => {
                      setTargetItemId("");
                      setSpecialPrice("");
                    }}
                    className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-left text-xs transition-all cursor-pointer ${
                      !targetItemId
                        ? "border-emerald-500 bg-emerald-500/10 font-semibold text-emerald-700 dark:text-emerald-300"
                        : "border-[hsl(var(--border))] bg-[hsl(var(--card))] hover:border-emerald-500/40"
                    }`}
                  >
                    <span className="truncate">{labels.noDishOnlyBadge}</span>
                    {!targetItemId && <Check className="w-3.5 h-3.5 shrink-0 text-emerald-500" />}
                  </button>

                  {catalogItems.map((item) => {
                    const selected = targetItemId === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setTargetItemId(item.id)}
                        className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-left transition-all cursor-pointer ${
                          selected
                            ? "border-emerald-500 bg-emerald-500/10"
                            : "border-[hsl(var(--border))] bg-[hsl(var(--card))] hover:border-emerald-500/40"
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {item.image ? (
                            <img
                              src={item.image}
                              alt={item.name}
                              className="w-7 h-7 rounded-md object-cover shrink-0"
                            />
                          ) : (
                            <span className="w-7 h-7 rounded-md bg-[hsl(var(--muted))] flex items-center justify-center shrink-0">
                              <Utensils className="w-3.5 h-3.5 text-[hsl(var(--muted-foreground))]" />
                            </span>
                          )}
                          <div className="min-w-0">
                            <div className="text-xs font-semibold truncate">{item.name}</div>
                            {item.price > 0 && (
                              <div className="text-[10px] text-[hsl(var(--muted-foreground))] tabular-nums">
                                {item.type === "package" ? (lang === "hy" ? "Փաթեթ · " : "Pkg · ") : ""}
                                {item.price.toLocaleString()} ֏
                                {item.isPerPerson ? (lang === "hy" ? " / անձ" : "/seat") : ""}
                              </div>
                            )}
                          </div>
                        </div>
                        {selected && <Check className="w-3.5 h-3.5 shrink-0 text-emerald-500" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {(targetItemId || promotion.targetItemId) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[hsl(var(--border))]">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label className="text-xs font-bold text-[hsl(var(--foreground))]">
                        {labels.specialPriceLabel}
                      </label>
                      {liveDiscountPct > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold tabular-nums">
                          -{liveDiscountPct}%
                        </span>
                      )}
                    </div>
                    <input
                      type="number"
                      min={0}
                      step={50}
                      value={specialPrice}
                      onChange={(e) => setSpecialPrice(e.target.value)}
                      placeholder={activeRegularPrice > 0 ? String(activeRegularPrice) : "3500"}
                      className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] px-3 py-2 text-sm font-semibold tabular-nums outline-none focus:border-emerald-500"
                    />
                    <p className="text-[10px] text-[hsl(var(--muted-foreground))] mt-1">
                      {activeRegularPrice > 0
                        ? `${labels.regularPrice} ${activeRegularPrice.toLocaleString()} ֏`
                        : labels.specialPriceHint}
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[hsl(var(--foreground))] mb-1">
                      {labels.badgeTextLabel}
                    </label>
                    <input
                      type="text"
                      value={badgeLabel}
                      onChange={(e) => setBadgeLabel(e.target.value)}
                      maxLength={50}
                      placeholder={labels.badgeTextPlaceholder}
                      className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] px-3 py-2 text-sm outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Ribbon / Badge Appearance for card placements */}
          {supportsRibbon && (
            <div className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))]/50 p-4 space-y-3.5">
              <div className="flex items-center justify-between gap-3">
                <label className="text-xs font-bold text-[hsl(var(--foreground))]">
                  {labels.ribbonStyleLabel}
                </label>
                <div className="flex items-center gap-2 text-[11px] text-[hsl(var(--muted-foreground))]">
                  <span>{labels.previewLabel}</span>
                  <div className="relative h-8 w-28 ml-2 shrink-0">
                    <StatusRibbon
                      label={
                        badgeLabel.trim() ||
                        FEATURED_STATUS_PRESETS.find((p) => p.key === ribbonStatus)?.labels[lang] ||
                        "Առաջարկվող"
                      }
                      bgColor={badgeColor}
                      foldColor={foldColor}
                      topClassName="top-0.5"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {FEATURED_STATUS_PRESETS.map((preset) => {
                  const isSelected = ribbonStatus === preset.key;
                  return (
                    <button
                      key={preset.key}
                      type="button"
                      onClick={() => {
                        setRibbonStatus(preset.key);
                        setBadgeColor(preset.bgColor);
                        setFoldColor(preset.foldColor);
                        if (!badgeLabel.trim() || FEATURED_STATUS_PRESETS.some((p) => p.labels[lang] === badgeLabel.trim())) {
                          setBadgeLabel(preset.labels[lang]);
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-all cursor-pointer ${
                        isSelected
                          ? "border-emerald-500 bg-emerald-500/10 text-[hsl(var(--foreground))]"
                          : "border-[hsl(var(--border))] bg-[hsl(var(--card))] text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/40"
                        style={{ backgroundColor: preset.bgColor }}
                      />
                      <span>{preset.labels[lang]}</span>
                    </button>
                  );
                })}
              </div>

              <div>
                <label className="block text-xs font-bold text-[hsl(var(--foreground))] mb-1">
                  {labels.badgeTextLabel}
                </label>
                <input
                  type="text"
                  value={badgeLabel}
                  onChange={(e) => setBadgeLabel(e.target.value)}
                  maxLength={50}
                  placeholder={labels.badgeTextPlaceholder}
                  className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] px-3.5 py-2 text-sm outline-none focus:border-emerald-500"
                />
              </div>
            </div>
          )}

          {/* Pill label control for nearby map slider */}
          {promotion.type === "nearby_map_slider" && (
            <div>
              <label className="block text-xs font-bold text-[hsl(var(--foreground))] mb-1.5">
                {labels.badgeTextLabel}
              </label>
              <input
                type="text"
                value={badgeLabel}
                onChange={(e) => setBadgeLabel(e.target.value)}
                maxLength={50}
                placeholder={labels.badgeTextPlaceholder}
                className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
              />
            </div>
          )}

          {/* Tagline / Campaign Note */}
          <div>
            <label className="block text-xs font-bold text-[hsl(var(--foreground))] mb-1.5">
              {labels.taglineLabel}
            </label>
            <input
              type="text"
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              maxLength={160}
              placeholder={labels.taglinePlaceholder}
              className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
            />
          </div>

          {/* Duration Control: Extend if active, Reactivate duration if expired/paused */}
          {active ? (
            <div className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))]/50 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <label className="text-xs font-bold text-[hsl(var(--foreground))] inline-flex items-center gap-1.5">
                  <CalendarPlus className="w-3.5 h-3.5 text-emerald-500" />
                  {labels.extendTitle}
                </label>
                {extendedExpiryPreview && (
                  <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                    {labels.newEndLabel} {extendedExpiryPreview}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {EXTEND_PRESETS.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setExtendDays(d)}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-all cursor-pointer tabular-nums ${
                      extendDays === d
                        ? "border-emerald-500 bg-emerald-500 text-white"
                        : "border-[hsl(var(--border))] bg-[hsl(var(--card))] text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
                    }`}
                  >
                    {d === 0 ? labels.noExtend : `+${d} ${labels.daysUnit}`}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/[0.05] p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <label className="text-xs font-bold text-[hsl(var(--foreground))] inline-flex items-center gap-1.5">
                  <RotateCcw className="w-3.5 h-3.5 text-emerald-500" />
                  {labels.reactivateTitle}
                </label>
                <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {renewalCost.toLocaleString()} ֏
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {DURATION_PRESETS.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setRenewDays(d)}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-all cursor-pointer tabular-nums ${
                      renewDays === d
                        ? "border-emerald-500 bg-emerald-500 text-white"
                        : "border-[hsl(var(--border))] bg-[hsl(var(--card))] text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
                    }`}
                  >
                    {d} {labels.daysUnit}
                  </button>
                ))}
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={renewDays}
                  onChange={(e) =>
                    setRenewDays(Math.max(1, Math.min(365, Number(e.target.value) || 1)))
                  }
                  className="w-20 rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--card))] px-2.5 py-1.5 text-xs font-bold tabular-nums outline-none focus:border-emerald-500"
                />
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs font-medium text-red-600 dark:text-red-400">
              {errorMsg}
            </div>
          )}
          {successMsg && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
              {successMsg}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-[hsl(var(--border))] bg-[hsl(var(--muted))]/30 flex flex-wrap items-center justify-between gap-2.5">
          <div>
            {active && (
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSubmit("pause")}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-red-600 hover:bg-red-500/10 transition-colors cursor-pointer disabled:opacity-50"
              >
                <PauseCircle className="w-3.5 h-3.5" />
                <span>{labels.stopAd}</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 ml-auto">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] hover:bg-[hsl(var(--muted))] transition-colors cursor-pointer"
            >
              {labels.cancel}
            </button>

            {active ? (
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSubmit(extendDays > 0 ? "extend" : "save")}
                className="btn-primary px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>
                  {extendDays > 0
                    ? labels.saveAndExtend(extendDays, extensionCost)
                    : labels.saveOnly}
                </span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSubmit("save")}
                  className="px-3.5 py-2 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] hover:bg-[hsl(var(--muted))] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{labels.saveOnly}</span>
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSubmit("reactivate")}
                  className="btn-primary px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RotateCcw className="w-3.5 h-3.5" />
                  )}
                  <span>{labels.saveAndReactivate(renewDays, renewalCost)}</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
