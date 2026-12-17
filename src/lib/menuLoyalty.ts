export type VenueSubtype = "restaurant" | "restaurant_and_banquet" | "banquet_hall";

export type LoyaltyLocale = "hy" | "ru" | "en";

export interface LocalizedText {
  hy: string;
  ru: string;
  en: string;
}

export interface MenuLoyaltyPreset {
  percent: number;
  title: LocalizedText;
  note: LocalizedText;
  isRecommended?: boolean;
}

export interface VenueSubtypeConfig {
  id: VenueSubtype;
  maxPercent: number;
  recommendedPercent: number;
  legacyDefaultPercent: number;
  step: number;
  sampleCheckAmd: number;
  label: LocalizedText;
  shortTag: LocalizedText;
  description: LocalizedText;
  salesManagerAdvice: LocalizedText;
  presets: MenuLoyaltyPreset[];
}

export const VENUE_LOYALTY_CONFIGS: Record<VenueSubtype, VenueSubtypeConfig> = {
  restaurant: {
    id: "restaurant",
    maxPercent: 5,
    recommendedPercent: 2,
    legacyDefaultPercent: 1,
    step: 0.5,
    sampleCheckAmd: 50000,
    label: {
      hy: "Սովորական ռեստորան / սրճարան",
      ru: "Ресторан / кафе / лаунж",
      en: "Restaurant / Cafe / Lounge",
    },
    shortTag: {
      hy: "Մինչև 5% կուտակում",
      ru: "До 5% кешбэка",
      en: "Up to 5% Coins",
    },
    description: {
      hy: "Առօրյա ընթրիքներ, ընկերական հավաքներ, սեթեր և անհատական պատվերներ:",
      ru: "Повседневные ужины, встречи с друзьями, сеты и индивидуальные заказы.",
      en: "Everyday dining, group tables, combo sets, and à la carte custom orders.",
    },
    salesManagerAdvice: {
      hy: "Միջին 30,000–80,000 ֏ չեկի դեպքում 2% միավորը հաճախորդին տալիս է զգալի բոնուս հաջորդ այցի համար՝ չծանրաբեռնելով Ձեր շահույթը:",
      ru: "При среднем чеке 30 000–80 000 ֏ ставка 2% даёт гостю ощутимый бонус для повторного визита без нагрузки на маржу.",
      en: "On an average 30,000–80,000 AMD check, 2% gives guests a memorable reward for repeat visits while keeping food margins healthy.",
    },
    presets: [
      {
        percent: 0,
        title: { hy: "Անջատված", ru: "Отключено", en: "Disabled" },
        note: { hy: "Միավոր չի կուտակվի", ru: "Баллы не начисляются", en: "No Coins earned" },
      },
      {
        percent: 1,
        title: { hy: "Զգույշ մեկնարկ", ru: "Базовый старт", en: "Conservative" },
        note: { hy: "Նվազագույն բեռ", ru: "Минимальная нагрузка", en: "Low margin cost" },
      },
      {
        percent: 2,
        isRecommended: true,
        title: { hy: "Օպտիմալ • Խորհուրդ է տրվում", ru: "Оптимально • Рекомендуем", en: "Optimal • Recommended" },
        note: { hy: "Լավագույն վերադարձելիություն", ru: "Лучший баланс возврата", en: "Best repeat-visit ROI" },
      },
      {
        percent: 3,
        title: { hy: "Ակտիվ աճ", ru: "Активный рост", en: "Growth Boost" },
        note: { hy: "Խրախուսում է խոշոր սեթեր", ru: "Стимулирует крупные сеты", en: "Encourages larger carts" },
      },
      {
        percent: 5,
        title: { hy: "Մաքսիմալ (VIP)", ru: "Максимум (VIP)", en: "Max Appeal" },
        note: { hy: "Ռեստորանի առավելագույն շեմ", ru: "Максимальный порог для кафе", en: "Maximum tier cap" },
      },
    ],
  },
  restaurant_and_banquet: {
    id: "restaurant_and_banquet",
    maxPercent: 3,
    recommendedPercent: 1,
    legacyDefaultPercent: 1,
    step: 0.25,
    sampleCheckAmd: 400000,
    label: {
      hy: "Ռեստորան և հանդիսության սրահ",
      ru: "Ресторан и банкетный зал",
      en: "Restaurant & Banquet Venue",
    },
    shortTag: {
      hy: "Մինչև 3% կուտակում",
      ru: "До 3% кешбэка",
      en: "Up to 3% Coins",
    },
    description: {
      hy: "Համատեղում է և՛ առօրյա սեղանների ամրագրումը, և՛ միջոցառումների մեծ սրահը:",
      ru: "Сочетает как повседневные заказы столиков, так и проведение крупных банкетов.",
      en: "Combines everyday table bookings with medium and large celebratory events.",
    },
    salesManagerAdvice: {
      hy: "Խառը ձևաչափի համար 1%–1.5% միջակայքը պաշտպանում է բանկետների բարձր արժեքը, միաժամանակ հետաքրքիր մնալով առօրյա հյուրերի համար:",
      ru: "Для смешанного формата диапазон 1%–1.5% защищает маржу крупных банкетов и остаётся привлекательным на обычных заказах.",
      en: "A balanced 1%–1.5% cap protects high-ticket banquet revenue while still rewarding everyday dining tables.",
    },
    presets: [
      {
        percent: 0,
        title: { hy: "Անջատված", ru: "Отключено", en: "Disabled" },
        note: { hy: "Միավոր չի կուտակվի", ru: "Баллы не начисляются", en: "No Coins earned" },
      },
      {
        percent: 0.5,
        title: { hy: "Խնայողական", ru: "Экономный", en: "Margin Safe" },
        note: { hy: "Ապահով է մեծ խնջույքներին", ru: "Выгодно на крупных банкетах", en: "Ideal for event bills" },
      },
      {
        percent: 1,
        isRecommended: true,
        title: { hy: "Հավասարակշռված • Խորհուրդ է տրվում", ru: "Сбалансированный • Рекомендуем", en: "Balanced • Recommended" },
        note: { hy: "Ունիվերսալ 2 ձևաչափի համար", ru: "Оптимум для обоих форматов", en: "Works for dining & banquets" },
      },
      {
        percent: 2,
        title: { hy: "Ակտիվ ներգրավում", ru: "Активное привлечение", en: "Competitive" },
        note: { hy: "Արագացնում է նոր ամրագրումները", ru: "Ускоряет рост бронирований", en: "Drives higher conversions" },
      },
      {
        percent: 3,
        title: { hy: "Առավելագույն սահման", ru: "Максимальный порог", en: "Tier Maximum" },
        note: { hy: "Ամենաբարձր տոկոսը խառը սրահի համար", ru: "Предел для смешанного формата", en: "Upper cap for hybrid venues" },
      },
    ],
  },
  banquet_hall: {
    id: "banquet_hall",
    maxPercent: 1.5,
    recommendedPercent: 0.5,
    legacyDefaultPercent: 0.5,
    step: 0.25,
    sampleCheckAmd: 5000000,
    label: {
      hy: "Միայն հանդիսության սրահ",
      ru: "Только банкетный зал",
      en: "Banquet Hall Only",
    },
    shortTag: {
      hy: "Առավելագույնը 1.5% • Հատուկ սանդղակ",
      ru: "Макс. 1.5% • Особая шкала",
      en: "Up to 1.5% • Banquet Scale",
    },
    description: {
      hy: "Հարսանիքներ, կնունքներ, հոբելյաններ և կորպորատիվ խոշոր միջոցառումներ:",
      ru: "Свадьбы, крестины, юбилеи и крупные корпоративные торжества.",
      en: "Weddings, milestone celebrations, and large-scale banquet menus.",
    },
    salesManagerAdvice: {
      hy: "Քանի որ հանդիսության սրահներում մենյուի պատվերը հաճախ կազմում է 3–10 մլն ֏, անգամ 0.5%–ը հաճախորդին տալիս է 15,000–50,000 միավոր (տպավորիչ VIP բոնուս), իսկ Ձեր տնտեսումը մնում է առավելագույնս ապահով:",
      ru: "Поскольку банкетные заказы обычно составляют 3–10 млн ֏, даже 0.5% приносят гостю 15 000–50 000 Coin — впечатляющий VIP-бонус при минимальной нагрузке на ваш бюджет.",
      en: "Because banquet checks commonly reach 3M–10M AMD, even 0.5% awards guests 15,000–50,000 Coins — an impressive VIP bonus that preserves hall profitability.",
    },
    presets: [
      {
        percent: 0,
        title: { hy: "Անջատված", ru: "Отключено", en: "Disabled" },
        note: { hy: "Միավոր չի կուտակվի", ru: "Баллы не начисляются", en: "No Coins earned" },
      },
      {
        percent: 0.25,
        title: { hy: "Խելացի խնայողություն", ru: "Умная экономия", en: "Ultra-Lean" },
        note: { hy: "5 մլն ֏-ից = 12,500 միավոր", ru: "С 5 млн ֏ = 12 500 Coin", en: "5M AMD bill = 12,500 Coins" },
      },
      {
        percent: 0.5,
        isRecommended: true,
        title: { hy: "Օպտիմալ • Խորհուրդ է տրվում", ru: "Оптимально • Рекомендуем", en: "Optimal • Recommended" },
        note: { hy: "5 մլն ֏-ից = 25,000 միավոր", ru: "С 5 млн ֏ = 25 000 Coin", en: "5M AMD bill = 25,000 Coins" },
      },
      {
        percent: 1,
        title: { hy: "Ուժեղ մրցակցային", ru: "Конкурентный плюс", en: "Strong Offer" },
        note: { hy: "5 մլն ֏-ից = 50,000 միավոր", ru: "С 5 млн ֏ = 50 000 Coin", en: "5M AMD bill = 50,000 Coins" },
      },
      {
        percent: 1.5,
        title: { hy: "Սրահի առավելագույն շեմ", ru: "Максимум для зала", en: "Banquet Max Cap" },
        note: { hy: "Առավելագույն թույլատրելի 1.5%", ru: "Максимум 1.5% для банкетов", en: "Capped at 1.5% for halls" },
      },
    ],
  },
};

export const VENUE_SUBTYPE_ORDER: VenueSubtype[] = [
  "restaurant",
  "restaurant_and_banquet",
  "banquet_hall",
];

export function normalizeVenueSubtype(raw?: unknown): VenueSubtype {
  if (raw === "banquet_hall" || raw === "restaurant_and_banquet" || raw === "restaurant") {
    return raw;
  }
  return "restaurant";
}

export function getVenueLoyaltyConfig(subtype?: unknown): VenueSubtypeConfig {
  return VENUE_LOYALTY_CONFIGS[normalizeVenueSubtype(subtype)];
}

export function clampMenuCoinsPercent(raw: unknown, subtype?: unknown): number {
  const cfg = getVenueLoyaltyConfig(subtype);
  const parsed = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(parsed)) {
    return cfg.recommendedPercent;
  }
  const clamped = Math.min(cfg.maxPercent, Math.max(0, parsed));
  return Math.round(clamped * 100) / 100;
}

export function resolveMenuCoinsPercent(
  business?: { venueSubtype?: unknown; menuCoinsPercent?: unknown } | null
): number {
  const cfg = getVenueLoyaltyConfig(business?.venueSubtype);
  const raw = business?.menuCoinsPercent;
  if (raw === undefined || raw === null || raw === "") {
    return cfg.legacyDefaultPercent;
  }
  const parsed = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(parsed)) {
    return cfg.legacyDefaultPercent;
  }
  return clampMenuCoinsPercent(parsed, cfg.id);
}

export function calculateMenuCoins(subtotalAmount: number, percent: number): number {
  if (!Number.isFinite(subtotalAmount) || subtotalAmount <= 0) return 0;
  if (!Number.isFinite(percent) || percent <= 0) return 0;
  return Math.floor((subtotalAmount * percent) / 100);
}

export function formatCoinsPercent(percent: number): string {
  const clean = Math.round(percent * 100) / 100;
  return `${clean}%`;
}

export function getLocalizedText(text: LocalizedText, locale: string): string {
  if (locale === "ru") return text.ru;
  if (locale === "en") return text.en;
  return text.hy;
}
