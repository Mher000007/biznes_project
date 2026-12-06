"use client";

import React, { useEffect, useState } from "react";
import { Cookie, Settings2, ShieldCheck, X } from "lucide-react";
import { useI18n } from "@/i18n";
import {
  OPEN_COOKIE_SETTINGS_EVENT,
  getCookieConsent,
  saveCookieConsent,
} from "@/lib/cookieConsent";

const COPY = {
  hy: {
    title: "Մենք օգտագործում ենք Cookie-ներ",
    desc: "Անհրաժեշտ cookie-ները ապահովում են անվտանգ մուտքն ու կայքի աշխատանքը։ Ֆունկցիոնալ և վերլուծական cookie-ները (Google Analytics) միանում են միայն Ձեր համաձայնությամբ։",
    acceptAll: "Ընդունել բոլորը",
    necessaryOnly: "Միայն անհրաժեշտները",
    customize: "Կարգավորել",
    modalTitle: "Cookie Կարգավորումներ",
    modalSubtitle: "Ընտրեք, թե որ կատեգորիաների cookie-ներին եք տալիս համաձայնություն։",
    necessaryTitle: "Անհրաժեշտ (Միշտ ակտիվ)",
    necessaryDesc: "Անհրաժեշտ են մուտքի սեսիայի, անվտանգության և հիմնական ֆունկցիաների համար։",
    functionalTitle: "Ֆունկցիոնալ",
    functionalDesc: "Պահպանում են ընտրված լեզուն (HY/EN/RU), թեման և քարտեզի նախընտրությունները։",
    analyticsTitle: "Վերլուծական (Google Analytics)",
    analyticsDesc: "Օգնում են մեզ հասկանալ այցելուների վարքագիծը և բարելավել Treeo-ն։",
    savePrefs: "Պահպանել ընտրությունը",
  },
  en: {
    title: "We value your privacy",
    desc: "Essential cookies keep your login session secure. Functional and analytics cookies (Google Analytics) are only activated if you give consent.",
    acceptAll: "Accept All",
    necessaryOnly: "Essential Only",
    customize: "Customize",
    modalTitle: "Cookie Preferences",
    modalSubtitle: "Choose which categories of cookies you allow on Treeo.",
    necessaryTitle: "Strictly Necessary (Always Active)",
    necessaryDesc: "Required for secure authentication sessions, CSRF safety, and core navigation.",
    functionalTitle: "Functional",
    functionalDesc: "Remembers your preferred language (HY/EN/RU), dark/light theme, and map UI state.",
    analyticsTitle: "Analytics (Google Analytics)",
    analyticsDesc: "Helps us measure traffic and improve restaurant discovery experience.",
    savePrefs: "Save Preferences",
  },
  ru: {
    title: "Мы используем файлы Cookie",
    desc: "Обязательные cookie обеспечивают безопасный вход и работу сайта. Функциональные и аналитические (Google Analytics) включаются только с вашего согласия.",
    acceptAll: "Принять все",
    necessaryOnly: "Только обязательные",
    customize: "Настроить",
    modalTitle: "Настройки Cookie",
    modalSubtitle: "Выберите категории cookie, которые вы разрешаете использовать.",
    necessaryTitle: "Обязательные (Всегда активны)",
    necessaryDesc: "Необходимы для безопасной авторизации, защиты сессии и базовой работы сайта.",
    functionalTitle: "Функциональные",
    functionalDesc: "Сохраняют выбранный язык (HY/EN/RU), тему оформления и параметры карты.",
    analyticsTitle: "Аналитические (Google Analytics)",
    analyticsDesc: "Помогают нам анализировать посещаемость и улучшать сервис Treeo.",
    savePrefs: "Сохранить настройки",
  },
} as const;

export default function CookieConsentBanner() {
  const { locale } = useI18n();
  const lang: "hy" | "en" | "ru" = locale === "en" || locale === "ru" ? locale : "hy";
  const text = COPY[lang];

  const [mounted, setMounted] = useState(false);
  const [showBanner, setShowBanner] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [functional, setFunctional] = useState(true);
  const [analytics, setAnalytics] = useState(false);

  useEffect(() => {
    setMounted(true);
    const existing = getCookieConsent();
    if (!existing) {
      setShowBanner(true);
    } else {
      setFunctional(existing.functional);
      setAnalytics(existing.analytics);
    }

    const handleOpenSettings = () => {
      const current = getCookieConsent();
      if (current) {
        setFunctional(current.functional);
        setAnalytics(current.analytics);
      }
      setShowSettings(true);
    };

    window.addEventListener(OPEN_COOKIE_SETTINGS_EVENT, handleOpenSettings);
    return () => window.removeEventListener(OPEN_COOKIE_SETTINGS_EVENT, handleOpenSettings);
  }, []);

  if (!mounted || (!showBanner && !showSettings)) {
    return null;
  }

  const acceptAll = () => {
    saveCookieConsent({ functional: true, analytics: true });
    setFunctional(true);
    setAnalytics(true);
    setShowBanner(false);
    setShowSettings(false);
  };

  const acceptNecessaryOnly = () => {
    saveCookieConsent({ functional: false, analytics: false });
    setFunctional(false);
    setAnalytics(false);
    setShowBanner(false);
    setShowSettings(false);
  };

  const saveCustom = () => {
    saveCookieConsent({ functional, analytics });
    setShowBanner(false);
    setShowSettings(false);
  };

  return (
    <>
      {showBanner && !showSettings && (
        <div
          role="dialog"
          aria-label={text.title}
          className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:max-w-md z-50 rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))]/95 backdrop-blur-xl p-4 sm:p-5 shadow-2xl animate-fade-in"
        >
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5">
              <Cookie className="w-5 h-5" />
            </div>
            <div className="space-y-1.5 flex-1">
              <h4 className="text-sm font-bold text-[hsl(var(--foreground))]">{text.title}</h4>
              <p className="text-xs text-[hsl(var(--muted-foreground))] leading-relaxed">
                {text.desc}
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowSettings(true)}
              className="px-3 py-1.5 rounded-xl border border-[hsl(var(--border))] text-xs font-medium text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] hover:bg-[hsl(var(--muted))]/60 transition-colors flex items-center gap-1"
            >
              <Settings2 className="w-3.5 h-3.5" />
              {text.customize}
            </button>
            <button
              type="button"
              onClick={acceptNecessaryOnly}
              className="px-3 py-1.5 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] text-xs font-semibold text-[hsl(var(--foreground))] hover:bg-[hsl(var(--muted))] transition-colors"
            >
              {text.necessaryOnly}
            </button>
            <button
              type="button"
              onClick={acceptAll}
              className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-colors"
            >
              {text.acceptAll}
            </button>
          </div>
        </div>
      )}

      {showSettings && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={text.modalTitle}
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[hsl(var(--border))]">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-500" />
                <h3 className="text-base font-bold text-[hsl(var(--foreground))]">{text.modalTitle}</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowSettings(false)}
                className="p-1 rounded-lg opacity-70 hover:opacity-100 hover:bg-[hsl(var(--muted))]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[hsl(var(--muted-foreground))]">{text.modalSubtitle}</p>

            <div className="space-y-3">
              <div className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--muted))]/30 p-3.5 flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-bold text-[hsl(var(--foreground))]">{text.necessaryTitle}</p>
                  <p className="text-[11px] text-[hsl(var(--muted-foreground))] mt-0.5">{text.necessaryDesc}</p>
                </div>
                <input type="checkbox" checked readOnly disabled className="mt-1 accent-emerald-600" />
              </div>

              <label className="rounded-xl border border-[hsl(var(--border))] p-3.5 flex items-start justify-between gap-4 cursor-pointer hover:bg-[hsl(var(--muted))]/20 transition-colors">
                <div>
                  <p className="text-xs font-bold text-[hsl(var(--foreground))]">{text.functionalTitle}</p>
                  <p className="text-[11px] text-[hsl(var(--muted-foreground))] mt-0.5">{text.functionalDesc}</p>
                </div>
                <input
                  type="checkbox"
                  checked={functional}
                  onChange={(e) => setFunctional(e.target.checked)}
                  className="mt-1 accent-emerald-600"
                />
              </label>

              <label className="rounded-xl border border-[hsl(var(--border))] p-3.5 flex items-start justify-between gap-4 cursor-pointer hover:bg-[hsl(var(--muted))]/20 transition-colors">
                <div>
                  <p className="text-xs font-bold text-[hsl(var(--foreground))]">{text.analyticsTitle}</p>
                  <p className="text-[11px] text-[hsl(var(--muted-foreground))] mt-0.5">{text.analyticsDesc}</p>
                </div>
                <input
                  type="checkbox"
                  checked={analytics}
                  onChange={(e) => setAnalytics(e.target.checked)}
                  className="mt-1 accent-emerald-600"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={acceptNecessaryOnly}
                className="px-3.5 py-2 rounded-xl border border-[hsl(var(--border))] text-xs font-semibold hover:bg-[hsl(var(--muted))]"
              >
                {text.necessaryOnly}
              </button>
              <button
                type="button"
                onClick={saveCustom}
                className="px-4 py-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-bold hover:bg-emerald-500/20"
              >
                {text.savePrefs}
              </button>
              <button
                type="button"
                onClick={acceptAll}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
              >
                {text.acceptAll}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
