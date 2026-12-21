"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import api from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useI18n } from "@/i18n";
import {
  MapPin,
  Utensils,
  Star,
  Layers,
  Radar,
  Clock,
  CreditCard,
  Lock,
  Loader2,
  X,
  Trash2,
  Check,
  Plus,
  ArrowRight,
  CheckCircle2,
  Award,
  Tag,
  RotateCcw,
  Eye,
  MousePointerClick,
  SlidersHorizontal,
  Crown,
} from "lucide-react";
import PromotionSettingsModal from "@/components/dashboard/PromotionSettingsModal";
import { formatRemainingDuration } from "@/lib/promotionUtils";

type PlacementId =
  | "premium_logo_slider"
  | "recommended_restaurant"
  | "menu_showcase_logo"
  | "discover_badge_map"
  | "nearby_map_slider"
  | "menu_dish_ad";

interface PlacementConfig {
  id: PlacementId;
  dailyRate: number;
  iconName: "layers" | "star" | "award" | "map" | "radar" | "utensils";
  title: { hy: string; ru: string; en: string };
  locationHint: { hy: string; ru: string; en: string };
  desc: { hy: string; ru: string; en: string };
  valueNote: { hy: string; ru: string; en: string };
}

interface CatalogItemOption {
  key: string;
  id: string;
  type: "dish" | "set" | "package";
  name: string;
  price: number;
  weight?: string;
  category?: string;
  ingredients?: string;
  description?: string;
  image: string;
  isPerPerson?: boolean;
}

interface SelectedSpecialOffer {
  key: string;
  id: string;
  type: "dish" | "set" | "package";
  name: string;
  originalPrice: number;
  specialPrice: string;
  tagline: string;
  weight?: string;
  category?: string;
  ingredients?: string;
  image: string;
  isPerPerson?: boolean;
}

const AD_PLACEMENTS: PlacementConfig[] = [
  {
    id: "premium_logo_slider",
    dailyRate: 700,
    iconName: "layers",
    title: {
      hy: "Գլխավոր էջի լոգոների սլայդեր",
      ru: "Лента логотипов на главной",
      en: "Homepage scrolling logo strip",
    },
    locationHint: {
      hy: "Գլխավոր էջ • Վերին շարք",
      ru: "Главная • Верхняя лента",
      en: "Homepage • Top marquee",
    },
    desc: {
      hy: "Ձեր լոգոն անընդհատ թերթվում է գլխավոր էջի լոգոների շարքում՝ ուղիղ հղումով դեպի բիզնես էջ։",
      ru: "Ваш логотип прокручивается в ленте брендов на стартовой странице со ссылкой на профиль.",
      en: "Your logo scrolls across the homepage brand strip with a direct link to your page.",
    },
    valueNote: {
      hy: "Կես բաժակ սուրճի գնից ցածր օրական՝ մշտական աչքի առաջ մնալու համար",
      ru: "Дешевле половины чашки кофе в день за постоянную узнаваемость",
      en: "Under half a coffee per day for continuous brand recall",
    },
  },
  {
    id: "recommended_restaurant",
    dailyRate: 1100,
    iconName: "star",
    title: {
      hy: "«Առաջարկվող բիզնեսներ» բաժին և պիտակ",
      ru: "Раздел «Рекомендуемые» и статусный бейдж",
      en: "Featured businesses carousel & badge",
    },
    locationHint: {
      hy: "Գլխավոր էջ • Առաջարկվող քարտեր",
      ru: "Главная • Карточки рекомендуемых",
      en: "Homepage • Featured section",
    },
    desc: {
      hy: "Հայտնվում եք գլխավոր էջի «Առաջարկվող» ցուցափեղկում՝ քարտի անկյունում հատուկ տարբերանշանով։",
      ru: "Показывается в блоке «Рекомендуемые» на главной с угловым статусным бейджем.",
      en: "Appears in the homepage featured showcase with a corner status ribbon.",
    },
    valueNote: {
      hy: "Մոտ 1 սուրճի արժեք օրական՝ այն հատվածում, որտեղից սկսում են ընտրությունը",
      ru: "По цене 1 кофе в день в блоке с максимальным доверием гостей",
      en: "About 1 coffee per day in the highest-trust section on the homepage",
    },
  },
  {
    id: "menu_showcase_logo",
    dailyRate: 850,
    iconName: "award",
    title: {
      hy: "«Մենյու և առաջարկներ» բաժնում լոգո և տարբերանշան",
      ru: "Логотип с бейджем в разделе «Меню и предложения»",
      en: "Recommended menus top logo & badge",
    },
    locationHint: {
      hy: "Գլխավոր էջի մենյու + /menus (առաջին շարքեր)",
      ru: "Меню на главной + /menus (верхние позиции)",
      en: "Homepage menus + /menus (front positions)",
    },
    desc: {
      hy: "Ձեր բիզնեսի լոգոն հայտնվում է առաջարկվող մենյուների բաժնի ամենասկզբում՝ տարբերանշանով ուղղորդելով դեպի ձեր ճաշացանկ։",
      ru: "Логотип вашего заведения с бейджем закрепляется в самом начале раздела рекомендуемых меню.",
      en: "Places your logo and status ribbon at the front of Recommended Menus with direct menu access.",
    },
    valueNote: {
      hy: "Հյուրերը միանգամից նկատում են ձեր լոգոն մենյուներ դիտելիս և մտնում ուտեստներ ընտրելու",
      ru: "Гости сразу видят ваш логотип при выборе меню и переходят к вашим блюдам",
      en: "Captures guests right when browsing menus before they pick another venue",
    },
  },
  {
    id: "discover_badge_map",
    dailyRate: 800,
    iconName: "map",
    title: {
      hy: "Discover վերևի դիրք և քարտեզի ոսկե պին",
      ru: "Топ каталога Discover и золотая метка на карте",
      en: "Discover top rank & gold map marker",
    },
    locationHint: {
      hy: "Կատալոգ և քարտեզ • /discover",
      ru: "Каталог и карта • /discover",
      en: "Catalog & map • /discover",
    },
    desc: {
      hy: "Քաղաքով կամ թաղամասով որոնելիս բարձրանում եք առաջին շարքեր և քարտեզում առանձնանում ոսկե աստղով։",
      ru: "Поднимает карточку наверх при поиске и заменяет обычный пин на золотую звезду.",
      en: "Lifts your listing to top search rows and highlights your location with a gold star pin.",
    },
    valueNote: {
      hy: "Հասնում է նրանց, ովքեր հենց հիմա տեղ են փնտրում ձեր թաղամասում",
      ru: "Показывается тем, кто прямо сейчас ищет место рядом на карте",
      en: "Reaches guests actively searching nearby on the map right now",
    },
  },
  {
    id: "nearby_map_slider",
    dailyRate: 750,
    iconName: "radar",
    title: {
      hy: "Քարտեզի «Մոտակայքում» սլայդերի առաջին շարք",
      ru: "Первые места в слайдере «Рядом» на карте",
      en: "Top spot in map Nearby Places slider",
    },
    locationHint: {
      hy: "Քարտեզ • «Մոտակայքում» ներքևի քարտերի շարք",
      ru: "Карта • Нижняя лента заведений рядом",
      en: "Map • Bottom Nearby Places card slider",
    },
    desc: {
      hy: "Երբ հաճախորդը քարտեզի վրա որոնում է մոտակա վայրերը, ձեր բիզնեսի քարտը ցուցադրվում է ներքևի սլայդերի առաջին տեղում՝ անկախ հեռավորությունից։",
      ru: "При поиске заведений рядом на карте ваша карточка показывается самой первой в нижней ленте независимо от расстояния.",
      en: "When visitors search nearby places on the map, your business card appears first in the bottom slider regardless of distance.",
    },
    valueNote: {
      hy: "Ձեզ են տեսնում ամենաառաջինը հենց այն պահին, երբ հարևանությամբ տեղ են փնտրում",
      ru: "Вы оказываетесь на первом экране, когда гости ищут заведение поблизости",
      en: "Puts your card first right when nearby visitors open the map slider",
    },
  },
  {
    id: "menu_dish_ad",
    dailyRate: 950,
    iconName: "utensils",
    title: {
      hy: "Ուտեստների հատուկ առաջարկ և հատուկ գին",
      ru: "Спецпредложения блюд и особая цена",
      en: "Dish special offers & special pricing",
    },
    locationHint: {
      hy: "Գլխավոր էջի մենյու + /menus + Բիզնեսի էջ",
      ru: "Меню на главной + /menus + Профиль заведения",
      en: "Homepage spotlight + /menus + Venue menu",
    },
    desc: {
      hy: "Նշված ուտեստները հանդես են գալիս «Հատուկ առաջարկ» տարբերանշանով և ձեր նշած հատուկ գնով՝ հայտնվելով գլխավոր ցուցափեղկում և կատալոգի վերևում։",
      ru: "Выбранные блюда выделяются бейджем «Спецпредложение» и особой ценой в промо-блоке и каталоге.",
      en: "Highlights selected dishes with a Special Offer badge and custom offer price across homepage and /menus.",
    },
    valueNote: {
      hy: "Առանց ուտեստ նշելու՝ տարբերանշան մենյուների ցուցակում • Ամեն ուտեստը՝ +100 ֏/օր (3-րդից՝ +50 ֏/օր)",
      ru: "Без выбора блюда — бейдж заведения в каталоге меню • Каждое блюдо: +100 ֏/дн (с 3-го: +50 ֏/дн)",
      en: "With no dish picked: business badge only in Menus • Each special dish: +100 AMD/day (3rd+: +50)",
    },
  },
];

const QUICK_DURATION_PRESETS = [7, 14, 30, 45];

interface PricingBreakdown {
  count: number;
  dailyBaseSum: number;
  grossTotal: number;
  durationDiscountRate: number;
  comboDiscountRate: number;
  finalTotal: number;
  effectiveDaily: number;
  totalSavings: number;
}

function AnimatedNumber({
  value,
  duration = 260,
  prefix = "",
  suffix = "",
}: {
  value: number;
  duration?: number;
  prefix?: string;
  suffix?: string;
}) {
  const [display, setDisplay] = useState<number>(value);
  const displayRef = useRef<number>(value);

  useEffect(() => {
    const startVal = displayRef.current;
    if (startVal === value) return;

    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      displayRef.current = value;
      setDisplay(value);
      return;
    }

    let rafId = 0;
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = Math.round(startVal + (value - startVal) * eased);
      if (displayRef.current !== next) {
        displayRef.current = next;
        setDisplay(next);
      }
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        displayRef.current = value;
        setDisplay(value);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value, duration]);

  return (
    <span className="tabular-nums">
      {prefix}
      {display.toLocaleString()}
      {suffix}
    </span>
  );
}

function getDurationDiscountRate(days: number): number {
  if (days >= 30) return 0.3;
  if (days >= 14) return 0.2;
  if (days >= 7) return 0.1;
  return 0;
}

function getComboDiscountRate(count: number): number {
  if (count >= 6) return 0.3;
  if (count === 5) return 0.25;
  if (count === 4) return 0.2;
  if (count === 3) return 0.15;
  if (count === 2) return 0.1;
  return 0;
}

/**
 * Tiered daily surcharge for Special Offer dishes/sets inside Menu Dish Ad:
 * 0 picked = +0 (business card badge only in Menus list);
 * 1st-2nd dishes add +100 AMD/day each; 3rd+ dishes discount to +50 AMD/day each.
 */
function getExtraSpecialOfferDailyCost(offerCount: number): number {
  if (offerCount <= 0) return 0;
  const fullPriceItems = Math.min(2, offerCount);
  const discountedItems = Math.max(0, offerCount - 2);
  return fullPriceItems * 100 + discountedItems * 50;
}

function getNextOfferIncrementRate(currentCount: number): number {
  return currentCount < 2 ? 100 : 50;
}

function computeSuggestedOfferPrice(originalPrice: number): number {
  if (!originalPrice || originalPrice <= 0) return 0;
  const discounted = Math.round((originalPrice * 0.85) / 50) * 50;
  return discounted > 0 && discounted < originalPrice ? discounted : Math.max(100, originalPrice - 100);
}

function calculateCampaignPricing(
  selectedIds: PlacementId[],
  days: number,
  specialOfferCount = 1
): PricingBreakdown {
  const safeDays = Math.max(3, Math.min(60, Math.round(days)));
  const selectedConfigs = AD_PLACEMENTS.filter((p) => selectedIds.includes(p.id));
  const count = selectedConfigs.length;
  const extraDishCost = selectedIds.includes("menu_dish_ad")
    ? getExtraSpecialOfferDailyCost(specialOfferCount)
    : 0;
  const dailyBaseSum =
    selectedConfigs.reduce((sum, item) => sum + item.dailyRate, 0) + extraDishCost;
  const grossTotal = dailyBaseSum * safeDays;
  const durationDiscountRate = getDurationDiscountRate(safeDays);
  const comboDiscountRate = getComboDiscountRate(count);

  if (count === 0) {
    return {
      count: 0,
      dailyBaseSum: 0,
      grossTotal: 0,
      durationDiscountRate,
      comboDiscountRate: 0,
      finalTotal: 0,
      effectiveDaily: 0,
      totalSavings: 0,
    };
  }

  const netMultiplier = (1 - durationDiscountRate) * (1 - comboDiscountRate);
  const finalTotal = Math.max(500, Math.round((grossTotal * netMultiplier) / 50) * 50);
  const effectiveDaily = Math.round(finalTotal / safeDays);
  const totalSavings = Math.max(0, grossTotal - finalTotal);

  return {
    count,
    dailyBaseSum,
    grossTotal,
    durationDiscountRate,
    comboDiscountRate,
    finalTotal,
    effectiveDaily,
    totalSavings,
  };
}

interface PairingSuggestion {
  recommendedId: PlacementId;
  headline: { hy: string; ru: string; en: string };
  reason: { hy: string; ru: string; en: string };
  marginalTotal: number;
  marginalPerDay: number;
}

function getSmartRecommendation(
  selectedIds: PlacementId[],
  days: number,
  specialOfferCount = 1
): PairingSuggestion | null {
  if (selectedIds.length >= AD_PLACEMENTS.length) return null;

  const has = (id: PlacementId) => selectedIds.includes(id);
  const basePricing = calculateCampaignPricing(selectedIds, days, specialOfferCount);

  let recommendedId: PlacementId = "menu_dish_ad";
  let headline = {
    hy: "Ավելացրեք «Մենյուի և ուտեստի ցուցադրումը»",
    ru: "Добавьте продвижение блюда и меню",
    en: "Add menu & dish spotlight",
  };
  let reason = {
    hy: "Երբ այցելուն քարտեզով կամ գլխավոր էջից գտնում է ձեզ, որոշումը կայացնում է կոնկրետ ուտեստի լուսանկարն ու գինը տեսնելուց հետո։",
    ru: "Когда гость находит вас, решающим фактором часто становится фото конкретного блюда и его цена.",
    en: "Once guests notice your venue, seeing an actual dish photo with price converts browsing into a visit.",
  };

  if (selectedIds.length === 0) {
    recommendedId = "discover_badge_map";
    headline = {
      hy: "Փորձնական մեկնարկի համար հարմար է սկսել Discover-ից և քարտեզից",
      ru: "Для первого запуска лучше всего начать с каталога и карты",
      en: "Good starting point: Discover & map placement",
    };
    reason = {
      hy: "Կատալոգում և քարտեզի վրա մտնում են այն օգտատերերը, ովքեր արդեն փնտրում են տեղ այս պահին՝ առանց ավելորդ բյուջե ծախսելու։",
      ru: "Сюда заходят люди, которые уже выбирают место по району и карте, поэтому вы платите только за целевое внимание.",
      en: "Visitors here are already filtering by area and open hours, making it a focused first test.",
    };
  } else if (selectedIds.length === AD_PLACEMENTS.length - 1) {
    const missing = AD_PLACEMENTS.find((p) => !has(p.id))!;
    recommendedId = missing.id;
    headline = {
      hy: `Մնաց 1 հատված՝ «${missing.title.hy}» (-30% կոմբո զեղչով)`,
      ru: `Остался 1 блок — «${missing.title.ru}» (скидка -30% на всё)`,
      en: `1 placement left: ${missing.title.en} (-30% full combo)`,
    };
    reason = {
      hy: "Վերջին հատվածը միացնելիս ամբողջ արշավի կոմբո զեղչը -25%-ից բարձրանում է -30%-ի, ինչի արդյունքում ավելացված տեղադրումը նստում է շատ ավելի մատչելի։",
      ru: "Добавление последнего блока повышает комбо-скидку с -25% до -30%, значительно снижая цену всего набора.",
      en: "Adding the final placement lifts your bundle discount from -25% to -30% across the campaign.",
    };
  } else if (has("discover_badge_map") && !has("nearby_map_slider")) {
    recommendedId = "nearby_map_slider";
    headline = {
      hy: "Ամրացրեք առաջին դիրքը նաև քարտեզի «Մոտակայքում» սլայդերում",
      ru: "Закрепите первое место и в слайдере «Рядом» на карте",
      en: "Pair gold map pin with #1 in Nearby slider",
    };
    reason = {
      hy: "Ոսկե պինը գրավում է քարտեզի վրա, իսկ մոտակա որոնում բացող օգտատերը միանգամից տեսնում է ձեր քարտը ներքևի սլայդերի ամենասկզբում։",
      ru: "Золотая метка выделяет вас на карте, а при поиске заведений поблизости ваша карточка сразу открывается первой в нижней ленте.",
      en: "Your gold pin stands out on the map while the bottom radar slider shows your card first to nearby guests.",
    };
  } else if (has("menu_dish_ad") && !has("menu_showcase_logo")) {
    recommendedId = "menu_showcase_logo";
    headline = {
      hy: "Հատուկ առաջարկների հետ ավելացրեք լոգոն «Մենյու և առաջարկներ» բաժնում",
      ru: "К спецпредложениям добавьте логотип с бейджем в разделе меню",
      en: "Pair special dishes with Recommended Menus top logo",
    };
    reason = {
      hy: "Հաճախորդը նախ տեսնում է ձեր լոգոն և տարբերանշանը մենյուների առաջին շարքում, ապա անցնում ուտեստների հատուկ գներին։",
      ru: "Гости сразу видят ваш логотип с бейджем на первых позициях меню и переходят к вашим спецценам.",
      en: "Guests see your branded logo badge first when browsing menus, driving clicks straight into your special offers.",
    };
  } else if (has("premium_logo_slider") && !has("recommended_restaurant")) {
    recommendedId = "recommended_restaurant";
    headline = {
      hy: "Լոգոների սլայդերի հետ առաջարկում ենք «Առաջարկվող բիզնեսները»",
      ru: "К ленте логотипов рекомендуем «Рекомендуемые заведения»",
      en: "Pair logo strip with Featured businesses",
    };
    reason = {
      hy: "Լոգոների սլայդերը ծանոթացնում է բրենդին վերևում, իսկ քիչ ներքև՝ «Առաջարկվող» ցանկում լուսանկարներով և գնահատականով երևալը ձևավորում է վստահություն (կրկնակի հպում)։",
      ru: "Лента логотипов даёт первое касание, а полноценная карточка с рейтингом ниже в «Рекомендуемых» закрепляет доверие.",
      en: "The marquee introduces your logo; seeing your full card with rating right below reinforces trust.",
    };
  } else if (has("discover_badge_map") && !has("menu_dish_ad")) {
    recommendedId = "menu_dish_ad";
    headline = {
      hy: "Քարտեզի ոսկե պինի հետ առաջարկում ենք նաև մենյուի ուտեստը",
      ru: "К метке на карте рекомендуем добавить блюдо из меню",
      en: "Pair map pin with menu dish spotlight",
    };
    reason = {
      hy: "Ոսկե պինը ուշադրություն է գրավում քարտեզի վրա, բայց ուտեստի ախորժելի լուսանկարը օգնում է հաճախորդին արագ ընտրել հենց ձեր վայրը։",
      ru: "Золотая метка выделяет точку на карте, а фото блюда с ценой помогает быстрее принять решение зайти именно к вам.",
      en: "The gold marker draws map attention while an appetizing dish photo helps close the choice.",
    };
  } else if (has("menu_dish_ad") && !has("discover_badge_map")) {
    recommendedId = "discover_badge_map";
    headline = {
      hy: "Ուտեստի գովազդի հետ առաջարկում ենք քարտեզի ոսկե պինը",
      ru: "К рекламе блюда рекомендуем золотую метку в Discover",
      en: "Pair dish spotlight with Discover & map pin",
    };
    reason = {
      hy: "Երբ այցելուն հավանում է ձեր ուտեստը, հաճախ բացում է քարտեզը՝ հեռավորությունը ստուգելու համար։ Ոսկե պինը թույլ է տալիս միանգամից նկատել ձեզ հարևանների մեջ։",
      ru: "Заинтересовавшись блюдом, гости проверяют расположение на карте. Золотая метка не даст потеряться среди соседних заведений.",
      en: "Guests drawn by a dish check distance next — a gold map pin keeps you visible among neighbors.",
    };
  } else if (has("recommended_restaurant") && !has("discover_badge_map")) {
    recommendedId = "discover_badge_map";
    headline = {
      hy: "«Առաջարկվող» բաժնի հետ առաջարկում ենք նաև Discover վերևի դիրքը",
      ru: "К разделу «Рекомендуемые» добавьте топ каталога Discover",
      en: "Pair Featured carousel with Discover top rank",
    };
    reason = {
      hy: "Գլխավոր էջից հետո այցելուների մի մասը գնում է կատալոգ՝ ըստ տարածքի կամ աշխատանքային ժամերի ֆիլտրելու։ Երկուսն իրար հետ ծածկում են ամբողջ ճանապարհը։",
      ru: "После главной многие переходят в каталог фильтровать по району и графику. Связка удерживает вас на первых строчках на обоих этапах.",
      en: "After the homepage, many users filter inside Discover — this keeps you visible at both steps.",
    };
  } else if (!has("premium_logo_slider")) {
    recommendedId = "premium_logo_slider";
    headline = {
      hy: "Կարող եք ավելացնել նաև «Լոգոների սլայդերը»",
      ru: "Можно дополнить «Лентой логотипов»",
      en: "Optionally add homepage logo strip",
    };
    reason = {
      hy: "Կոմբո զեղչի հաշվին վերին լոգոների շարքում հայտնվելը արժենում է շատ ավելի մատչելի՝ ամրապնդելով բրենդի ճանաչելիությունը։",
      ru: "За счёт комбо-скидки добавление логотипа в верхнюю ленту обходится значительно дешевле и усиливает запоминаемость.",
      en: "Combo savings reduce the incremental daily rate while adding top-of-page brand visibility.",
    };
  }

  const nextPricing = calculateCampaignPricing(
    [...selectedIds, recommendedId],
    days,
    specialOfferCount
  );
  const marginalTotal = Math.max(0, nextPricing.finalTotal - basePricing.finalTotal);
  const marginalPerDay = Math.max(1, Math.round(marginalTotal / Math.max(3, days)));

  return {
    recommendedId,
    headline,
    reason,
    marginalTotal,
    marginalPerDay,
  };
}

export default function DashboardAdsPage() {
  const { currentUser } = useAuth();
  const { locale } = useI18n();
  const langKey = locale === "hy" ? "hy" : locale === "ru" ? "ru" : "en";

  const [business, setBusiness] = useState<any>(null);
  const [packagesList, setPackagesList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedIds, setSelectedIds] = useState<PlacementId[]>([]);
  const [durationDays, setDurationDays] = useState<number>(14);
  const [selectedOffers, setSelectedOffers] = useState<SelectedSpecialOffer[]>([]);
  const [adTagline, setAdTagline] = useState("");

  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [cardNumber, setCardNumber] = useState("");
  const [expiry, setExpiry] = useState("");
  const [cvc, setCvc] = useState("");
  const [cardName, setCardName] = useState("");
  const [paying, setPaying] = useState(false);
  const [paySuccess, setPaySuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [nowTs, setNowTs] = useState<number>(() => Date.now());
  const [editingPromoTarget, setEditingPromoTarget] = useState<{
    promo: any;
    reactivate?: boolean;
  } | null>(null);
  const configuratorRef = useRef<HTMLElement>(null);

  const loadBusiness = async () => {
    setLoading(true);
    try {
      if (!currentUser) {
        setLoading(false);
        return;
      }
      const res = await api.get("/businesses/me/all");
      if (res.data?.success && res.data.data?.length > 0) {
        const bId = res.data.data[0]._id;
        const [fullRes, pkgRes] = await Promise.all([
          api.get(`/businesses/${bId}`),
          api.get(`/offers/business/${bId}`).catch(() => ({ data: { data: [] } })),
        ]);
        setBusiness(fullRes.data?.data || res.data.data[0]);
        setPackagesList(Array.isArray(pkgRes.data?.data) ? pkgRes.data.data : []);
      } else {
        setBusiness(null);
        setPackagesList([]);
      }
    } catch (err: any) {
      if (err?.response?.status !== 404 && err?.response?.status !== 401) {
        console.warn("Failed to load business for ads:", err?.message || err);
      }
      setBusiness(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBusiness();
  }, [currentUser]);

  // Automatically sync & deactivate promotions in real time as soon as expiresAt passes
  useEffect(() => {
    const promos = Array.isArray(business?.promotions) ? business.promotions : [];
    const nowMs = Date.now();
    setNowTs(nowMs);

    const upcomingExpiries = promos
      .filter((p: any) => p?.active && p?.expiresAt)
      .map((p: any) => new Date(p.expiresAt).getTime())
      .filter((ms: number) => ms > nowMs);

    const refreshInterval = setInterval(() => {
      setNowTs(Date.now());
    }, 60_000);

    let expiryTimeout: ReturnType<typeof setTimeout> | null = null;
    if (upcomingExpiries.length > 0) {
      const nextExpiryMs = Math.min(...upcomingExpiries);
      const delayMs = nextExpiryMs - nowMs + 400;
      if (delayMs > 0 && delayMs <= 86_400_000) {
        expiryTimeout = setTimeout(() => {
          setNowTs(Date.now());
          void loadBusiness();
        }, delayMs);
      }
    }

    return () => {
      clearInterval(refreshInterval);
      if (expiryTimeout) clearTimeout(expiryTimeout);
    };
  }, [business?.promotions]);

  const catalogOptions: CatalogItemOption[] = useMemo(
    () => [
      ...((business?.menu || []).map((m: any, i: number) => ({
        key: `dish:${m._id || i}`,
        id: String(m._id || `dish-${i}`),
        type: "dish" as const,
        name: m.name,
        price: Number(m.price) || 0,
        weight: m.weight || "",
        category: m.category || "",
        ingredients: m.ingredients || "",
        description: m.description || "",
        image: m.image || "",
      })) || []),
      ...((business?.sets || []).map((s: any, i: number) => ({
        key: `set:${s._id || i}`,
        id: String(s._id || `set-${i}`),
        type: "set" as const,
        name: s.name,
        price: Number(s.price) || 0,
        weight: s.weight || "",
        category: s.pax ? `${s.pax} pax` : "Set",
        ingredients: s.ingredients || "",
        description: s.description || "",
        image: s.image || "",
      })) || []),
      ...(packagesList.map((p: any, i: number) => {
        const isPerPerson =
          p.pricingMode === "per_person" ||
          (p.pricingMode !== "flat_package" && (Number(p.pricePerPerson) || 0) > 0);
        const unitPrice = isPerPerson ? Number(p.pricePerPerson) || 0 : Number(p.price) || 0;
        const guestRange = isPerPerson
          ? `${p.minGuests || p.pax || 10}–${p.maxGuests || 200}`
          : `${p.pax || 1}`;
        return {
          key: `package:${p._id || i}`,
          id: String(p._id || `package-${i}`),
          type: "package" as const,
          name: p.packageName,
          price: unitPrice,
          weight: `${guestRange} ${locale === "hy" ? "անձ" : locale === "ru" ? "гостей" : "guests"}`,
          category: isPerPerson
            ? locale === "hy" ? "Աթոռավճարով փաթեթ" : locale === "ru" ? "Пакет за гостя" : "Per-Seat Package"
            : locale === "hy" ? "Միջոցառման փաթեթ" : "Event Package",
          ingredients: Array.isArray(p.dishes) ? p.dishes.slice(0, 4).join(", ") : "",
          description: p.description || "",
          image: p.image || "",
          isPerPerson,
        };
      })),
    ],
    [business?.menu, business?.sets, packagesList, locale]
  );

  const deepLinkAppliedRef = useRef<string | null>(null);
  useEffect(() => {
    if (typeof window === "undefined" || catalogOptions.length === 0) return;
    const params = new URLSearchParams(window.location.search);
    const pkgId = params.get("promotePackage");
    if (!pkgId || deepLinkAppliedRef.current === pkgId) return;
    const matchedPkg = catalogOptions.find((opt) => opt.type === "package" && opt.id === pkgId);
    if (!matchedPkg) return;
    deepLinkAppliedRef.current = pkgId;
    setSelectedIds((prev) => (prev.includes("menu_dish_ad") ? prev : [...prev, "menu_dish_ad"]));
    setSelectedOffers((prev) => {
      if (prev.some((o) => o.key === matchedPkg.key)) return prev;
      return [
        ...prev,
        {
          key: matchedPkg.key,
          id: matchedPkg.id,
          type: matchedPkg.type,
          name: matchedPkg.name,
          originalPrice: matchedPkg.price,
          specialPrice: "",
          tagline:
            locale === "hy"
              ? "Հատուկ առաջարկվող միջոցառման փաթեթ"
              : locale === "ru"
                ? "Специальный банкетный пакет"
                : "Featured event package",
          weight: matchedPkg.weight,
          category: matchedPkg.category,
          ingredients: matchedPkg.ingredients || matchedPkg.description,
          image: matchedPkg.image,
          isPerPerson: matchedPkg.isPerPerson,
        },
      ];
    });
    setTimeout(() => {
      configuratorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 150);
  }, [catalogOptions, locale]);

  const defaultOfferTagline =
    locale === "hy"
      ? "Հատուկ առաջարկ մեր մենյուից"
      : locale === "ru"
        ? "Спецпредложение из меню"
        : "Special menu offer";

  useEffect(() => {
    if (!adTagline) {
      setAdTagline(defaultOfferTagline);
    }
  }, [adTagline, defaultOfferTagline]);

  const maxMenuOffersLimit =
    typeof business?.adLimits?.maxMenuSpecialOffers === "number" &&
      business.adLimits.maxMenuSpecialOffers > 0
      ? business.adLimits.maxMenuSpecialOffers
      : null;

  const toggleSpecialOfferDish = (opt: CatalogItemOption) => {
    setSelectedOffers((prev) => {
      const exists = prev.some((item) => item.key === opt.key);
      if (exists) {
        setErrorMsg(null);
        return prev.filter((item) => item.key !== opt.key);
      }
      if (maxMenuOffersLimit && prev.length >= maxMenuOffersLimit) {
        setErrorMsg(
          locale === "hy"
            ? `Ձեր սակագնով կարող եք ավելացնել առավելագույնը ${maxMenuOffersLimit} հատուկ առաջարկ։`
            : `Your account limit is up to ${maxMenuOffersLimit} menu special offers.`
        );
        return prev;
      }
      setErrorMsg(null);
      return [
        ...prev,
        {
          key: opt.key,
          id: opt.id,
          type: opt.type,
          name: opt.name,
          originalPrice: opt.price,
          specialPrice:
            opt.type === "package"
              ? ""
              : opt.price > 0
                ? String(computeSuggestedOfferPrice(opt.price))
                : "",
          tagline:
            opt.type === "package"
              ? locale === "hy"
                ? "Աթոռավճարով միջոցառման փաթեթ"
                : locale === "ru"
                  ? "Банкетный пакет с оплатой за гостя"
                  : "Per-seat event package"
              : defaultOfferTagline,
          weight: opt.weight,
          category: opt.category,
          ingredients: opt.ingredients || opt.description,
          image: opt.image,
          isPerPerson: opt.isPerPerson,
        },
      ];
    });
  };

  const updateSelectedOfferField = (
    key: string,
    field: "specialPrice" | "tagline",
    value: string
  ) => {
    setSelectedOffers((prev) =>
      prev.map((item) => (item.key === key ? { ...item, [field]: value } : item))
    );
  };

  const togglePlacement = (id: PlacementId) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const extraSpecialOfferDaily = selectedIds.includes("menu_dish_ad")
    ? getExtraSpecialOfferDailyCost(selectedOffers.length)
    : 0;

  const pricing = useMemo(
    () => calculateCampaignPricing(selectedIds, durationDays, selectedOffers.length),
    [selectedIds, durationDays, selectedOffers.length]
  );

  const smartSuggestion = useMemo(
    () => getSmartRecommendation(selectedIds, durationDays, selectedOffers.length),
    [selectedIds, durationDays, selectedOffers.length]
  );

  const endDateLabel = useMemo(() => {
    const end = new Date();
    end.setDate(end.getDate() + durationDays);
    return end.toLocaleDateString();
  }, [durationDays]);

  const openCheckout = () => {
    if (selectedIds.length === 0) return;
    setErrorMsg(null);
    setPaySuccess(false);
    setIsCheckoutOpen(true);
  };

  const handleActivateAd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business?._id || selectedIds.length === 0) return;
    setPaying(true);
    setErrorMsg(null);

    const chosenConfigs = AD_PLACEMENTS.filter((p) => selectedIds.includes(p.id));
    const effectiveRates = chosenConfigs.map((cfg) => ({
      cfg,
      dailyRate:
        cfg.id === "menu_dish_ad"
          ? cfg.dailyRate + getExtraSpecialOfferDailyCost(selectedOffers.length)
          : cfg.dailyRate,
    }));
    const totalBaseDaily = effectiveRates.reduce((s, r) => s + r.dailyRate, 0) || 1;

    let remainingTotal = pricing.finalTotal;
    const payloadItems: any[] = [];

    effectiveRates.forEach(({ cfg, dailyRate }, idx) => {
      const share =
        idx === effectiveRates.length - 1
          ? remainingTotal
          : Math.round((pricing.finalTotal * dailyRate) / totalBaseDaily / 50) * 50;
      remainingTotal -= share;

      if (cfg.id === "menu_dish_ad" && selectedOffers.length > 0) {
        const perItemShare = Math.max(0, Math.round(share / selectedOffers.length));
        selectedOffers.forEach((offer, oIdx) => {
          const parsedSpecial = Number(offer.specialPrice);
          const validSpecial =
            Number.isFinite(parsedSpecial) && parsedSpecial > 0 ? parsedSpecial : undefined;
          payloadItems.push({
            type: "menu_dish_ad",
            title: cfg.title[langKey],
            targetItemId: offer.id,
            targetItemName: offer.name,
            targetItemImage: offer.image || business.logo || "",
            originalPrice: offer.originalPrice,
            specialPrice: validSpecial,
            targetItemPrice: validSpecial ?? offer.originalPrice,
            targetItemType: offer.type,
            badgeLabel:
              offer.type === "package"
                ? locale === "hy"
                  ? "Աթոռավճարով փաթեթ"
                  : locale === "ru"
                    ? "Пакет за гостя"
                    : "Seat Package"
                : locale === "hy"
                  ? "Հատուկ առաջարկ"
                  : locale === "ru"
                    ? "Спецпредложение"
                    : "Special Offer",
            tagline: offer.tagline.trim() || adTagline.trim(),
            durationDays,
            pricePaid:
              oIdx === selectedOffers.length - 1
                ? Math.max(0, share - perItemShare * (selectedOffers.length - 1))
                : perItemShare,
          });
        });
      } else {
        payloadItems.push({
          type: cfg.id,
          title: cfg.title[langKey],
          targetItemName: business.name,
          targetItemImage: business.logo || "",
          targetItemType: "business",
          badgeLabel:
            cfg.id === "menu_dish_ad"
              ? locale === "hy"
                ? "Առաջարկվող"
                : locale === "ru"
                  ? "Рекомендуем"
                  : "Featured"
              : undefined,
          tagline: undefined,
          durationDays,
          pricePaid: Math.max(0, share),
        });
      }
    });

    try {
      await api.post(`/businesses/${business._id}/promotions`, {
        items: payloadItems,
        durationDays,
      });

      setPaySuccess(true);
      setSelectedIds([]);
      setSelectedOffers([]);
      await loadBusiness();
      setTimeout(() => {
        setIsCheckoutOpen(false);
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
      await api.delete(`/businesses/${business._id}/promotions/${promoId}`);
      await loadBusiness();
    } catch (err: any) {
      console.warn("Failed to cancel promotion:", err?.message || err);
    }
  };

  const handleDismissExpired = async (promoId: string) => {
    if (!business?._id) return;
    try {
      const res = await api.patch(`/businesses/${business._id}/promotions/${promoId}/dismiss`);
      if (res.data?.success && res.data?.data) {
        setBusiness(res.data.data);
      } else {
        await loadBusiness();
      }
    } catch (err: any) {
      console.warn("Failed to dismiss expired promotion:", err?.message || err);
    }
  };

  const handleReactivateExpired = (promo: any) => {
    const placementId = promo?.type as PlacementId;
    if (AD_PLACEMENTS.some((cfg) => cfg.id === placementId)) {
      setSelectedIds((prev) => (prev.includes(placementId) ? prev : [...prev, placementId]));
    }
    if (placementId === "menu_dish_ad" && (promo?.targetItemId || promo?.targetItemName)) {
      const matchedOpt = catalogOptions.find(
        (opt) =>
          (promo.targetItemId && opt.id === String(promo.targetItemId)) ||
          (promo.targetItemName && opt.name === promo.targetItemName)
      );
      if (matchedOpt) {
        setSelectedOffers((prev) => {
          if (prev.some((o) => o.key === matchedOpt.key)) return prev;
          return [
            ...prev,
            {
              key: matchedOpt.key,
              id: matchedOpt.id,
              type: matchedOpt.type,
              name: matchedOpt.name,
              originalPrice: matchedOpt.price,
              specialPrice:
                promo.specialPrice && Number(promo.specialPrice) > 0
                  ? String(promo.specialPrice)
                  : matchedOpt.type === "package"
                    ? ""
                    : matchedOpt.price > 0
                      ? String(computeSuggestedOfferPrice(matchedOpt.price))
                      : "",
              tagline: promo.tagline || defaultOfferTagline,
              weight: matchedOpt.weight,
              category: matchedOpt.category,
              ingredients: matchedOpt.ingredients || matchedOpt.description,
              image: matchedOpt.image,
              isPerPerson: matchedOpt.isPerPerson,
            },
          ];
        });
      }
    }
    configuratorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-7 w-7 animate-spin text-emerald-600" />
      </div>
    );
  }

  if (!business) {
    return (
      <div className="max-w-xl mx-auto mt-10 p-8 text-center bg-[hsl(var(--card))] border border-[hsl(var(--border))] rounded-2xl">
        <p className="text-sm text-[hsl(var(--muted-foreground))]">
          {locale === "hy"
            ? "Գովազդներ միացնելու համար նախ ստեղծեք ձեր բիզնես էջը:"
            : locale === "ru"
              ? "Для запуска рекламы сначала создайте профиль заведения."
              : "Please create your business profile first before launching promotions."}
        </p>
        <Link
          href="/dashboard/profile"
          className="btn-primary mt-4 px-5 py-2.5 rounded-xl inline-block text-sm font-semibold"
        >
          {locale === "hy" ? "Ստեղծել բիզնես էջ" : locale === "ru" ? "Перейти к профилю" : "Go to Profile"}
        </Link>
      </div>
    );
  }

  const now = new Date(nowTs);
  const allPromotions = Array.isArray(business.promotions) ? business.promotions : [];
  const activePromos = allPromotions.filter(
    (p: any) => p.active && (!p.expiresAt || new Date(p.expiresAt).getTime() > nowTs)
  );
  const expiredPromos = allPromotions
    .filter(
      (p: any) =>
        !p.dismissedNotice &&
        (p.status === "expired" ||
          (!p.active && p.expiredAt) ||
          (p.active && p.expiresAt && new Date(p.expiresAt).getTime() <= nowTs))
    )
    .sort(
      (a: any, b: any) =>
        new Date(b.expiredAt || b.expiresAt || 0).getTime() -
        new Date(a.expiredAt || a.expiresAt || 0).getTime()
    );

  const formatRemainingLabel = (expiresAt?: string) =>
    formatRemainingDuration(
      expiresAt,
      locale === "hy" || locale === "ru" ? locale : "en",
      nowTs
    );
  const activeTypeSet = new Set<string>(activePromos.map((p: any) => p.type));
  if (
    business.premiumSlider?.active &&
    (!business.premiumSlider.expiresAt || new Date(business.premiumSlider.expiresAt) > now)
  ) {
    activeTypeSet.add("premium_logo_slider");
  }
  if (
    business.featuredSlider?.active &&
    (!business.featuredSlider.expiresAt || new Date(business.featuredSlider.expiresAt) > now)
  ) {
    activeTypeSet.add("recommended_restaurant");
  }
  if (
    business.menuShowcase?.active &&
    (!business.menuShowcase.expiresAt || new Date(business.menuShowcase.expiresAt) > now)
  ) {
    activeTypeSet.add("menu_showcase_logo");
  }
  if (
    business.discoverBoost?.active &&
    (!business.discoverBoost.expiresAt || new Date(business.discoverBoost.expiresAt) > now)
  ) {
    activeTypeSet.add("discover_badge_map");
  }
  if (
    business.nearbySliderBoost?.active &&
    (!business.nearbySliderBoost.expiresAt || new Date(business.nearbySliderBoost.expiresAt) > now)
  ) {
    activeTypeSet.add("nearby_map_slider");
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-14">
      {/* Clean Editorial Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[hsl(var(--border))]">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight">
            {locale === "hy"
              ? "Գովազդ և առաջխաղացում"
              : locale === "ru"
                ? "Реклама и продвижение"
                : "Promotions & visibility"}
          </h1>
          <p className="text-sm text-[hsl(var(--muted-foreground))]">
            {locale === "hy"
              ? "Նշեք կայքի այն հատվածները, որտեղ ուզում եք երևալ, և ընտրեք օրերի քանակը։"
              : locale === "ru"
                ? "Выберите нужные позиции на сайте и укажите срок показа."
                : "Select the site placements you want and set your campaign duration."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--card))] text-xs font-medium w-fit">
            <span
              className={`w-2 h-2 rounded-full ${activePromos.length > 0 ? "bg-emerald-500" : "bg-[hsl(var(--muted-foreground))]/40"
                }`}
            />
            <span className="text-[hsl(var(--muted-foreground))]">
              {locale === "hy" ? "Ակտիվ՝" : locale === "ru" ? "Активно:" : "Active:"}
            </span>
            <span className="font-bold tabular-nums">{activePromos.length}</span>
          </div>
          {expiredPromos.length > 0 && (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-red-500/25 bg-red-500/10 text-xs font-medium text-red-600 dark:text-red-400 w-fit">
              <span className="w-2 h-2 rounded-full bg-red-500" />
              <span>
                {locale === "hy" ? "Ավարտված՝" : locale === "ru" ? "Истекло:" : "Expired:"}
              </span>
              <span className="font-bold tabular-nums">{expiredPromos.length}</span>
            </div>
          )}
        </div>
      </div>

      {/* Active & Expired Campaigns */}
      {(activePromos.length > 0 || expiredPromos.length > 0) && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[hsl(var(--foreground))]">
              {activePromos.length > 0 && expiredPromos.length > 0
                ? locale === "hy"
                  ? "Գովազդային տեղադրումներ (Ակտիվ և ավարտված)"
                  : locale === "ru"
                    ? "Рекламные размещения (Активные и завершённые)"
                    : "Ad placements (Active & expired)"
                : activePromos.length > 0
                  ? locale === "hy"
                    ? "Ներկայումս ակտիվ տեղադրումներ"
                    : locale === "ru"
                      ? "Активные размещения"
                      : "Active placements"
                  : locale === "hy"
                    ? "Ավարտված գովազդներ (Անջատված)"
                    : locale === "ru"
                      ? "Завершённые объявления (Отключены)"
                      : "Expired placements (Deactivated)"}
            </h2>
            {expiredPromos.length > 1 && (
              <button
                type="button"
                onClick={() => handleDismissExpired("all-expired")}
                className="text-xs font-medium text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] transition-colors cursor-pointer"
              >
                {locale === "hy"
                  ? "Մաքրել ավարտվածները"
                  : locale === "ru"
                    ? "Скрыть завершённые"
                    : "Dismiss expired"}
              </button>
            )}
          </div>

          <div className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] divide-y divide-[hsl(var(--border))] overflow-hidden">
            {activePromos.map((promo: any) => {
              const remainingLabel = formatRemainingLabel(promo.expiresAt);
              return (
                <div
                  key={promo._id}
                  className="px-4 py-3.5 flex items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold truncate flex items-center gap-2 flex-wrap">
                        <span className="truncate">{promo.title}</span>
                        {promo.badgeLabel && (
                          <span className="px-2 py-0.5 rounded-full bg-cyan-500/12 text-cyan-700 dark:text-cyan-300 text-[10px] font-bold shrink-0">
                            {promo.badgeLabel}
                          </span>
                        )}
                        {remainingLabel && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold shrink-0 tabular-nums">
                            {remainingLabel}
                          </span>
                        )}
                        {promo.specialPrice ? (
                          <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[10px] font-bold shrink-0">
                            {locale === "hy" ? "Հատուկ առաջարկ" : "Special Offer"}
                          </span>
                        ) : null}
                        {promo.grantedByAdmin ? (
                          promo.grantedByRole === "staff" ? (
                            <span className="px-2 py-0.5 rounded-full bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 border border-indigo-500/25 text-[10px] font-bold shrink-0">
                              {locale === "hy"
                                ? `Աշխատակից${promo.grantedByName ? ` · ${promo.grantedByName}` : ""}`
                                : locale === "ru"
                                  ? `Сотрудник${promo.grantedByName ? ` · ${promo.grantedByName}` : ""}`
                                  : `Staff${promo.grantedByName ? ` · ${promo.grantedByName}` : ""}`}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/35 text-[10px] font-extrabold shrink-0">
                              <Crown className="w-3 h-3 text-amber-500 shrink-0" />
                              <span>
                                {locale === "hy"
                                  ? "Հիմնական Ադմին • Անվճար"
                                  : locale === "ru"
                                    ? "Главный Админ • Бесплатно"
                                    : "Main Admin • Free"}
                              </span>
                            </span>
                          )
                        ) : null}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-[hsl(var(--muted-foreground))] mt-0.5">
                        {promo.targetItemName && promo.targetItemName !== business.name && (
                          <span className="truncate max-w-[260px]">
                            {promo.targetItemName}
                            {promo.specialPrice ? (
                              <>
                                {" · "}
                                <strong className="text-emerald-600 dark:text-emerald-400 tabular-nums">
                                  {Number(promo.specialPrice).toLocaleString()} ֏
                                </strong>
                                {promo.originalPrice && promo.originalPrice > promo.specialPrice && (
                                  <span className="ml-1 line-through opacity-60 tabular-nums">
                                    {Number(promo.originalPrice).toLocaleString()} ֏
                                  </span>
                                )}
                              </>
                            ) : null}
                            {promo.tagline ? ` — "${promo.tagline}"` : ""}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {locale === "hy" ? "Մինչև" : locale === "ru" ? "До" : "Until"}{" "}
                          {new Date(promo.expiresAt).toLocaleDateString()}
                        </span>
                        <span className="tabular-nums font-medium text-[hsl(var(--foreground))]">
                          {promo.grantedByAdmin && Number(promo.pricePaid || 0) === 0
                            ? locale === "hy"
                              ? "Անվճար"
                              : "Free"
                            : `${Number(promo.pricePaid || 0).toLocaleString()} ֏`}
                        </span>
                        <span className="inline-flex items-center gap-1 tabular-nums text-[11px]">
                          <Eye className="w-3 h-3 text-cyan-500" />
                          {Number(promo.impressions || 0).toLocaleString()}
                        </span>
                        <span className="inline-flex items-center gap-1 tabular-nums text-[11px]">
                          <MousePointerClick className="w-3 h-3 text-emerald-500" />
                          {Number(promo.clicks || 0).toLocaleString()}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setEditingPromoTarget({ promo, reactivate: false })}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--background))]/70 hover:border-emerald-500/50 text-xs font-semibold text-[hsl(var(--foreground))] hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors cursor-pointer"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">
                        {locale === "hy" ? "Կարգավորել" : locale === "ru" ? "Настроить" : "Settings"}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCancelPromotion(promo._id)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[hsl(var(--muted-foreground))] hover:text-red-600 hover:bg-red-500/10 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">
                        {locale === "hy" ? "Կանգնեցնել" : locale === "ru" ? "Остановить" : "Stop"}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}

            {expiredPromos.map((promo: any) => (
              <div
                key={`exp-${promo._id}`}
                className="px-4 py-3.5 flex items-center justify-between gap-4 bg-red-500/[0.035] dark:bg-red-500/[0.06]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-2 h-2 rounded-full bg-red-500 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate flex items-center gap-2 flex-wrap">
                      <span className="truncate text-[hsl(var(--foreground))]/85">{promo.title}</span>
                      <span className="px-2 py-0.5 rounded-full bg-red-500/12 text-red-600 dark:text-red-400 border border-red-500/20 text-[10px] font-bold shrink-0">
                        {locale === "hy"
                          ? "Ժամանակը սպառվել է · Անջատված է"
                          : locale === "ru"
                            ? "Срок истёк · Отключена"
                            : "Expired · Turned off"}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-[hsl(var(--muted-foreground))] mt-0.5">
                      {promo.targetItemName && promo.targetItemName !== business.name && (
                        <span className="truncate max-w-[260px]">{promo.targetItemName}</span>
                      )}
                      <span className="inline-flex items-center gap-1 text-red-600/90 dark:text-red-400/90 font-medium">
                        <Clock className="w-3 h-3" />
                        {locale === "hy"
                          ? `Ավարտվել է ${new Date(promo.expiresAt).toLocaleDateString()} · Ցուցադրումը դադարեցված է`
                          : locale === "ru"
                            ? `Завершена ${new Date(promo.expiresAt).toLocaleDateString()} · Показ остановлен`
                            : `Ended ${new Date(promo.expiresAt).toLocaleDateString()} · Ad stopped`}
                      </span>
                      <span className="tabular-nums font-medium text-[hsl(var(--foreground))]/80">
                        {promo.grantedByAdmin && Number(promo.pricePaid || 0) === 0
                          ? locale === "hy"
                            ? "Անվճար"
                            : "Free"
                          : `${Number(promo.pricePaid || 0).toLocaleString()} ֏`}
                      </span>
                      {(Number(promo.impressions || 0) > 0 || Number(promo.clicks || 0) > 0) && (
                        <span className="inline-flex items-center gap-2 tabular-nums text-[11px]">
                          <span className="inline-flex items-center gap-1">
                            <Eye className="w-3 h-3 text-cyan-500" />
                            {Number(promo.impressions || 0).toLocaleString()}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MousePointerClick className="w-3 h-3 text-emerald-500" />
                            {Number(promo.clicks || 0).toLocaleString()}
                          </span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setEditingPromoTarget({ promo, reactivate: false })}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--background))]/70 hover:border-emerald-500/50 text-xs font-semibold text-[hsl(var(--foreground))] hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">
                      {locale === "hy" ? "Կարգավորել" : locale === "ru" ? "Настроить" : "Settings"}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReactivateExpired(promo)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20 border border-emerald-500/25 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">
                      {locale === "hy" ? "Նորից միացնել" : locale === "ru" ? "Продлить" : "Renew"}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDismissExpired(promo._id)}
                    aria-label={locale === "hy" ? "Փակել ծանուցումը" : "Dismiss"}
                    title={locale === "hy" ? "Փակել ծանուցումը" : "Dismiss"}
                    className="p-1.5 rounded-lg text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] hover:bg-[hsl(var(--muted))] transition-colors cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Step 1: Duration & Schedule Bar */}
      <section ref={configuratorRef} className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono text-[hsl(var(--muted-foreground))]">01</span>
            <h2 className="text-sm font-semibold text-[hsl(var(--foreground))]">
              {locale === "hy"
                ? "Ցուցադրման տևողություն"
                : locale === "ru"
                  ? "Срок размещения"
                  : "Campaign duration"}
            </h2>
          </div>
          <span className="text-xs text-[hsl(var(--muted-foreground))] tabular-nums">
            {locale === "hy" ? "Մինչև" : locale === "ru" ? "До" : "Ends"}{" "}
            <strong className="font-medium text-[hsl(var(--foreground))]">{endDateLabel}</strong>
          </span>
        </div>

        <div className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-5">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
            <div className="md:col-span-7 space-y-3">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-xs text-[hsl(var(--muted-foreground))]">
                  {locale === "hy"
                    ? "Քանի օր ցուցադրել ընտրված հատվածները"
                    : locale === "ru"
                      ? "Выберите количество дней показа"
                      : "Choose how many days to run selected placements"}
                </span>
                <span className="text-lg font-bold tabular-nums shrink-0 text-[hsl(var(--foreground))]">
                  <AnimatedNumber value={durationDays} duration={160} />{" "}
                  <span className="text-xs font-medium text-[hsl(var(--muted-foreground))]">
                    {locale === "hy" ? "օր" : locale === "ru" ? "дней" : "days"}
                  </span>
                </span>
              </div>

              <input
                type="range"
                min={3}
                max={60}
                step={1}
                value={durationDays}
                onChange={(e) => setDurationDays(Number(e.target.value))}
                aria-label="Campaign duration in days"
                className="w-full h-1.5 rounded-full appearance-none cursor-pointer accent-emerald-600 bg-[hsl(var(--muted))]"
              />

              <div className="flex items-center justify-between text-[11px] text-[hsl(var(--muted-foreground))] tabular-nums">
                <span>3 {locale === "hy" ? "օր" : locale === "ru" ? "дн" : "d"}</span>
                <span>30 {locale === "hy" ? "օր" : locale === "ru" ? "дн" : "d"}</span>
                <span>60 {locale === "hy" ? "օր" : locale === "ru" ? "дн" : "d"}</span>
              </div>
            </div>

            <div className="md:col-span-5 md:border-l md:border-[hsl(var(--border))] md:pl-5 space-y-2.5">
              <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[hsl(var(--muted))]/50 border border-[hsl(var(--border))]/60">
                {QUICK_DURATION_PRESETS.map((preset) => {
                  const active = durationDays === preset;
                  const pct = Math.round(getDurationDiscountRate(preset) * 100);
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setDurationDays(preset)}
                      className={`py-1.5 px-1.5 rounded-lg text-xs transition-all cursor-pointer tabular-nums ${active
                        ? "bg-[hsl(var(--card))] text-[hsl(var(--foreground))] font-semibold shadow-sm"
                        : "text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
                        }`}
                    >
                      <div>
                        {preset}
                        {locale === "hy" ? " օր" : "d"}
                      </div>
                      {pct > 0 && (
                        <div className="text-[10px] text-emerald-600 dark:text-emerald-400">
                          -{pct}%
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between text-xs px-0.5">
                <span className="text-[hsl(var(--muted-foreground))]">
                  {locale === "hy"
                    ? "Տևողության զեղչ"
                    : locale === "ru"
                      ? "Скидка за срок"
                      : "Term discount"}
                </span>
                <span
                  className={`font-semibold tabular-nums ${pricing.durationDiscountRate > 0
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-[hsl(var(--muted-foreground))]"
                    }`}
                >
                  {pricing.durationDiscountRate > 0 ? (
                    <AnimatedNumber
                      value={Math.round(pricing.durationDiscountRate * 100)}
                      duration={220}
                      prefix="-"
                      suffix="%"
                    />
                  ) : (
                    "0%"
                  )}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Step 2 & Step 3: Placements beside Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Step 2: Stacked Placements List */}
        <section className="lg:col-span-7 xl:col-span-8 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-mono text-[hsl(var(--muted-foreground))]">02</span>
              <h2 className="text-sm font-semibold text-[hsl(var(--foreground))]">
                {locale === "hy"
                  ? "Տեղադրումները կայքում"
                  : locale === "ru"
                    ? "Рекламные позиции"
                    : "Available placements"}
              </h2>
              <span className="text-xs text-[hsl(var(--muted-foreground))] tabular-nums">
                (<AnimatedNumber value={selectedIds.length} duration={160} />/{AD_PLACEMENTS.length})
              </span>
            </div>
            {selectedIds.length < AD_PLACEMENTS.length ? (
              <button
                type="button"
                onClick={() => setSelectedIds(AD_PLACEMENTS.map((p) => p.id))}
                className="text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
              >
                {locale === "hy"
                  ? "Ընտրել բոլորը (-30%)"
                  : locale === "ru"
                    ? "Выбрать все (-30%)"
                    : "Select all (-30%)"}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="text-xs font-medium text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] cursor-pointer"
              >
                {locale === "hy" ? "Մաքրել ընտրությունը" : locale === "ru" ? "Снять все" : "Clear all"}
              </button>
            )}
          </div>

          <div className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] divide-y divide-[hsl(var(--border))] overflow-hidden">
            {AD_PLACEMENTS.map((placement) => {
              const isSelected = selectedIds.includes(placement.id);
              const isAlreadyLive = activeTypeSet.has(placement.id);
              const rowDailyBase =
                placement.id === "menu_dish_ad"
                  ? placement.dailyRate + getExtraSpecialOfferDailyCost(selectedOffers.length)
                  : placement.dailyRate;
              const discountedDaily = Math.round(
                rowDailyBase *
                (1 - pricing.durationDiscountRate) *
                (isSelected ? 1 - pricing.comboDiscountRate : 1)
              );
              const termSubtotal = discountedDaily * durationDays;

              return (
                <div
                  key={placement.id}
                  onClick={() => togglePlacement(placement.id)}
                  className={`p-4 sm:p-5 transition-colors cursor-pointer select-none ${isSelected ? "bg-emerald-500/[0.04]" : "hover:bg-[hsl(var(--muted))]/25"
                    }`}
                >
                  <div className="flex items-start gap-3.5 sm:gap-4">
                    {/* Checkbox */}
                    <button
                      type="button"
                      aria-pressed={isSelected}
                      onClick={(e) => {
                        e.stopPropagation();
                        togglePlacement(placement.id);
                      }}
                      className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${isSelected
                        ? "bg-emerald-600 border-emerald-600 text-white"
                        : "border-[hsl(var(--muted-foreground))]/40 bg-transparent hover:border-[hsl(var(--foreground))]"
                        }`}
                    >
                      {isSelected && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                    </button>

                    {/* Minimal Neutral Icon */}
                    <div
                      className={`mt-0.5 w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${isSelected
                        ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400"
                        : "bg-[hsl(var(--muted))]/40 border-[hsl(var(--border))] text-[hsl(var(--muted-foreground))]"
                        }`}
                    >
                      {placement.iconName === "layers" && <Layers className="w-4 h-4" />}
                      {placement.iconName === "star" && <Star className="w-4 h-4" />}
                      {placement.iconName === "award" && <Award className="w-4 h-4" />}
                      {placement.iconName === "map" && <MapPin className="w-4 h-4" />}
                      {placement.iconName === "radar" && <Radar className="w-4 h-4" />}
                      {placement.iconName === "utensils" && <Utensils className="w-4 h-4" />}
                    </div>

                    {/* Text & Price Row */}
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 sm:gap-6">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-sm sm:text-[15px] font-semibold text-[hsl(var(--foreground))]">
                              {placement.title[langKey]}
                            </h3>
                            {isAlreadyLive && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                {locale === "hy" ? "Ակտիվ է" : "Live"}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5">
                            {placement.locationHint[langKey]}
                          </p>
                          <p className="text-xs text-[hsl(var(--muted-foreground))] mt-2 leading-relaxed">
                            {placement.desc[langKey]}
                          </p>
                          <p className="text-[11px] text-[hsl(var(--muted-foreground))] mt-1.5 opacity-85">
                            {placement.valueNote[langKey]}
                          </p>
                        </div>

                        <div className="sm:text-right shrink-0 sm:min-w-[148px] pt-1 sm:pt-0">
                          <div className="flex items-baseline sm:justify-end gap-1.5 tabular-nums">
                            {(pricing.durationDiscountRate > 0 ||
                              (isSelected && pricing.comboDiscountRate > 0)) && (
                                <span className="text-xs line-through text-[hsl(var(--muted-foreground))]">
                                  {rowDailyBase.toLocaleString()}
                                </span>
                              )}
                            <span className="text-sm sm:text-base font-bold text-[hsl(var(--foreground))]">
                              <AnimatedNumber value={discountedDaily} duration={240} suffix=" ֏" />
                            </span>
                            <span className="text-xs text-[hsl(var(--muted-foreground))]">
                              /{locale === "hy" ? "օր" : locale === "ru" ? "дн" : "d"}
                            </span>
                          </div>
                          <div
                            className={`text-[11px] mt-0.5 tabular-nums ${isSelected
                              ? "text-emerald-600 dark:text-emerald-400 font-medium"
                              : "text-[hsl(var(--muted-foreground))]"
                              }`}
                          >
                            <AnimatedNumber value={termSubtotal} duration={260} suffix=" ֏" /> ·{" "}
                            {durationDays} {locale === "hy" ? "օր" : locale === "ru" ? "дн" : "d"}
                          </div>
                          {placement.id === "menu_dish_ad" && extraSpecialOfferDaily > 0 && (
                            <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold tabular-nums">
                              <span>
                                +<AnimatedNumber value={extraSpecialOfferDaily * durationDays} duration={220} suffix=" ֏" />
                              </span>
                              <span className="opacity-80">
                                ({selectedOffers.length} {locale === "hy" ? "ուտեստ" : "dishes"})
                              </span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Multi-Dish Special Offer Builder when Menu Dish Ad is selected */}
                      {placement.id === "menu_dish_ad" && isSelected && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="mt-4 pt-3.5 border-t border-[hsl(var(--border))] space-y-3.5 cursor-default"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-2 font-semibold text-[hsl(var(--foreground))]">
                              <Tag className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                              <span>
                                {locale === "hy"
                                  ? "Նշեք ուտեստները՝ որպես «Հատուկ առաջարկ» և սահմանեք հատուկ գին"
                                  : locale === "ru"
                                    ? "Выберите блюда для «Спецпредложения» и укажите особую цену"
                                    : "Pick dishes for Special Offers & set special pricing"}
                              </span>
                            </div>
                            <span className="text-[11px] text-[hsl(var(--muted-foreground))] tabular-nums">
                              {selectedOffers.length}
                              {maxMenuOffersLimit ? ` / ${maxMenuOffersLimit}` : ""}{" "}
                              {locale === "hy" ? "առաջարկ" : "selected"}
                              {extraSpecialOfferDaily > 0 && (
                                <span className="ml-1.5 text-emerald-600 dark:text-emerald-400 font-semibold">
                                  (+<AnimatedNumber value={extraSpecialOfferDaily} duration={200} suffix=" ֏" />/
                                  {locale === "hy" ? "օր" : "d"})
                                </span>
                              )}
                            </span>
                          </div>

                          {errorMsg && (
                            <p className="text-xs text-red-500 font-medium">{errorMsg}</p>
                          )}

                          {catalogOptions.length > 0 ? (
                            <>
                              {/* Quick clickable menu dish & set chips */}
                              <div className="flex flex-wrap gap-2">
                                {catalogOptions.map((opt) => {
                                  const picked = selectedOffers.some((s) => s.key === opt.key);
                                  const nextFee = getNextOfferIncrementRate(selectedOffers.length);
                                  return (
                                    <button
                                      key={opt.key}
                                      type="button"
                                      onClick={() => toggleSpecialOfferDish(opt)}
                                      className={`inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl border text-xs transition-colors cursor-pointer ${picked
                                        ? "border-emerald-500 bg-emerald-500/10 text-[hsl(var(--foreground))] font-semibold"
                                        : "border-[hsl(var(--border))] bg-[hsl(var(--background))] text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
                                        }`}
                                    >
                                      {opt.image ? (
                                        <img
                                          src={opt.image}
                                          alt={opt.name}
                                          className="w-5 h-5 rounded-md object-cover shrink-0"
                                        />
                                      ) : (
                                        <Utensils className="w-3.5 h-3.5 shrink-0 opacity-60" />
                                      )}
                                      <span className="truncate max-w-[160px]">{opt.name}</span>
                                      {opt.type === "package" && (
                                        <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[9px] font-bold">
                                          {locale === "hy" ? "Փաթեթ" : locale === "ru" ? "Пакет" : "Pkg"}
                                        </span>
                                      )}
                                      <span className="text-[11px] opacity-75 tabular-nums">
                                        {opt.price.toLocaleString()} ֏{opt.isPerPerson ? (locale === "hy" ? "/անձ" : "/seat") : ""}
                                      </span>
                                      {!picked ? (
                                        <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium tabular-nums">
                                          +{nextFee} ֏
                                        </span>
                                      ) : (
                                        <span
                                          className="inline-flex items-center gap-1 text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold"
                                          title={locale === "hy" ? "Սեղմեք՝ անջատելու համար" : "Click to unselect"}
                                        >
                                          <Check className="w-3.5 h-3.5 shrink-0" />
                                        </span>
                                      )}
                                    </button>
                                  );
                                })}
                              </div>

                              {selectedOffers.length === 0 && (
                                <div className="rounded-xl border border-dashed border-[hsl(var(--border))] bg-[hsl(var(--background))]/70 px-3 py-2.5 text-xs text-[hsl(var(--muted-foreground))]">
                                  {locale === "hy"
                                    ? "Ուտեստ նշված չէ (+0 ֏)․ ակտիվացնելու դեպքում միայն ձեր բիզնեսի քարտը կունենա տարբերանշան մենյուների ցուցակում։ Սեղմեք վերևի ուտեստի վրա՝ այն «Հատուկ առաջարկ» դարձնելու համար։"
                                    : locale === "ru"
                                      ? "Блюдо не выбрано (+0 ֏): активируется только бейдж вашего заведения в списке меню. Нажмите на блюдо выше, чтобы сделать его спецпредложением."
                                      : "No dish selected (+0 AMD): activates business badge only inside Menus. Click any dish above to highlight it as a Special Offer."}
                                </div>
                              )}

                              {/* Auto-filled selected offer cards */}
                              {selectedOffers.length > 0 && (
                                <div className="space-y-2.5">
                                  {selectedOffers.map((offer, offerIdx) => {
                                    const sp = Number(offer.specialPrice);
                                    const discountPct =
                                      offer.originalPrice > 0 && sp > 0 && sp < offer.originalPrice
                                        ? Math.round(((offer.originalPrice - sp) / offer.originalPrice) * 100)
                                        : 0;
                                    const itemFee = offerIdx < 2 ? 100 : 50;

                                    return (
                                      <div
                                        key={offer.key}
                                        className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] p-3 space-y-2.5"
                                      >
                                        <div className="flex items-start justify-between gap-3">
                                          <div className="flex items-center gap-2.5 min-w-0">
                                            {offer.image ? (
                                              <img
                                                src={offer.image}
                                                alt={offer.name}
                                                className="w-10 h-10 rounded-lg object-cover border border-[hsl(var(--border))] shrink-0"
                                              />
                                            ) : (
                                              <div className="w-10 h-10 rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--muted))]/40 flex items-center justify-center shrink-0">
                                                <Utensils className="w-4 h-4 text-[hsl(var(--muted-foreground))]" />
                                              </div>
                                            )}
                                            <div className="min-w-0">
                                              <div className="flex items-center gap-2 flex-wrap">
                                                <span className="text-xs font-semibold truncate">
                                                  {offer.name}
                                                </span>
                                                <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[10px] font-bold">
                                                  {offer.type === "package"
                                                    ? locale === "hy" ? "Աթոռավճարով փաթեթ" : locale === "ru" ? "Пакет за гостя" : "Seat Package"
                                                    : locale === "hy" ? "Հատուկ առաջարկ" : "Special Offer"}
                                                </span>
                                                {discountPct > 0 && (
                                                  <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold tabular-nums">
                                                    -{discountPct}%
                                                  </span>
                                                )}
                                              </div>
                                              <div className="text-[11px] text-[hsl(var(--muted-foreground))] truncate mt-0.5">
                                                {offer.category || (offer.type === "set" ? "Set" : "Dish")}
                                                {offer.weight ? ` · ${offer.weight}` : ""}
                                                {offer.originalPrice > 0 &&
                                                  ` · ${locale === "hy" ? "Սովորական գին՝" : "Regular:"} ${offer.originalPrice.toLocaleString()} ֏${offer.isPerPerson ? (locale === "hy" ? " / անձ" : " / seat") : ""}`}
                                              </div>
                                            </div>
                                          </div>

                                          <div className="flex items-center gap-2 shrink-0">
                                            <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                                              +{itemFee} ֏/{locale === "hy" ? "օր" : "d"}
                                            </span>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                setSelectedOffers((prev) =>
                                                  prev.filter((i) => i.key !== offer.key)
                                                )
                                              }
                                              className="p-1 rounded-md text-[hsl(var(--muted-foreground))] hover:text-red-500 hover:bg-red-500/10 cursor-pointer"
                                              title={locale === "hy" ? "Հեռացնել" : "Remove"}
                                            >
                                              <X className="w-3.5 h-3.5" />
                                            </button>
                                          </div>
                                        </div>

                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                          <div>
                                            <label className="block text-[11px] font-medium text-[hsl(var(--muted-foreground))] mb-1">
                                              {locale === "hy"
                                                ? "Առաջարկվող հատուկ գին (֏)"
                                                : locale === "ru"
                                                  ? "Специальная цена (֏)"
                                                  : "Special offer price (AMD)"}
                                            </label>
                                            <input
                                              type="number"
                                              min={0}
                                              step={50}
                                              value={offer.specialPrice}
                                              onChange={(e) =>
                                                updateSelectedOfferField(
                                                  offer.key,
                                                  "specialPrice",
                                                  e.target.value
                                                )
                                              }
                                              placeholder={
                                                offer.originalPrice > 0
                                                  ? String(computeSuggestedOfferPrice(offer.originalPrice))
                                                  : "3500"
                                              }
                                              className="w-full rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--card))] px-2.5 py-1.5 text-xs font-semibold tabular-nums outline-none focus:border-emerald-500"
                                            />
                                          </div>
                                          <div>
                                            <label className="block text-[11px] font-medium text-[hsl(var(--muted-foreground))] mb-1">
                                              {locale === "hy"
                                                ? "Կարճ տեքստ տարբերանշանի կողքին"
                                                : locale === "ru"
                                                  ? "Короткая подпись"
                                                  : "Short offer tagline"}
                                            </label>
                                            <input
                                              type="text"
                                              value={offer.tagline}
                                              onChange={(e) =>
                                                updateSelectedOfferField(offer.key, "tagline", e.target.value)
                                              }
                                              placeholder={
                                                locale === "hy"
                                                  ? "օր. Միայն այս շաբաթ -20%"
                                                  : "e.g. Limited time offer"
                                              }
                                              className="w-full rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--card))] px-2.5 py-1.5 text-xs outline-none focus:border-emerald-500"
                                            />
                                          </div>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </>
                          ) : (
                            <div className="rounded-xl border border-dashed border-[hsl(var(--border))] p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                              <span className="text-[hsl(var(--muted-foreground))]">
                                {locale === "hy"
                                  ? "Ուտեստ կամ սեթ ավելացրեք մենյուում՝ այն «Հատուկ առաջարկ» դարձնելու համար։"
                                  : "Add dishes or sets in Menu first to mark them as Special Offers."}
                              </span>
                              <Link
                                href="/dashboard/offers"
                                className="text-emerald-600 dark:text-emerald-400 font-semibold hover:underline"
                              >
                                {locale === "hy" ? "Ավելացնել ուտեստներ →" : "Add dishes →"}
                              </Link>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Quiet Editorial Recommendation */}
          {smartSuggestion && (
            <div className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--muted))]/25 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1 max-w-2xl">
                <div className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                  {locale === "hy"
                    ? "Խորհուրդ տրվող համադրություն"
                    : locale === "ru"
                      ? "Рекомендуемое дополнение"
                      : "Suggested pairing"}
                </div>
                <div className="text-sm font-semibold">{smartSuggestion.headline[langKey]}</div>
                <p className="text-xs text-[hsl(var(--muted-foreground))] leading-relaxed">
                  {smartSuggestion.reason[langKey]}
                </p>
              </div>

              <button
                type="button"
                onClick={() => togglePlacement(smartSuggestion.recommendedId)}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] hover:border-emerald-500/60 text-xs font-semibold cursor-pointer transition-colors shrink-0"
              >
                <Plus className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span className="tabular-nums">
                  <AnimatedNumber
                    value={smartSuggestion.marginalPerDay}
                    duration={260}
                    prefix="+"
                    suffix={` ֏/${locale === "hy" ? "օր" : "d"}`}
                  />
                </span>
              </button>
            </div>
          )}
        </section>

        {/* Step 3: Sticky Campaign Summary & Activation */}
        <section className="lg:col-span-5 xl:col-span-4 lg:sticky lg:top-24 space-y-3">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono text-[hsl(var(--muted-foreground))]">03</span>
            <h2 className="text-sm font-semibold text-[hsl(var(--foreground))]">
              {locale === "hy"
                ? "Հաշվարկ և ակտիվացում"
                : locale === "ru"
                  ? "Итоговый расчёт и запуск"
                  : "Summary & activation"}
            </h2>
          </div>

          <div className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] overflow-hidden flex flex-col">
            {/* Top Breakdown Pane */}
            <div className="p-5 space-y-4">
              <div className="flex items-center justify-between text-xs text-[hsl(var(--muted-foreground))] pb-3 border-b border-[hsl(var(--border))]">
                <span>
                  {locale === "hy"
                    ? "Ընտրված ծառայություններ"
                    : locale === "ru"
                      ? "Выбранные позиции"
                      : "Selected placements"}
                </span>
                <span className="tabular-nums font-medium text-[hsl(var(--foreground))]">
                  {pricing.count} · {durationDays}{" "}
                  {locale === "hy" ? "օր" : locale === "ru" ? "дн" : "d"}
                </span>
              </div>

              {pricing.count === 0 ? (
                <p className="text-xs text-[hsl(var(--muted-foreground))] py-2">
                  {locale === "hy"
                    ? "Արշավը հաշվարկելու համար նշեք առնվազն մեկ տեղադրում։"
                    : locale === "ru"
                      ? "Выберите хотя бы одну позицию для расчёта."
                      : "Select at least one placement to calculate pricing."}
                </p>
              ) : (
                <div className="space-y-2.5">
                  {AD_PLACEMENTS.filter((p) => selectedIds.includes(p.id)).map((item) => {
                    const baseTermTotal = item.dailyRate * durationDays;
                    const addedOfferTermTotal =
                      item.id === "menu_dish_ad" ? extraSpecialOfferDaily * durationDays : 0;
                    return (
                      <div key={item.id} className="space-y-1">
                        <div className="flex items-center justify-between gap-3 text-xs">
                          <span className="text-[hsl(var(--foreground))] truncate">
                            {item.title[langKey]}
                          </span>
                          <span className="text-[hsl(var(--muted-foreground))] tabular-nums shrink-0">
                            <AnimatedNumber
                              value={baseTermTotal}
                              duration={260}
                              suffix=" ֏"
                            />
                          </span>
                        </div>
                        {addedOfferTermTotal > 0 && (
                          <div className="flex items-center justify-between gap-3 text-[11px] pl-3 text-emerald-600 dark:text-emerald-400 font-medium">
                            <span className="truncate">
                              + {locale === "hy"
                                ? `Հատուկ առաջարկ ուտեստներ (${selectedOffers.length})`
                                : locale === "ru"
                                  ? `Спецпредложения блюд (${selectedOffers.length})`
                                  : `Dish special offers (${selectedOffers.length})`}
                            </span>
                            <span className="tabular-nums shrink-0">
                              <AnimatedNumber
                                value={addedOfferTermTotal}
                                duration={260}
                                prefix="+"
                                suffix=" ֏"
                              />
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {(pricing.durationDiscountRate > 0 || pricing.comboDiscountRate > 0) && (
                    <div className="pt-3 mt-1 border-t border-[hsl(var(--border))] space-y-2 text-xs">
                      {pricing.durationDiscountRate > 0 && (
                        <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400">
                          <span>
                            {locale === "hy"
                              ? `Տևողության զեղչ (${durationDays} օր)`
                              : `Duration discount (${durationDays}d)`}
                          </span>
                          <span className="tabular-nums font-medium">
                            <AnimatedNumber
                              value={Math.round(pricing.durationDiscountRate * 100)}
                              duration={220}
                              prefix="-"
                              suffix="%"
                            />
                          </span>
                        </div>
                      )}

                      {pricing.comboDiscountRate > 0 && (
                        <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400">
                          <span>
                            {locale === "hy"
                              ? `Համակցման զեղչ (${pricing.count} հատված)`
                              : `Combo discount (${pricing.count} placements)`}
                          </span>
                          <span className="tabular-nums font-medium">
                            <AnimatedNumber
                              value={Math.round(pricing.comboDiscountRate * 100)}
                              duration={220}
                              prefix="-"
                              suffix="%"
                            />
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Bottom Total & Action Pane */}
            <div className="p-5 bg-[hsl(var(--muted))]/25 border-t border-[hsl(var(--border))] space-y-4">
              <div className="space-y-3">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-sm font-semibold text-[hsl(var(--foreground))]">
                    {locale === "hy" ? "Ընդամենը" : locale === "ru" ? "Итого" : "Total"}
                  </span>
                  <div className="text-2xl font-bold tracking-tight tabular-nums text-[hsl(var(--foreground))]">
                    <AnimatedNumber value={pricing.finalTotal} duration={320} suffix=" ֏" />
                  </div>
                </div>

                {pricing.count > 0 && (
                  <div className="space-y-1 text-xs text-[hsl(var(--muted-foreground))] tabular-nums">
                    {extraSpecialOfferDaily > 0 && (
                      <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400 font-medium">
                        <span>
                          + {locale === "hy"
                            ? `${selectedOffers.length} ուտեստ հավելում`
                            : `${selectedOffers.length} dish offers`}
                        </span>
                        <span>
                          <AnimatedNumber
                            value={extraSpecialOfferDaily * durationDays}
                            duration={260}
                            prefix="+"
                            suffix=" ֏"
                          />
                        </span>
                      </div>
                    )}
                    <div className="flex items-center justify-between">
                      <span>
                        {locale === "hy" ? "Միջինը օրական" : locale === "ru" ? "В день" : "Daily avg"}
                      </span>
                      <span className="text-[hsl(var(--foreground))] font-medium">
                        <AnimatedNumber value={pricing.effectiveDaily} duration={280} suffix=" ֏" />
                      </span>
                    </div>
                    {pricing.totalSavings > 0 && (
                      <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400">
                        <span>{locale === "hy" ? "Խնայողություն" : "Saved"}</span>
                        <span className="font-medium">
                          <AnimatedNumber value={pricing.totalSavings} duration={300} suffix=" ֏" />
                        </span>
                      </div>
                    )}
                    <div className="flex items-center justify-between">
                      <span>
                        {locale === "hy" ? "Ավարտի օր" : locale === "ru" ? "Окончание" : "Ends"}
                      </span>
                      <span>{endDateLabel}</span>
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={pricing.count === 0}
                  onClick={openCheckout}
                  className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 disabled:cursor-not-allowed text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <span>
                    {pricing.count > 0 ? (
                      <>
                        {locale === "hy" ? "Միացնել գովազդը • " : "Activate • "}
                        <AnimatedNumber
                          value={pricing.finalTotal}
                          duration={320}
                          suffix={locale === "hy" ? " ֏" : " AMD"}
                        />
                      </>
                    ) : locale === "hy" ? (
                      "Ընտրեք տեղադրում"
                    ) : (
                      "Select placement"
                    )}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <p className="text-[11px] text-[hsl(var(--muted-foreground))] text-center">
                  {locale === "hy"
                    ? "Ակտիվանում է միանգամից • Կանգնեցվում է ցանկացած պահի"
                    : locale === "ru"
                      ? "Запускается сразу • Можно остановить в любой момент"
                      : "Goes live immediately • Cancel anytime"}
                </p>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Checkout Modal */}
      {isCheckoutOpen && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-[hsl(var(--card))] border border-[hsl(var(--border))] rounded-2xl shadow-xl w-full max-w-md max-h-[92vh] overflow-y-auto p-6 space-y-5 relative">
            <button
              type="button"
              onClick={() => setIsCheckoutOpen(false)}
              className="absolute top-4 right-4 p-1.5 rounded-lg hover:bg-[hsl(var(--muted))] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            {paySuccess ? (
              <div className="py-8 text-center space-y-3">
                <div className="w-12 h-12 rounded-full bg-emerald-500/15 text-emerald-600 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <h3 className="text-lg font-bold">
                  {locale === "hy" ? "Գովազդն ակտիվացվեց" : "Campaign activated"}
                </h3>
                <p className="text-xs text-[hsl(var(--muted-foreground))]">
                  {locale === "hy"
                    ? "Ընտրված տեղադրումներն արդեն ցուցադրվում են կայքում։"
                    : "Selected placements are now live on the site."}
                </p>
              </div>
            ) : (
              <form onSubmit={handleActivateAd} className="space-y-4">
                <div>
                  <h3 className="text-base font-bold">
                    {locale === "hy" ? "Վճարում և ակտիվացում" : "Payment & activation"}
                  </h3>
                  <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5">
                    {business.name} • {durationDays} {locale === "hy" ? "օր" : "days"}
                  </p>
                </div>

                <div className="rounded-xl border border-[hsl(var(--border))] divide-y divide-[hsl(var(--border))] text-xs">
                  {AD_PLACEMENTS.filter((p) => selectedIds.includes(p.id)).map((p) => (
                    <div key={p.id} className="px-3.5 py-2 flex items-center justify-between gap-2">
                      <span className="truncate">
                        {p.title[langKey]}
                        {p.id === "menu_dish_ad" && selectedOffers.length > 0
                          ? ` (${selectedOffers.length})`
                          : ""}
                      </span>
                      <span className="text-[hsl(var(--muted-foreground))] shrink-0">
                        {durationDays} {locale === "hy" ? "օր" : "d"}
                      </span>
                    </div>
                  ))}
                  <div className="px-3.5 py-2.5 flex items-center justify-between font-bold text-sm bg-[hsl(var(--muted))]/25">
                    <span>{locale === "hy" ? "Ընդամենը" : "Total"}</span>
                    <span className="tabular-nums">{pricing.finalTotal.toLocaleString()} ֏</span>
                  </div>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium mb-1">
                      {locale === "hy" ? "Քարտի համար" : "Card number"}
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
                        className="w-full pl-9 pr-3 py-2 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] text-sm font-mono outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium mb-1">MM / YY</label>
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
                        className="w-full px-3 py-2 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] text-sm font-mono outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">CVC</label>
                      <input
                        required
                        type="password"
                        maxLength={4}
                        value={cvc}
                        onChange={(e) => setCvc(e.target.value.replace(/\D/g, "").slice(0, 4))}
                        placeholder="123"
                        className="w-full px-3 py-2 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] text-sm font-mono outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium mb-1">
                      {locale === "hy" ? "Քարտապանի անուն" : "Cardholder name"}
                    </label>
                    <input
                      required
                      type="text"
                      value={cardName}
                      onChange={(e) => setCardName(e.target.value)}
                      placeholder="ARMEN ARMENYAN"
                      className="w-full px-3 py-2 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] text-sm uppercase outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                {errorMsg && <p className="text-xs text-red-500 font-medium">{errorMsg}</p>}

                <button
                  type="submit"
                  disabled={paying}
                  className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors"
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
                        ? `Վճարել ${pricing.finalTotal.toLocaleString()} ֏`
                        : `Pay ${pricing.finalTotal.toLocaleString()} AMD`}
                  </span>
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      <PromotionSettingsModal
        open={Boolean(editingPromoTarget)}
        business={business}
        promotion={editingPromoTarget?.promo || null}
        startInReactivateMode={Boolean(editingPromoTarget?.reactivate)}
        onClose={() => setEditingPromoTarget(null)}
        onUpdated={(updatedBiz) => setBusiness(updatedBiz)}
      />
    </div>
  );
}
