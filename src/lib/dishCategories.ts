export interface DishCategoryOption {
  id: string;
  hy: string;
  en: string;
  ru: string;
}

export const DISH_CATEGORIES: DishCategoryOption[] = [
  { id: "Ապուրներ", hy: "Ապուրներ", en: "Soups", ru: "Супы" },
  { id: "Տաք ուտեստներ", hy: "Տաք ուտեստներ", en: "Hot Dishes", ru: "Горячие блюда" },
  { id: "Սառը նախուտեստներ", hy: "Սառը նախուտեստներ", en: "Cold Appetizers", ru: "Холодные закуски" },
  { id: "Տաք նախուտեստներ", hy: "Տաք նախուտեստներ", en: "Hot Appetizers", ru: "Горячие закуски" },
  { id: "Աղցաններ", hy: "Աղցաններ", en: "Salads", ru: "Салаты" },
  { id: "Խորոված և գրիլ", hy: "Խորոված և գրիլ", en: "BBQ & Grill", ru: "Шашлык и гриль" },
  { id: "Խավարտներ", hy: "Խավարտներ", en: "Side Dishes", ru: "Гарниры" },
  {
    id: "Խմորեղեն և հացաբուլկեղեն",
    hy: "Խմորեղեն և հացաբուլկեղեն",
    en: "Pastry & Bakery",
    ru: "Выпечка и хлеб",
  },
  { id: "Սոուսներ", hy: "Սոուսներ", en: "Sauces", ru: "Соусы" },
  { id: "Աղանդեր", hy: "Աղանդեր", en: "Desserts", ru: "Десерты" },
  { id: "Ըմպելիքներ", hy: "Ըմպելիքներ", en: "Drinks", ru: "Напитки" },
  {
    id: "Ալկոհոլային խմիչքներ",
    hy: "Ալկոհոլային խմիչքներ",
    en: "Alcoholic Beverages",
    ru: "Алкогольные напитки",
  },
];

const CATEGORY_MAP = new Map(DISH_CATEGORIES.map((c) => [c.id, c]));

/**
 * Returns the localized display label for a dish category id, falling back to the raw value.
 */
export function getDishCategoryLabel(categoryId: string, locale: string): string {
  const found = CATEGORY_MAP.get(categoryId);
  if (!found) return categoryId;
  if (locale === "ru") return found.ru;
  if (locale === "en") return found.en;
  return found.hy;
}
