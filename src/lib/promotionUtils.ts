export type PromoLang = "hy" | "ru" | "en";

export const PLACEMENT_DAILY_RATES: Record<string, number> = {
  premium_logo_slider: 700,
  recommended_restaurant: 1100,
  menu_showcase_logo: 850,
  discover_badge_map: 800,
  nearby_map_slider: 750,
  menu_dish_ad: 950,
  vip_package: 2400,
  hero_banner: 1800,
};

export const SECTION_FALLBACK_TITLES: Record<string, { hy: string; ru: string; en: string }> = {
  premium_logo_slider: {
    hy: "Գլխավոր էջի լոգոների սլայդեր",
    ru: "Лента логотипов на главной",
    en: "Homepage scrolling logo strip",
  },
  recommended_restaurant: {
    hy: "«Առաջարկվող բիզնեսներ» բաժին և պիտակ",
    ru: "Раздел «Рекомендуемые» и статусный бейдж",
    en: "Featured businesses carousel & badge",
  },
  menu_showcase_logo: {
    hy: "«Մենյու և առաջարկներ» բաժնում լոգո և տարբերանշան",
    ru: "Логотип с бейджем в разделе «Меню и предложения»",
    en: "Recommended menus top logo & badge",
  },
  discover_badge_map: {
    hy: "Discover վերևի դիրք և քարտեզի ոսկե պին",
    ru: "Топ каталога Discover и золотая метка на карте",
    en: "Discover top rank & gold map marker",
  },
  nearby_map_slider: {
    hy: "Քարտեզի «Մոտակայքում» սլայդերի առաջին շարք",
    ru: "Первые места в слайдере «Рядом» на карте",
    en: "Top spot in map Nearby Places slider",
  },
  menu_dish_ad: {
    hy: "Ուտեստների հատուկ առաջարկ և հատուկ գին",
    ru: "Спецпредложения блюд и особая цена",
    en: "Dish special offers & special pricing",
  },
  vip_package: {
    hy: "VIP ամբողջական փաթեթ",
    ru: "VIP полный пакет",
    en: "VIP all-in package",
  },
  hero_banner: {
    hy: "Hero բաններ առաջխաղացում",
    ru: "Продвижение Hero-баннера",
    en: "Hero banner promotion",
  },
};

export function getDurationDiscountRate(days: number): number {
  if (days >= 30) return 0.3;
  if (days >= 14) return 0.2;
  if (days >= 7) return 0.1;
  return 0;
}

export function calculateSinglePlacementPrice(
  type: string,
  days: number,
  hasTargetDish = false
): number {
  const safeDays = Math.max(1, Math.min(365, Math.round(days || 1)));
  const baseRate = PLACEMENT_DAILY_RATES[type] ?? 900;
  const dailyRate = type === "menu_dish_ad" && hasTargetDish ? baseRate + 100 : baseRate;
  const gross = dailyRate * safeDays;
  const discount = getDurationDiscountRate(safeDays);
  return Math.max(500, Math.round((gross * (1 - discount)) / 50) * 50);
}

export function isPromoActive(promo: any, nowMs: number = Date.now()): boolean {
  if (!promo?.active) return false;
  if (!promo.expiresAt) return true;
  return new Date(promo.expiresAt).getTime() > nowMs;
}

export function isPromoExpired(promo: any, nowMs: number = Date.now()): boolean {
  if (!promo) return false;
  if (promo.status === "expired") return true;
  if (!promo.active && promo.expiredAt) return true;
  if (promo.active && promo.expiresAt && new Date(promo.expiresAt).getTime() <= nowMs) return true;
  return false;
}

export function formatRemainingDuration(
  expiresAt: string | Date | undefined | null,
  lang: PromoLang,
  nowMs: number = Date.now()
): string {
  if (!expiresAt) return "";
  const diffMs = new Date(expiresAt).getTime() - nowMs;
  if (diffMs <= 0) return "";
  const hours = Math.floor(diffMs / (1000 * 60 * 60));
  const days = Math.floor(hours / 24);
  if (days > 3650) {
    return lang === "hy" ? "Մշտական" : lang === "ru" ? "Постоянно" : "Ongoing";
  }
  if (days >= 1) {
    return lang === "hy"
      ? `Մնացել է ${days} օր`
      : lang === "ru"
      ? `Осталось ${days} дн.`
      : `${days}d left`;
  }
  if (hours >= 1) {
    return lang === "hy"
      ? `Մնացել է ${hours} ժ`
      : lang === "ru"
      ? `Осталось ${hours} ч.`
      : `${hours}h left`;
  }
  const mins = Math.max(1, Math.floor(diffMs / (1000 * 60)));
  return lang === "hy"
    ? `Մնացել է ${mins} ր`
    : lang === "ru"
    ? `Осталось ${mins} мин.`
    : `${mins}m left`;
}
