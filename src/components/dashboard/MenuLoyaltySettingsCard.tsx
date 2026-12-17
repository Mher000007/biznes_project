"use client";

import React, { useEffect, useState } from "react";
import axios from "axios";
import { Coins, ChevronDown, CheckCircle2, Info, Calculator, Loader2 } from "lucide-react";
import { getApiUrl } from "@/lib/utils";
import { useI18n } from "@/i18n";
import {
  VENUE_SUBTYPE_ORDER,
  VENUE_LOYALTY_CONFIGS,
  normalizeVenueSubtype,
  getVenueLoyaltyConfig,
  clampMenuCoinsPercent,
  resolveMenuCoinsPercent,
  calculateMenuCoins,
  formatCoinsPercent,
  getLocalizedText,
  type VenueSubtype,
} from "@/lib/menuLoyalty";

interface MenuLoyaltySettingsCardProps {
  businessId?: string | null;
  initialVenueSubtype?: unknown;
  initialMenuCoinsPercent?: unknown;
  defaultExpanded?: boolean;
  onSaved?: (updated: { venueSubtype: VenueSubtype; menuCoinsPercent: number }) => void;
}

export default function MenuLoyaltySettingsCard({
  businessId: propBusinessId,
  initialVenueSubtype,
  initialMenuCoinsPercent,
  defaultExpanded = false,
  onSaved,
}: MenuLoyaltySettingsCardProps) {
  const { locale } = useI18n();
  const lang = locale === "hy" ? "hy" : locale === "ru" ? "ru" : "en";

  const [resolvedBizId, setResolvedBizId] = useState<string | null>(propBusinessId || null);
  const [loading, setLoading] = useState(
    initialVenueSubtype === undefined && initialMenuCoinsPercent === undefined
  );
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [venueSubtype, setVenueSubtype] = useState<VenueSubtype>(
    normalizeVenueSubtype(initialVenueSubtype)
  );
  const [menuCoinsPercent, setMenuCoinsPercent] = useState<number>(
    resolveMenuCoinsPercent({
      venueSubtype: initialVenueSubtype,
      menuCoinsPercent: initialMenuCoinsPercent,
    })
  );
  const [customPercentInput, setCustomPercentInput] = useState<string>(
    String(
      resolveMenuCoinsPercent({
        venueSubtype: initialVenueSubtype,
        menuCoinsPercent: initialMenuCoinsPercent,
      })
    )
  );

  // Simulator amount so owner can test exact Coins awarded for any order size
  const [simulatorAmount, setSimulatorAmount] = useState<string>(() =>
    String(getVenueLoyaltyConfig(initialVenueSubtype).sampleCheckAmd)
  );

  useEffect(() => {
    if (propBusinessId) setResolvedBizId(propBusinessId);
  }, [propBusinessId]);

  useEffect(() => {
    let active = true;
    async function loadBusinessSettings() {
      try {
        const token = typeof window !== "undefined" ? window.localStorage.getItem("token") : null;
        if (!token) {
          if (active) setLoading(false);
          return;
        }
        const headers = { Authorization: `Bearer ${token}` };
        let bizObj: any = null;

        if (propBusinessId) {
          const res = await axios.get(`${getApiUrl()}/businesses/${propBusinessId}`, { headers });
          bizObj = res.data?.data;
        } else {
          const meRes = await axios.get(`${getApiUrl()}/businesses/me/all`, { headers });
          bizObj = meRes.data?.data?.[0];
        }

        if (!active || !bizObj) {
          if (active) setLoading(false);
          return;
        }

        const nextSubtype = normalizeVenueSubtype(bizObj.venueSubtype);
        const nextPercent = resolveMenuCoinsPercent(bizObj);

        setResolvedBizId(bizObj._id || propBusinessId || null);
        setVenueSubtype(nextSubtype);
        setMenuCoinsPercent(nextPercent);
        setCustomPercentInput(String(nextPercent));
        setSimulatorAmount(String(getVenueLoyaltyConfig(nextSubtype).sampleCheckAmd));
      } catch {
        // Ignore silent fetch error and keep initial values
      } finally {
        if (active) setLoading(false);
      }
    }

    loadBusinessSettings();
    return () => {
      active = false;
    };
  }, [propBusinessId]);

  const activeCfg = getVenueLoyaltyConfig(venueSubtype);
  const effectivePercent = clampMenuCoinsPercent(menuCoinsPercent, venueSubtype);
  const parsedSimAmount = Math.max(0, Number(simulatorAmount.replace(/\D/g, "")) || 0);
  const simulatedCoins = calculateMenuCoins(parsedSimAmount, effectivePercent);

  const handleSubtypeChange = (nextSubtype: VenueSubtype) => {
    const nextCfg = getVenueLoyaltyConfig(nextSubtype);
    // Keep current % if within new tier cap, otherwise adopt tier's smart recommended rate
    const nextPercent =
      menuCoinsPercent > nextCfg.maxPercent
        ? nextCfg.recommendedPercent
        : clampMenuCoinsPercent(menuCoinsPercent, nextSubtype);

    setVenueSubtype(nextSubtype);
    setMenuCoinsPercent(nextPercent);
    setCustomPercentInput(String(nextPercent));
    setSimulatorAmount(String(nextCfg.sampleCheckAmd));
    setSavedNotice(false);
    setErrorMsg(null);
  };

  const handleSelectPercent = (val: number) => {
    const clamped = clampMenuCoinsPercent(val, venueSubtype);
    setMenuCoinsPercent(clamped);
    setCustomPercentInput(String(clamped));
    setSavedNotice(false);
    setErrorMsg(null);
  };

  const handleCustomInputChange = (raw: string) => {
    const normalized = raw.replace(/,/g, ".").replace(/[^0-9.]/g, "");
    const dotIdx = normalized.indexOf(".");
    const cleaned =
      dotIdx === -1
        ? normalized
        : normalized.slice(0, dotIdx + 1) + normalized.slice(dotIdx + 1).replace(/\./g, "");

    setCustomPercentInput(cleaned);
    setSavedNotice(false);
    setErrorMsg(null);

    if (cleaned !== "" && cleaned !== ".") {
      const parsed = Number(cleaned);
      if (Number.isFinite(parsed)) {
        const clamped = clampMenuCoinsPercent(parsed, venueSubtype);
        setMenuCoinsPercent(clamped);
        if (parsed > activeCfg.maxPercent) {
          setCustomPercentInput(String(clamped));
        }
      }
    }
  };

  const handleCustomInputBlur = () => {
    const clamped = clampMenuCoinsPercent(
      customPercentInput === "" || customPercentInput === "." ? 0 : customPercentInput,
      venueSubtype
    );
    setMenuCoinsPercent(clamped);
    setCustomPercentInput(String(clamped));
  };

  const handleSave = async () => {
    if (!resolvedBizId) return;
    setSaving(true);
    setSavedNotice(false);
    setErrorMsg(null);

    const payloadPercent = clampMenuCoinsPercent(menuCoinsPercent, venueSubtype);
    try {
      const token = typeof window !== "undefined" ? window.localStorage.getItem("token") : null;
      const res = await axios.put(
        `${getApiUrl()}/businesses/${resolvedBizId}`,
        {
          venueSubtype,
          menuCoinsPercent: payloadPercent,
        },
        { headers: token ? { Authorization: `Bearer ${token}` } : {} }
      );

      if (res.data?.success) {
        const savedSubtype = normalizeVenueSubtype(res.data?.data?.venueSubtype ?? venueSubtype);
        const savedPercent = clampMenuCoinsPercent(
          res.data?.data?.menuCoinsPercent ?? payloadPercent,
          savedSubtype
        );
        setVenueSubtype(savedSubtype);
        setMenuCoinsPercent(savedPercent);
        setCustomPercentInput(String(savedPercent));
        setSavedNotice(true);
        onSaved?.({ venueSubtype: savedSubtype, menuCoinsPercent: savedPercent });
        setTimeout(() => setSavedNotice(false), 3500);
      }
    } catch (err: any) {
      setErrorMsg(
        err?.response?.data?.message ||
          (lang === "hy"
            ? "Չհաջողվեց պահպանել կարգավորումը:"
            : lang === "ru"
            ? "Не удалось сохранить настройку."
            : "Failed to save reward rate.")
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] px-5 py-4 animate-pulse">
        <div className="h-5 w-64 rounded bg-[hsl(var(--muted))]" />
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] overflow-hidden">
      {/* Compact Always-Visible Header Bar */}
      <div className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
            <Coins className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-bold text-[hsl(var(--foreground))]">
                {lang === "hy"
                  ? "Միավորների կուտակում հավաքած մենյուից"
                  : lang === "ru"
                  ? "Начисление баллов с индивидуального меню"
                  : "Menu Order Coins Reward Rate"}
              </h3>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
                {effectivePercent > 0
                  ? `${formatCoinsPercent(effectivePercent)} ${
                      lang === "hy" ? "միավոր" : "Coins"
                    }`
                  : lang === "hy"
                  ? "Անջատված (0%)"
                  : lang === "ru"
                  ? "Отключено (0%)"
                  : "Disabled (0%)"}
              </span>
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))] font-medium">
                {getLocalizedText(activeCfg.label, lang)}
              </span>
            </div>
            <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5">
              {lang === "hy"
                ? `Հաճախորդը հավաքած մենյուի արժեքից կուտակում է ${formatCoinsPercent(effectivePercent)} միավոր՝ պատվերի ամփոփման մեջ երևացող չափով:`
                : lang === "ru"
                ? `Гость получает ${formatCoinsPercent(effectivePercent)} в Coin от суммы выбранного меню в окне заказа.`
                : `Guests earn ${formatCoinsPercent(effectivePercent)} in Treeo Coins from their assembled menu subtotal, shown live in Order Summary.`}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] hover:bg-[hsl(var(--muted))]/60 text-xs font-semibold text-[hsl(var(--foreground))] transition-colors cursor-pointer shrink-0 self-start sm:self-center"
        >
          <span>
            {expanded
              ? lang === "hy"
                ? "Փակել"
                : lang === "ru"
                ? "Свернуть"
                : "Collapse"
              : lang === "hy"
              ? "Կարգավորել"
              : lang === "ru"
              ? "Настроить"
              : "Configure"}
          </span>
          <ChevronDown
            className={`w-3.5 h-3.5 transition-transform duration-200 ${
              expanded ? "rotate-180" : ""
            }`}
          />
        </button>
      </div>

      {/* Expandable Configuration Panel */}
      {expanded && (
        <div className="px-4 sm:px-5 pb-5 pt-4 border-t border-[hsl(var(--border))] bg-[hsl(var(--muted))]/15 space-y-5">
          {/* 1. Venue Format (Controls max allowed tier) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <label className="text-xs font-bold text-[hsl(var(--foreground))]">
                {lang === "hy"
                  ? "1. Հաստատության ձևաչափը"
                  : lang === "ru"
                  ? "1. Формат заведения"
                  : "1. Venue Format"}
              </label>
              <span className="text-[11px] text-[hsl(var(--muted-foreground))]">
                {lang === "hy"
                  ? "Հանդիսության սրահների համար գործում է ավելի զգույշ տոկոսային սանդղակ"
                  : lang === "ru"
                  ? "Для банкетных залов действует сниженная максимальная ставка"
                  : "Banquet halls use a lower maximum cap for large checks"}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              {VENUE_SUBTYPE_ORDER.map((subtypeId) => {
                const cfg = VENUE_LOYALTY_CONFIGS[subtypeId];
                const isSelected = venueSubtype === subtypeId;
                return (
                  <button
                    key={subtypeId}
                    type="button"
                    onClick={() => handleSubtypeChange(subtypeId)}
                    className={`text-left rounded-xl border p-3 transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                      isSelected
                        ? "border-emerald-600 bg-emerald-500/8 dark:bg-emerald-500/12"
                        : "border-[hsl(var(--border))] bg-[hsl(var(--card))] hover:border-[hsl(var(--foreground))]/30"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-bold text-[hsl(var(--foreground))]">
                        {getLocalizedText(cfg.label, lang)}
                      </span>
                      {isSelected && (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      )}
                    </div>
                    <div className="space-y-1">
                      <span className="inline-block text-[10px] font-semibold px-2 py-0.5 rounded-md bg-[hsl(var(--muted))] text-[hsl(var(--foreground))]/80">
                        {getLocalizedText(cfg.shortTag, lang)}
                      </span>
                      <p className="text-[11px] text-[hsl(var(--muted-foreground))] leading-snug">
                        {getLocalizedText(cfg.description, lang)}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Percentage Selection */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <label className="text-xs font-bold text-[hsl(var(--foreground))]">
                {lang === "hy"
                  ? `2. Կուտակվող միավորների տոկոսը (0% – ${activeCfg.maxPercent}%)`
                  : lang === "ru"
                  ? `2. Процент начисления баллов (0% – ${activeCfg.maxPercent}%)`
                  : `2. Coins Percentage (0% – ${activeCfg.maxPercent}%)`}
              </label>

              <div className="flex items-center gap-2">
                <span className="text-[11px] text-[hsl(var(--muted-foreground))]">
                  {lang === "hy" ? "Կամ մուտքագրեք." : lang === "ru" ? "Или введите:" : "Or custom:"}
                </span>
                <div className="relative w-24">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={customPercentInput}
                    onChange={(e) => handleCustomInputChange(e.target.value)}
                    onBlur={handleCustomInputBlur}
                    className="w-full h-8 rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--background))] pl-2.5 pr-6 text-xs font-bold tabular-nums outline-none focus:border-emerald-500"
                    aria-label="Coins percentage"
                  />
                  <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-[hsl(var(--muted-foreground))]">
                    %
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {activeCfg.presets.map((preset) => {
                const selected = effectivePercent === preset.percent;
                return (
                  <button
                    key={preset.percent}
                    type="button"
                    onClick={() => handleSelectPercent(preset.percent)}
                    className={`rounded-xl border p-2.5 text-left transition-all cursor-pointer flex flex-col justify-between gap-1 ${
                      selected
                        ? "border-emerald-600 bg-emerald-600 text-white shadow-sm"
                        : "border-[hsl(var(--border))] bg-[hsl(var(--card))] hover:border-emerald-500/45"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-sm font-black tabular-nums">
                        {formatCoinsPercent(preset.percent)}
                      </span>
                      {preset.isRecommended && (
                        <span
                          className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${
                            selected
                              ? "bg-white/20 text-white"
                              : "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                          }`}
                        >
                          {lang === "hy" ? "Լավագույն" : lang === "ru" ? "Оптим." : "Best"}
                        </span>
                      )}
                    </div>
                    <span
                      className={`text-[11px] font-semibold leading-tight ${
                        selected ? "text-white/95" : "text-[hsl(var(--foreground))]"
                      }`}
                    >
                      {getLocalizedText(preset.title, lang).replace(" • Խորհուրդ է տրվում", "").replace(" • Рекомендуем", "").replace(" • Recommended", "")}
                    </span>
                    <span
                      className={`text-[10px] leading-tight ${
                        selected ? "text-white/80" : "text-[hsl(var(--muted-foreground))]"
                      }`}
                    >
                      {getLocalizedText(preset.note, lang)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Sales Manager Rationale & Live Simulator */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            <div className="lg:col-span-7 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-3.5 flex items-start gap-2.5">
              <Info className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div className="space-y-1 text-xs">
                <span className="font-bold text-[hsl(var(--foreground))] block">
                  {lang === "hy"
                    ? "Ինչո՞ւ է այս չափաբաժինը ձեռնտու"
                    : lang === "ru"
                    ? "Почему эта шкала выгодна"
                    : "Margin & Retention Guidance"}
                </span>
                <p className="text-[hsl(var(--muted-foreground))] leading-relaxed">
                  {getLocalizedText(activeCfg.salesManagerAdvice, lang)}
                </p>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[hsl(var(--foreground))] inline-flex items-center gap-1.5">
                  <Calculator className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  {lang === "hy"
                    ? "Կուտակման հաշվիչ"
                    : lang === "ru"
                    ? "Калькулятор баллов"
                    : "Order Simulator"}
                </span>
                <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {formatCoinsPercent(effectivePercent)}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={simulatorAmount}
                    onChange={(e) => setSimulatorAmount(e.target.value.replace(/\D/g, ""))}
                    className="w-full h-9 rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--background))] pl-3 pr-12 text-xs font-bold tabular-nums outline-none focus:border-emerald-500"
                    placeholder="50000"
                  />
                  <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-semibold text-[hsl(var(--muted-foreground))]">
                    AMD
                  </span>
                </div>
                <span className="text-xs text-[hsl(var(--muted-foreground))]">→</span>
                <div className="px-3 h-9 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center shrink-0">
                  <span className="text-xs font-black text-emerald-700 dark:text-emerald-300 tabular-nums">
                    +{simulatedCoins.toLocaleString()}{" "}
                    {lang === "hy" ? "միավոր" : "Coin"}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Save Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="min-h-[20px]">
              {savedNotice && (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {lang === "hy"
                    ? "Միավորների տոկոսը պահպանված է և արդեն երևում է մենյուի ամփոփման մեջ:"
                    : lang === "ru"
                    ? "Ставка сохранена и уже отображается в сводке заказа."
                    : "Saved! Customers now see these Coins in Menu Order Summary."}
                </span>
              )}
              {errorMsg && (
                <span className="text-xs font-semibold text-red-500">{errorMsg}</span>
              )}
            </div>

            <button
              type="button"
              disabled={saving || !resolvedBizId}
              onClick={handleSave}
              className="btn-primary !text-white px-5 h-9 rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span className="!text-white">
                {saving
                  ? lang === "hy"
                    ? "Պահպանվում է..."
                    : lang === "ru"
                    ? "Сохранение..."
                    : "Saving..."
                  : lang === "hy"
                  ? "Պահպանել կարգավորումը"
                  : lang === "ru"
                  ? "Сохранить ставку"
                  : "Save Reward Rate"}
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
