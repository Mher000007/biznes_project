import { calculateMenuCoins } from "./menuLoyalty";

export type OfferPricingMode = "per_person" | "flat_package";
export type OfferServiceKind = "photo_video" | "decor" | "music" | "host" | "cake" | "other";

export interface SeatFoodItem {
  id: string;
  name: string;
  category?: string;
  weight?: string;
  description?: string;
  image?: string;
  includedByDefault: boolean;
  removable: boolean;
  maxQty: number;
  priceUnit: "per_person" | "fixed";
  unitPriceDelta: number;
}

export interface SeatExtraService {
  id: string;
  name: string;
  kind: OfferServiceKind;
  description?: string;
  price: number;
  pricingType: "fixed" | "per_person";
}

export interface OfferPromoMeta {
  promoId?: string;
  specialPrice?: number;
  originalPrice?: number;
  badgeLabel?: string;
  tagline?: string;
  expiresAt?: string;
}

export interface SeatPackageOffer {
  _id: string;
  packageName: string;
  pricingMode: OfferPricingMode;
  pricePerPerson: number;
  originalSeatPrice?: number;
  minGuests: number;
  maxGuests: number;
  pax: number;
  price: number;
  image?: string;
  description?: string;
  location: string;
  atmosphere?: string;
  cuisine?: string;
  entertainment?: string;
  amenities: string[];
  dishes: string[];
  inclusions: string[];
  foodItems: SeatFoodItem[];
  extraServices: SeatExtraService[];
  activePromo?: OfferPromoMeta | null;
}

export interface ExtraMenuAddonInput {
  id: string;
  name: string;
  price: number;
  quantity: number;
  pricingMode?: "per_event" | "per_person";
  weight?: string;
}

export interface ServicePresetTemplate {
  kind: OfferServiceKind;
  label: { hy: string; ru: string; en: string };
  defaultName: { hy: string; ru: string; en: string };
  suggestedPrice: number;
  defaultPricingType: "fixed" | "per_person";
}

export const SERVICE_PRESET_TEMPLATES: ServicePresetTemplate[] = [
  {
    kind: "photo_video",
    label: { hy: "Նկարահանում", ru: "Фото / Видео", en: "Photo & Video" },
    defaultName: {
      hy: "Ֆոտո և վիդեո նկարահանում",
      ru: "Фото и видеосъёмка",
      en: "Photo & Video Coverage",
    },
    suggestedPrice: 90000,
    defaultPricingType: "fixed",
  },
  {
    kind: "decor",
    label: { hy: "Զարդարանք", ru: "Декор зала", en: "Hall Decor" },
    defaultName: {
      hy: "Սրահի զարդարանք և ֆլորիստիկա",
      ru: "Декор и флористика зала",
      en: "Hall Decor & Floristry",
    },
    suggestedPrice: 75000,
    defaultPricingType: "fixed",
  },
  {
    kind: "music",
    label: { hy: "Երաժշտություն / DJ", ru: "Музыка / DJ", en: "Music / DJ" },
    defaultName: {
      hy: "Կենդանի երաժշտություն / DJ",
      ru: "Живая музыка / DJ",
      en: "Live Music / DJ",
    },
    suggestedPrice: 80000,
    defaultPricingType: "fixed",
  },
  {
    kind: "host",
    label: { hy: "Հանդիսավար", ru: "Ведущий", en: "Event Host" },
    defaultName: {
      hy: "Միջոցառման հանդիսավար (Թամադա)",
      ru: "Ведущий мероприятия",
      en: "Event Host / MC",
    },
    suggestedPrice: 70000,
    defaultPricingType: "fixed",
  },
  {
    kind: "cake",
    label: { hy: "Տորթ", ru: "Торт", en: "Celebration Cake" },
    defaultName: {
      hy: "Տոնական տորթ (ըստ դիզայնի)",
      ru: "Праздничный торт",
      en: "Custom Celebration Cake",
    },
    suggestedPrice: 45000,
    defaultPricingType: "fixed",
  },
  {
    kind: "other",
    label: { hy: "Այլ ծառայություն", ru: "Другая услуга", en: "Other Service" },
    defaultName: {
      hy: "Լրացուցիչ միջոցառման ծառայություն",
      ru: "Дополнительная услуга",
      en: "Additional Event Service",
    },
    suggestedPrice: 30000,
    defaultPricingType: "fixed",
  },
];

export function getServiceKindLabel(kind: string, locale: string): string {
  const tpl = SERVICE_PRESET_TEMPLATES.find((t) => t.kind === kind) || SERVICE_PRESET_TEMPLATES[5];
  if (locale === "ru") return tpl.label.ru;
  if (locale === "en") return tpl.label.en;
  return tpl.label.hy;
}

export function normalizeSeatPackageOffer(raw: any): SeatPackageOffer {
  const rawSeatPrice = Math.max(0, Number(raw?.pricePerPerson) || 0);
  const pricingMode: OfferPricingMode =
    raw?.pricingMode === "per_person" || (raw?.pricingMode !== "flat_package" && rawSeatPrice > 0)
      ? "per_person"
      : "flat_package";

  const minGuests = Math.max(1, Number(raw?.minGuests ?? raw?.pax) || 10);
  const maxGuests = Math.max(minGuests, Number(raw?.maxGuests ?? Math.max(minGuests, 100)) || 250);
  const promoSpecial =
    typeof raw?.activePromo?.specialPrice === "number" && raw.activePromo.specialPrice > 0
      ? Number(raw.activePromo.specialPrice)
      : undefined;

  const baseSeatPrice =
    pricingMode === "per_person"
      ? promoSpecial ?? rawSeatPrice
      : Math.max(0, Number(raw?.price) || 0);

  const originalSeatPrice =
    pricingMode === "per_person" && promoSpecial && rawSeatPrice > promoSpecial
      ? rawSeatPrice
      : typeof raw?.activePromo?.originalPrice === "number" && raw.activePromo.originalPrice > baseSeatPrice
        ? Number(raw.activePromo.originalPrice)
        : undefined;

  const rawFoodItems: SeatFoodItem[] = Array.isArray(raw?.foodItems) && raw.foodItems.length > 0
    ? raw.foodItems
        .filter((f: any) => f && String(f.name || "").trim())
        .map((f: any, idx: number) => ({
          id: String(f.id || `food-${idx + 1}`),
          name: String(f.name).trim(),
          category: f.category ? String(f.category).trim() : undefined,
          weight: f.weight ? String(f.weight).trim() : undefined,
          description: f.description ? String(f.description).trim() : undefined,
          image: f.image ? String(f.image) : undefined,
          includedByDefault: f.includedByDefault !== false,
          removable: f.removable !== false,
          maxQty: Math.max(1, Math.min(20, Number(f.maxQty) || 3)),
          priceUnit: f.priceUnit === "fixed" ? "fixed" : "per_person",
          unitPriceDelta: Math.max(0, Number(f.unitPriceDelta) || 0),
        }))
    : Array.isArray(raw?.dishes)
      ? raw.dishes
          .filter((d: unknown) => typeof d === "string" && d.trim())
          .map((d: string, idx: number) => ({
            id: `legacy-food-${idx + 1}`,
            name: d.trim(),
            includedByDefault: true,
            removable: false,
            maxQty: 1,
            priceUnit: "per_person" as const,
            unitPriceDelta: 0,
          }))
      : [];

  const validKinds = new Set(["photo_video", "decor", "music", "host", "cake", "other"]);
  const rawServices: SeatExtraService[] = Array.isArray(raw?.extraServices)
    ? raw.extraServices
        .filter((s: any) => s && String(s.name || "").trim())
        .map((s: any, idx: number) => ({
          id: String(s.id || `svc-${idx + 1}`),
          name: String(s.name).trim(),
          kind: (validKinds.has(s.kind) ? s.kind : "other") as OfferServiceKind,
          description: s.description ? String(s.description).trim() : undefined,
          price: Math.max(0, Number(s.price) || 0),
          pricingType: s.pricingType === "per_person" ? "per_person" : "fixed",
        }))
    : [];

  return {
    _id: String(raw?._id || ""),
    packageName: String(raw?.packageName || "").trim(),
    pricingMode,
    pricePerPerson: pricingMode === "per_person" ? baseSeatPrice : rawSeatPrice,
    originalSeatPrice,
    minGuests,
    maxGuests,
    pax: Math.max(1, Number(raw?.pax) || minGuests),
    price: Math.max(0, Number(raw?.price) || (pricingMode === "per_person" ? baseSeatPrice * minGuests : 0)),
    image: raw?.image ? String(raw.image) : undefined,
    description: raw?.description ? String(raw.description).trim() : undefined,
    location: String(raw?.location || ""),
    atmosphere: raw?.atmosphere ? String(raw.atmosphere) : "family",
    cuisine: raw?.cuisine ? String(raw.cuisine) : undefined,
    entertainment: raw?.entertainment ? String(raw.entertainment) : undefined,
    amenities: Array.isArray(raw?.amenities) ? raw.amenities.filter(Boolean) : [],
    dishes: Array.isArray(raw?.dishes) ? raw.dishes.filter(Boolean) : rawFoodItems.map((f) => f.name),
    inclusions: Array.isArray(raw?.inclusions) ? raw.inclusions.filter(Boolean) : rawServices.map((s) => s.name),
    foodItems: rawFoodItems,
    extraServices: rawServices,
    activePromo: raw?.activePromo || null,
  };
}

export function getDefaultFoodQuantities(offer: SeatPackageOffer): Record<string, number> {
  const initial: Record<string, number> = {};
  for (const item of offer.foodItems) {
    initial[item.id] = item.includedByDefault ? 1 : 0;
  }
  return initial;
}

export interface SeatPackageQuoteBreakdown {
  guests: number;
  baseEventAmount: number;
  foodAdjustmentAmount: number;
  foodAndSeatSubtotal: number;
  extraMenuAmount: number;
  servicesAmount: number;
  subtotal: number;
  foodOnlyPerPerson: number;
  effectivePerPerson: number;
  serviceFeeAmount: number;
  totalPrice: number;
  depositAmount: number;
  remainingAmount: number;
  earnedCoins: number;
  foodLineDeltas: Array<{
    item: SeatFoodItem;
    defaultQty: number;
    qty: number;
    diff: number;
    totalDelta: number;
    perPersonDelta: number;
  }>;
  selectedServices: Array<{
    service: SeatExtraService;
    totalCost: number;
  }>;
}

export function calculateSeatPackageQuote(params: {
  offer: SeatPackageOffer;
  guests: number;
  foodQuantities: Record<string, number>;
  selectedServiceIds: string[];
  extraMenuAddons?: ExtraMenuAddonInput[];
  coinsPercent: number;
}): SeatPackageQuoteBreakdown {
  const { offer, foodQuantities, selectedServiceIds, extraMenuAddons = [], coinsPercent } = params;
  const safeGuests = Math.max(offer.minGuests || 1, Math.min(offer.maxGuests || 1000, Math.round(params.guests || offer.minGuests || 1)));

  const baseEventAmount =
    offer.pricingMode === "per_person"
      ? Math.max(0, Math.round(offer.pricePerPerson * safeGuests))
      : Math.max(0, Math.round(offer.price));

  let foodAdjustmentAmount = 0;
  const foodLineDeltas: SeatPackageQuoteBreakdown["foodLineDeltas"] = [];

  for (const item of offer.foodItems) {
    const defaultQty = item.includedByDefault ? 1 : 0;
    const minQty = item.includedByDefault && !item.removable ? 1 : 0;
    const rawQty = foodQuantities[item.id];
    const qty = Math.max(minQty, Math.min(item.maxQty || 3, rawQty !== undefined ? Math.round(rawQty) : defaultQty));
    const diff = qty - defaultQty;
    const stepMultiplier = item.priceUnit === "per_person" ? safeGuests : 1;
    const totalDelta = Math.round(diff * (item.unitPriceDelta || 0) * stepMultiplier);
    const perPersonDelta = safeGuests > 0 ? Math.round(totalDelta / safeGuests) : 0;
    foodAdjustmentAmount += totalDelta;

    foodLineDeltas.push({
      item,
      defaultQty,
      qty,
      diff,
      totalDelta,
      perPersonDelta,
    });
  }

  const foodAndSeatSubtotal = Math.max(0, baseEventAmount + foodAdjustmentAmount);

  const extraMenuAmount = extraMenuAddons.reduce((sum, entry) => {
    const qty = Math.max(0, Number(entry.quantity) || 0);
    const price = Math.max(0, Number(entry.price) || 0);
    const mult = entry.pricingMode === "per_person" ? safeGuests : 1;
    return sum + Math.round(qty * price * mult);
  }, 0);

  const selectedSet = new Set(selectedServiceIds);
  const selectedServices: SeatPackageQuoteBreakdown["selectedServices"] = [];
  let servicesAmount = 0;
  for (const svc of offer.extraServices) {
    if (!selectedSet.has(svc.id)) continue;
    const totalCost = Math.round((svc.price || 0) * (svc.pricingType === "per_person" ? safeGuests : 1));
    servicesAmount += totalCost;
    selectedServices.push({ service: svc, totalCost });
  }

  const subtotal = foodAndSeatSubtotal + extraMenuAmount + servicesAmount;
  const foodOnlyPerPerson = safeGuests > 0 ? Math.round((foodAndSeatSubtotal + extraMenuAmount) / safeGuests) : 0;
  const effectivePerPerson = safeGuests > 0 ? Math.round(subtotal / safeGuests) : 0;
  const serviceFeeAmount = Math.round(subtotal * 0.05);
  const totalPrice = subtotal + serviceFeeAmount;
  const depositAmount = Math.round(totalPrice / 2);
  const remainingAmount = Math.max(0, totalPrice - depositAmount);
  const earnedCoins = calculateMenuCoins(subtotal, coinsPercent);

  return {
    guests: safeGuests,
    baseEventAmount,
    foodAdjustmentAmount,
    foodAndSeatSubtotal,
    extraMenuAmount,
    servicesAmount,
    subtotal,
    foodOnlyPerPerson,
    effectivePerPerson,
    serviceFeeAmount,
    totalPrice,
    depositAmount,
    remainingAmount,
    earnedCoins,
    foodLineDeltas,
    selectedServices,
  };
}
