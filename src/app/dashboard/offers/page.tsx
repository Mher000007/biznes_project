"use client";
import { useState, useEffect, useRef } from "react";
import { useAuth } from "@/context/AuthContext";
import { getApiUrl } from "@/lib/utils";
import { useI18n } from "@/i18n";
import axios from "axios";
import Link from "next/link";
import {
  Plus,
  Trash2,
  Edit2,
  Utensils,
  Users,
  MapPin,
  Tag,
  Loader2,
  AlertCircle,
  ChevronDown,
  Check,
  Layers,
  Briefcase,
  ImagePlus,
  Megaphone,
  ExternalLink,
  X,
} from "lucide-react";
import { LocationSelect } from "@/components/ui/LocationSelect";
import MenuSetsManager from "@/components/dashboard/MenuSetsManager";
import MenuLoyaltySettingsCard from "@/components/dashboard/MenuLoyaltySettingsCard";
import {
  OfferPricingMode,
  OfferServiceKind,
  SeatExtraService,
  SeatFoodItem,
  SERVICE_PRESET_TEMPLATES,
} from "@/lib/seatPackages";

interface Offer {
  _id: string;
  packageName: string;
  pricingMode?: OfferPricingMode;
  pricePerPerson?: number;
  minGuests?: number;
  maxGuests?: number;
  image?: string;
  description?: string;
  foodItems?: SeatFoodItem[];
  extraServices?: SeatExtraService[];
  dishes: string[];
  dishesEn?: string[];
  dishesRu?: string[];
  pax: number;
  price: number;
  inclusions: string[];
  location: string;
  atmosphere?: string;
  cuisine?: string;
  entertainment?: string;
  amenities?: string[];
}

function compressOfferImage(file: File, maxWidth = 1280, maxHeight = 820, quality = 0.86): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("File read error"));
    reader.onload = () => {
      const img = new window.Image();
      img.onerror = () => reject(new Error("Image decode error"));
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width, maxHeight / img.height);
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) return resolve(String(reader.result || ""));
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}

type LangKey = 'hy' | 'en' | 'ru';

// High-precision Dish Dictionary for common dishes/drinks across HY, EN, RU
const DISH_GLOSSARY: Record<string, { hy: string; en: string; ru: string }> = {
  // Meats & Khorovats
  "խոզի խորոված": { hy: "Խոզի խորոված", en: "Pork Khorovats (Pork BBQ)", ru: "Шашлык из свинины" },
  "տավարի խորոված": { hy: "Տավարի խորոված", en: "Beef Khorovats (Beef BBQ)", ru: "Шашлык из говядины" },
  "հավի խորոված": { hy: "Հավի խորոված", en: "Chicken Khorovats", ru: "Шашлык из курицы" },
  "գառան խորոված": { hy: "Գառան խորոված", en: "Lamb Khorovats", ru: "Шашлык из баранины" },
  "խորոված": { hy: "Խորոված", en: "Khorovats (BBQ)", ru: "Шашлык" },
  "խոզի չալաղաջ": { hy: "Խոզի չալաղաջ", en: "Pork Loin Chops (Chalagach)", ru: "Свиные ребрышки (Чалагач)" },
  "լուլա քաբաբ": { hy: "Լուլա քաբաբ", en: "Lula Kebab", ru: "Люля-кебаб" },
  "քաբաբ": { hy: "Քաբաբ", en: "Kebab", ru: "Кебаб" },
  "հավի թևիկներ": { hy: "Հավի թևիկներ", en: "Chicken Wings", ru: "Куриные крылышки" },

  // Traditional Armenian Dishes
  "խաչապուրի": { hy: "Խաչապուրի", en: "Khachapuri", ru: "Хачапури" },
  "աջարական խաչապուրի": { hy: "Աջարական խաչապուրի", en: "Adjarian Khachapuri", ru: "Хачапури по-аджарски" },
  "լահմաջո": { hy: "Լահմաջո", en: "Lahmajun", ru: "Лахмаджо" },
  "լամաջո": { hy: "Լամաջո", en: "Lahmajun", ru: "Лахмаджо" },
  "ժենգյալով հաց": { hy: "Ժենգյալով հաց", en: "Zhengyalov Hats", ru: "Женгялов хац" },
  "խաշ": { hy: "Խաշ", en: "Khash", ru: "Хаш" },
  "սպաս": { hy: "Սպաս", en: "Spas (Yogurt Soup)", ru: "Спас (Танов суп)" },
  "քյուֆթա": { hy: "Քյուֆթա", en: "Kyufta", ru: "Кюфта" },
  "քուֆթա": { hy: "Քուֆթա", en: "Kyufta", ru: "Кюфта" },
  "տոլմա": { hy: "Տոլմա", en: "Dolma (Tolma)", ru: "Долма" },
  "դոլմա": { hy: "Դոլմա", en: "Dolma (Tolma)", ru: "Долма" },
  "թփով տոլմա": { hy: "Թփով տոլմա", en: "Grape Leaf Dolma", ru: "Долма в виноградных листьях" },
  "պասուց տոլմա": { hy: "Պասուց տոլմա", en: "Pasuts Dolma (Lenten Dolma)", ru: "Пасуц долма" },
  "ղափամա": { hy: "Ղափամա", en: "Ghapama (Stuffed Pumpkin)", ru: "Хапама (Фаршированная тыква)" },
  "հարիսա": { hy: "Հարիսա", en: "Harissa", ru: "Ариса" },
  "բաստուրմա": { hy: "Բաստուրմա", en: "Basturma", ru: "Бастурма" },
  "սուջուխ": { hy: "Սուջուխ", en: "Sujuk", ru: "Суджук" },

  // Salads & Starters
  "ամառային աղցան": { hy: "Ամառային աղցան", en: "Summer Salad", ru: "Летний салат" },
  "աղցան": { hy: "Աղցան", en: "Salad", ru: "Салат" },
  "կեսար աղցան": { hy: "Կեսար աղցան", en: "Caesar Salad", ru: "Салат Цезарь" },
  "ցեզար աղցան": { hy: "Ցեզար աղցան", en: "Caesar Salad", ru: "Салат Цезарь" },
  "ցեզար": { hy: "Ցեզար աղցան", en: "Caesar Salad", ru: "Салат Цезарь" },
  "հունական աղցան": { hy: "Հունական աղցան", en: "Greek Salad", ru: "Греческий салат" },
  "մայրաքաղաքային աղցան": { hy: "Մայրաքաղաքային աղցան", en: "Olivier Salad (Capital Salad)", ru: "Салат Оливье (Столичный)" },
  "տաբուլե": { hy: "Տաբուլե", en: "Tabbouleh", ru: "Табуле" },
  "հումուս": { hy: "Հումուս", en: "Hummus", ru: "Хумус" },
  "պանրի տեսականի": { hy: "Պանրի տեսականի", en: "Cheese Platter", ru: "Сырное ассорти" },
  "մսի տեսականի": { hy: "Մսի տեսականի", en: "Meat Platter", ru: "Мясное ассорти" },
  "թթվի տեսականի": { hy: "Թթվի տեսականի", en: "Pickle Platter", ru: "Соленья ассорти" },
  "հացի տեսականի": { hy: "Հացի տեսականի", en: "Bread Basket", ru: "Хлебная корзина" },
  "լավաշ": { hy: "Լավաշ", en: "Lavash Bread", ru: "Лаваш" },

  // Seafood & Fast Food
  "իշխան": { hy: "Իշխան ձուկ", en: "Ishkhan (Sevan Trout)", ru: "Севанская форель (Ишхан)" },
  "իշխան ձուկ": { hy: "Իշխան ձուկ", en: "Ishkhan (Sevan Trout)", ru: "Севанская форель (Ишхан)" },
  "սիգ": { hy: "Սիգ ձուկ", en: "Sig (Whitefish)", ru: "Сиг" },
  "սիգ ձուկ": { hy: "Սիգ ձուկ", en: "Sig (Whitefish)", ru: "Сиг" },
  "սթեյք": { hy: "Սթեյք", en: "Steak", ru: "Стейк" },
  "պիցցա": { hy: "Պիցցա", en: "Pizza", ru: "Пицца" },
  "բուրգեր": { hy: "Բուրգեր", en: "Burger", ru: "Бургер" },
  "կարտոֆիլ ֆրի": { hy: "Կարտոֆիլ ֆրի", en: "French Fries", ru: "Картофель фри" },
  "ֆրի": { hy: "Ֆրի", en: "French Fries", ru: "Картофель фри" },

  // Drinks
  "գինի": { hy: "Գինի", en: "Wine", ru: "Вино" },
  "կարմիր գինի": { hy: "Կարմիր գինի", en: "Red Wine", ru: "Красное вино" },
  "սպիտակ գինի": { hy: "Սպիտակ գինի", en: "White Wine", ru: "Белое вино" },
  "գարեջուր": { hy: "Գարեջուր", en: "Beer", ru: "Пиво" },
  "օղի": { hy: "Օղի", en: "Vodka", ru: "Водка" },
  "կոնյակ": { hy: "Կոնյակ", en: "Armenian Cognac / Brandy", ru: "Армянский Коньяк" },
  "հյութ": { hy: "Հյութ", en: "Juice", ru: "Сок" },
  "բնական հյութ": { hy: "Բնական հյութ", en: "Natural Juice", ru: "Натуральный сок" },
  "զովացուցիչ ըմպելիքներ": { hy: "Զովացուցիչ ըմպելիքներ", en: "Soft Drinks", ru: "Безалкогольные напитки" },
  "ջուր": { hy: "Հանքային ջուր / Ջուր", en: "Water / Mineral Water", ru: "Вода / Минеральная вода" },
  "սուրճ": { hy: "Սուրճ", en: "Coffee", ru: "Кофе" },
  "թեյ": { hy: "Թեյ", en: "Tea", ru: "Чай" },

  // Russian terms
  "шашлык из свинины": { hy: "Խոզի խորոված", en: "Pork Khorovats (Pork BBQ)", ru: "Шашлык из свинины" },
  "шашлык из говядины": { hy: "Տավարի խորոված", en: "Beef Khorovats (Beef BBQ)", ru: "Шашлык из говядины" },
  "шашлык из курицы": { hy: "Հավի խորոված", en: "Chicken Khorovats", ru: "Шашлык из курицы" },
  "шашлык из баранины": { hy: "Գառան խորոված", en: "Lamb Khorovats", ru: "Шашлык из баранины" },
  "шашлык": { hy: "Խորոված", en: "Khorovats (BBQ)", ru: "Шашлык" },
  "люля кебаб": { hy: "Լուլա քաբաբ", en: "Lula Kebab", ru: "Люля-кебаб" },
  "люля-кебаб": { hy: "Լուլա քաբաբ", en: "Lula Kebab", ru: "Люля-кебаб" },
  "хачапури": { hy: "Խաչապուրի", en: "Khachapuri", ru: "Хачапури" },
  "лахмаджо": { hy: "Լահմաջո", en: "Lahmajun", ru: "Лахмаджо" },
  "женгялов хац": { hy: "Ժենգյալով հաց", en: "Zhengyalov Hats", ru: "Женгялов хац" },
  "хаш": { hy: "Խաշ", en: "Khash", ru: "Хаш" },
  "спас": { hy: "Սպաս", en: "Spas", ru: "Спас" },
  "кюфта": { hy: "Քյուֆթա", en: "Kyufta", ru: "Кюфта" },
  "долма": { hy: "Տոլմա", en: "Dolma (Tolma)", ru: "Долма" },
  "салат": { hy: "Աղցան", en: "Salad", ru: "Салат" },
  "летний салат": { hy: "Ամառային աղցան", en: "Summer Salad", ru: "Летний салат" },
  "летняя салат": { hy: "Ամառային աղցան", en: "Summer Salad", ru: "Летний салат" },
  "салат цезарь": { hy: "Կեսար աղցան", en: "Caesar Salad", ru: "Салат Цезарь" },
  "греческий салат": { hy: "Հունական աղցան", en: "Greek Salad", ru: "Греческий салат" },
  "барбекю из свинины": { hy: "Խոզի խորոված", en: "Pork Khorovats (Pork BBQ)", ru: "Шашлык из свинины" },
  "картофель фри": { hy: "Կարտոֆիլ ֆրի", en: "French Fries", ru: "Картофель фри" },
  "севанская форель": { hy: "Իշխան ձուկ", en: "Ishkhan (Sevan Trout)", ru: "Севанская форель" },
  "ишхан": { hy: "Իշխան ձուկ", en: "Ishkhan (Sevan Trout)", ru: "Ишхан" },
  "вино": { hy: "Գինի", en: "Wine", ru: "Вино" },
  "пиво": { hy: "Գարեջուր", en: "Beer", ru: "Пиво" },
  "водка": { hy: "Օղի", en: "Vodka", ru: "Водка" },
  "коньяк": { hy: "Կոնյակ", en: "Armenian Cognac", ru: "Коньяк" },
  "сок": { hy: "Հյութ", en: "Juice", ru: "Сок" },

  // English terms
  "pork khorovats": { hy: "Խոզի խորոված", en: "Pork Khorovats", ru: "Шашлык из свинины" },
  "pork bbq": { hy: "Խոզի խորոված", en: "Pork BBQ", ru: "Шашлык из свинины" },
  "pork barbecue": { hy: "Խոզի խորոված", en: "Pork Barbecue", ru: "Шашлык из свинины" },
  "beef khorovats": { hy: "Տավարի խորոված", en: "Beef Khorovats", ru: "Шашлык из говядины" },
  "chicken khorovats": { hy: "Հավի խորոված", en: "Chicken Khorovats", ru: "Шашлык из курицы" },
  "khachapuri": { hy: "Խաչապուրի", en: "Khachapuri", ru: "Хачапури" },
  "khash": { hy: "Խաշ", en: "Khash", ru: "Хаш" },
  "dolma": { hy: "Տոլմա", en: "Dolma", ru: "Долма" },
  "salad": { hy: "Աղցան", en: "Salad", ru: "Салат" },
  "summer salad": { hy: "Ամառային աղցան", en: "Summer Salad", ru: "Летний салат" },
  "caesar salad": { hy: "Կեսար աղցան", en: "Caesar Salad", ru: "Салат Цезарь" },
  "french fries": { hy: "Կարտոֆիլ ֆրի", en: "French Fries", ru: "Картофель фри" },
  "wine": { hy: "Գինի", en: "Wine", ru: "Вино" },
  "beer": { hy: "Գարեջուր", en: "Beer", ru: "Пиво" },
  "vodka": { hy: "Օղի", en: "Vodka", ru: "Водка" },
  "juice": { hy: "Հյութ", en: "Juice", ru: "Сок" }
};

const fetchGoogleTranslate = async (text: string, fromLang: string, toLang: string): Promise<string | null> => {
  try {
    // Use the server-side proxy to avoid CORS issues with translate.googleapis.com
    const url = `/api/translate?q=${encodeURIComponent(text.trim())}&sl=${fromLang}&tl=${toLang}`;
    const res = await axios.get(url, { timeout: 5000 });
    if (res.data && Array.isArray(res.data[0])) {
      const parts = res.data[0].map((part: any) => part[0]).filter(Boolean);
      const full = parts.join("").trim();
      if (full) return full;
    }
  } catch (e) { }
  return null;
};

const isScriptValidForLang = (text: string, targetLang: LangKey): boolean => {
  if (!text || !text.trim()) return true;
  if (targetLang === 'ru') return /[\u0400-\u04FF]/.test(text);
  if (targetLang === 'hy') return /[\u0530-\u058F]/.test(text);
  if (targetLang === 'en') return /[a-zA-Z]/.test(text);
  return true;
};

const translateSingleDish = async (dishName: string, fromLang: LangKey, toLang: LangKey): Promise<string> => {
  const cleanKey = dishName.trim().toLowerCase();

  // 1. Check custom culinary glossary
  if (DISH_GLOSSARY[cleanKey] && DISH_GLOSSARY[cleanKey][toLang]) {
    return DISH_GLOSSARY[cleanKey][toLang];
  }

  // 2. Try Google Translate GTX API (High Precision)
  const gtxTrans = await fetchGoogleTranslate(dishName, fromLang, toLang);
  if (gtxTrans && isScriptValidForLang(gtxTrans, toLang)) {
    return gtxTrans.charAt(0).toUpperCase() + gtxTrans.slice(1);
  }

  // 3. Fallback to MyMemory API with strict script validation
  try {
    const res = await axios.get(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(dishName.trim())}&langpair=${fromLang}|${toLang}`, { timeout: 3000 });
    const trans = res.data?.responseData?.translatedText;
    if (trans && trans !== "NO QUERY SPECIFIED" && !trans.includes("MYMEMORY WARNING") && isScriptValidForLang(trans, toLang)) {
      return trans.charAt(0).toUpperCase() + trans.slice(1);
    }
  } catch (e) { }

  return "";
};

const translateDishList = async (fullText: string, fromLang: LangKey, toLang: LangKey): Promise<string> => {
  if (!fullText.trim()) return "";
  const items = fullText.split(/,|\n/).map(s => s.trim()).filter(Boolean);
  if (items.length === 0) return "";

  const translatedItems = await Promise.all(
    items.map(item => translateSingleDish(item, fromLang, toLang))
  );

  return translatedItems.filter(Boolean).join(", ");
};

export default function DashboardOffers() {
  const { currentUser } = useAuth();
  const { t, locale } = useI18n();
  const offersT = (t as any).dashboard?.offers || {};

  const [catalogTab, setCatalogTab] = useState<"dishes" | "sets" | "packages">("dishes");
  const [activePlan, setActivePlan] = useState<string>("starter");
  const [offers, setOffers] = useState<Offer[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [hasInclusions, setHasInclusions] = useState<boolean>(false);
  const [isTranslating, setIsTranslating] = useState<boolean>(false);

  // Selectable primary language state
  const [primaryLang, setPrimaryLang] = useState<LangKey>('hy');

  // Custom dropdown open states & refs
  const [isLocationOpen, setIsLocationOpen] = useState(false);
  const [isAtmosphereOpen, setIsAtmosphereOpen] = useState(false);
  const [isCuisineOpen, setIsCuisineOpen] = useState(false);
  const [isEntertainmentOpen, setIsEntertainmentOpen] = useState(false);

  const locationRef = useRef<HTMLDivElement>(null);
  const atmosphereRef = useRef<HTMLDivElement>(null);
  const cuisineRef = useRef<HTMLDivElement>(null);
  const entertainmentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (locationRef.current && !locationRef.current.contains(event.target as Node)) {
        setIsLocationOpen(false);
      }
      if (atmosphereRef.current && !atmosphereRef.current.contains(event.target as Node)) {
        setIsAtmosphereOpen(false);
      }
      if (cuisineRef.current && !cuisineRef.current.contains(event.target as Node)) {
        setIsCuisineOpen(false);
      }
      if (entertainmentRef.current && !entertainmentRef.current.contains(event.target as Node)) {
        setIsEntertainmentOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Listen for plan updates
  useEffect(() => {
    const handlePlanUpdate = () => {
      const demoPlan = window.localStorage.getItem("demo_active_plan");
      if (demoPlan) setActivePlan(demoPlan);
    };
    handlePlanUpdate();
    window.addEventListener("plan_updated", handlePlanUpdate);
    return () => window.removeEventListener("plan_updated", handlePlanUpdate);
  }, []);

  useEffect(() => {
    const loadPlan = async () => {
      if (typeof window !== "undefined") {
        const demoPlan = window.localStorage.getItem("demo_active_plan");
        if (demoPlan) {
          setActivePlan(demoPlan);
          return;
        }
      }
      try {
        const token = typeof window !== "undefined" ? window.localStorage.getItem("token") : null;
        if (token) {
          const subRes = await axios.get(`${getApiUrl()}/subscriptions/business/me`, { headers: { Authorization: `Bearer ${token}` } });
          if (subRes.data?.success && subRes.data.data?.plan) {
            setActivePlan(subRes.data.data.plan);
            return;
          }
        }
      } catch { }

      if (typeof window !== "undefined") {
        const profilesStr = window.localStorage.getItem("treeo-business-profiles");
        if (profilesStr) {
          try {
            const profiles = JSON.parse(profilesStr);
            const myProfile = profiles.find((p: any) => p.ownerUsername === currentUser?.username);
            if (myProfile && (myProfile.plan || myProfile.subscriptionPlan)) {
              setActivePlan(myProfile.plan || myProfile.subscriptionPlan);
            }
          } catch (e) { }
        }
      }
    };
    loadPlan();
  }, [currentUser]);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [businessMenu, setBusinessMenu] = useState<any[]>([]);
  const [showMenuPicker, setShowMenuPicker] = useState(false);
  const packageImageInputRef = useRef<HTMLInputElement>(null);
  const [formData, setFormData] = useState({
    packageName: "",
    pricingMode: "per_person" as OfferPricingMode,
    pricePerPerson: 15000 as number | string,
    minGuests: 20 as number | string,
    maxGuests: 200 as number | string,
    pax: 20 as number | string,
    price: 0 as number | string,
    image: "",
    description: "",
    location: "",
    atmosphere: "family",
    cuisine: "armenian",
    entertainment: "none",
    amenities: [] as string[],
    foodItems: [] as SeatFoodItem[],
    extraServices: [] as SeatExtraService[],
    dishesString: "",
    dishesEnString: "",
    dishesRuString: "",
    inclusionsString: ""
  });

  const previousPrimaryText = useRef<string>("");

  // Synchronous auto-translation & real-time clearing effect
  useEffect(() => {
    const getPrimaryValue = () => {
      if (primaryLang === 'hy') return formData.dishesString;
      if (primaryLang === 'en') return formData.dishesEnString;
      if (primaryLang === 'ru') return formData.dishesRuString;
      return "";
    };

    const text = getPrimaryValue();

    // If primary text is empty (user cleared text), synchronously clear non-primary fields immediately!
    if (!text.trim()) {
      previousPrimaryText.current = "";
      setFormData(prev => {
        const next = { ...prev };
        if (primaryLang !== 'hy') next.dishesString = "";
        if (primaryLang !== 'en') next.dishesEnString = "";
        if (primaryLang !== 'ru') next.dishesRuString = "";
        return next;
      });
      return;
    }

    if (text === previousPrimaryText.current) return;

    const timer = setTimeout(async () => {
      try {
        setIsTranslating(true);
        previousPrimaryText.current = text;

        if (primaryLang === 'hy') {
          const [enText, ruText] = await Promise.all([
            translateDishList(text, 'hy', 'en'),
            translateDishList(text, 'hy', 'ru')
          ]);
          setFormData(prev => ({
            ...prev,
            dishesEnString: enText || "",
            dishesRuString: ruText || ""
          }));
        } else if (primaryLang === 'en') {
          const [hyText, ruText] = await Promise.all([
            translateDishList(text, 'en', 'hy'),
            translateDishList(text, 'en', 'ru')
          ]);
          setFormData(prev => ({
            ...prev,
            dishesString: hyText || "",
            dishesRuString: ruText || ""
          }));
        } else if (primaryLang === 'ru') {
          const [hyText, enText] = await Promise.all([
            translateDishList(text, 'ru', 'hy'),
            translateDishList(text, 'ru', 'en')
          ]);
          setFormData(prev => ({
            ...prev,
            dishesString: hyText || "",
            dishesEnString: enText || ""
          }));
        }
      } catch (err) {
        console.error("Auto-translation failed", err);
      } finally {
        setIsTranslating(false);
      }
    }, 450);

    return () => clearTimeout(timer);
  }, [formData.dishesString, formData.dishesEnString, formData.dishesRuString, primaryLang]);

  // Language script validation helper
  const validateLanguageScript = (langKey: LangKey, text: string): string | null => {
    if (!text || !text.trim()) return null;

    if (langKey === 'hy') {
      const hasLatin = /[a-zA-Z]/.test(text);
      const hasCyrillic = /[\u0400-\u04FF]/.test(text);
      if (hasLatin || hasCyrillic) {
        return "Տառերը չեն համապատասխանում հայերենին (օգտագործեք հայերեն տառեր)";
      }
    } else if (langKey === 'en') {
      const hasArmenian = /[\u0530-\u058F]/.test(text);
      const hasCyrillic = /[\u0400-\u04FF]/.test(text);
      if (hasArmenian || hasCyrillic) {
        return "Տառերը չեն համապատասխանում անգլերենին (օգտագործեք անգլերեն/լատինատառ)";
      }
    } else if (langKey === 'ru') {
      const hasArmenian = /[\u0530-\u058F]/.test(text);
      const hasLatin = /[a-zA-Z]/.test(text);
      if (hasArmenian || hasLatin) {
        return "Տառերը չեն համապատասխանում ռուսերենին (օգտագործեք ռուսերեն/կիրիլիցա տառեր)";
      }
    }
    return null;
  };

  const [businessId, setBusinessId] = useState<string | null>(null);
  const [locations, setLocations] = useState<any[]>([]);

  const fetchOffers = async () => {
    try {
      setLoading(true);
      const token = typeof window !== "undefined" ? window.localStorage.getItem("token") : null;
      if (!token) {
        setLoading(false);
        return;
      }
      const h = { headers: { Authorization: `Bearer ${token}` } };

      let bId = businessId || (currentUser as any)?.businessId || (currentUser as any)?.business?._id;
      let myBiz: any = null;
      if (!bId) {
        const bizRes = await axios.get(`${getApiUrl()}/businesses/me/all`, h);
        myBiz = bizRes.data?.data?.[0] || null;
        bId = myBiz?._id;
      }

      if (bId) {
        setBusinessId(bId);
        // Fetch locations, full business menu for 1-click dish import, and offers
        const [locRes, res, fullBizRes] = await Promise.all([
          axios.get(`${getApiUrl()}/businesses/${bId}/locations`),
          axios.get(`${getApiUrl()}/offers/business/${bId}`),
          myBiz ? Promise.resolve({ data: { data: myBiz } }) : axios.get(`${getApiUrl()}/businesses/${bId}`).catch(() => ({ data: { data: null } })),
        ]);
        setLocations(locRes.data.data || []);
        setOffers(res.data.data || []);
        setBusinessMenu(Array.isArray(fullBizRes.data?.data?.menu) ? fullBizRes.data.data.menu : []);
      }
    } catch (err) {
      console.error("Failed to fetch offers", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOffers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser]);

  useEffect(() => {
    if (isModalOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "unset";
    }
    return () => {
      document.body.style.overflow = "unset";
    };
  }, [isModalOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!businessId) return;

    if (!formData.location) {
      alert(offersT.selectLocationPlaceholder || "Խնդրում ենք ընտրել հասցեն");
      return;
    }

    try {
      const seatPrice = Math.max(0, Number(formData.pricePerPerson) || 0);
      const minG = Math.max(1, Number(formData.minGuests) || 10);
      const maxG = Math.max(minG, Number(formData.maxGuests) || Math.max(minG, 200));
      const cleanFoodItems = formData.foodItems
        .filter((f) => f && f.name.trim())
        .map((f, idx) => ({
          ...f,
          id: f.id || `food-${idx + 1}`,
          name: f.name.trim(),
          unitPriceDelta: Math.max(0, Number(f.unitPriceDelta) || 0),
          maxQty: Math.max(1, Number(f.maxQty) || 3),
        }));
      const cleanServices = formData.extraServices
        .filter((s) => s && s.name.trim())
        .map((s, idx) => ({
          ...s,
          id: s.id || `svc-${idx + 1}`,
          name: s.name.trim(),
          price: Math.max(0, Number(s.price) || 0),
        }));

      const manualDishes = formData.dishesString.split(",").map((s) => s.trim()).filter(Boolean);
      const resolvedDishes = cleanFoodItems.length > 0 ? cleanFoodItems.map((f) => f.name) : manualDishes;
      const manualInclusions = hasInclusions ? formData.inclusionsString.split(",").map((s) => s.trim()).filter(Boolean) : [];
      const resolvedInclusions = cleanServices.length > 0 ? cleanServices.map((s) => s.name) : manualInclusions;

      if (resolvedDishes.length === 0) {
        alert(
          locale === "hy"
            ? "Ավելացրեք առնվազն մեկ ուտեստ փաթեթի կազմի մեջ"
            : locale === "ru"
              ? "Добавьте хотя бы одно блюдо в состав пакета"
              : "Please add at least one dish to the package"
        );
        return;
      }

      const token = typeof window !== "undefined" ? window.localStorage.getItem("token") : null;
      const payload = {
        businessId,
        packageName: formData.packageName,
        pricingMode: formData.pricingMode,
        pricePerPerson: formData.pricingMode === "per_person" ? seatPrice : 0,
        minGuests: formData.pricingMode === "per_person" ? minG : Math.max(1, Number(formData.pax) || 1),
        maxGuests: formData.pricingMode === "per_person" ? maxG : Math.max(1, Number(formData.pax) || 1),
        image: formData.image || undefined,
        description: formData.description.trim() || undefined,
        foodItems: cleanFoodItems,
        extraServices: cleanServices,
        pax: formData.pricingMode === "per_person" ? minG : Math.max(1, Number(formData.pax) || 1),
        price: formData.pricingMode === "per_person" ? seatPrice * minG : Math.max(0, Number(formData.price) || 0),
        location: formData.location,
        atmosphere: formData.atmosphere,
        cuisine: formData.cuisine,
        entertainment: formData.entertainment,
        amenities: formData.amenities,
        dishes: resolvedDishes,
        dishesEn: formData.dishesEnString.split(',').map(s => s.trim()).filter(Boolean),
        dishesRu: formData.dishesRuString.split(',').map(s => s.trim()).filter(Boolean),
        inclusions: resolvedInclusions,
      };

      if (editingId) {
        await axios.put(`${getApiUrl()}/offers/${editingId}`, payload, { headers: { Authorization: `Bearer ${token}` } });
      } else {
        await axios.post(`${getApiUrl()}/offers`, payload, { headers: { Authorization: `Bearer ${token}` } });
      }

      setIsModalOpen(false);
      fetchOffers();
    } catch (err: any) {
      console.error("Failed to save offer", err.response?.data ? JSON.stringify(err.response?.data) : err.message);
      alert(err.response?.data?.error || "Failed to save offer");
    }
  };

  const executeDelete = async (id: string) => {
    try {
      const token = typeof window !== "undefined" ? window.localStorage.getItem("token") : null;
      await axios.delete(`${getApiUrl()}/offers/${id}`, { headers: { Authorization: `Bearer ${token}` } });
      fetchOffers();
    } catch (err) {
      console.error("Failed to delete offer", err);
    }
  };

  const handleDelete = (id: string) => {
    setDeleteTargetId(id);
  };

  const openAddModal = () => {
    setEditingId(null);
    setHasInclusions(false);
    setShowMenuPicker(false);
    previousPrimaryText.current = "";
    setPrimaryLang('hy');
    setFormData({
      packageName: "",
      pricingMode: "per_person",
      pricePerPerson: 15000,
      minGuests: 20,
      maxGuests: 200,
      pax: 20,
      price: 0,
      image: "",
      description: "",
      location: locations.length > 0 ? locations[0].address : "",
      atmosphere: "family",
      cuisine: "armenian",
      entertainment: "none",
      amenities: [],
      foodItems: [],
      extraServices: [],
      dishesString: "",
      dishesEnString: "",
      dishesRuString: "",
      inclusionsString: ""
    });
    setIsModalOpen(true);
  };

  const openEditModal = (offer: Offer) => {
    setEditingId(offer._id);
    setShowMenuPicker(false);
    const hasInc = Boolean(offer.inclusions && offer.inclusions.length > 0);
    setHasInclusions(hasInc);
    const dishesArm = Array.isArray(offer.dishes) ? offer.dishes.join(", ") : "";
    previousPrimaryText.current = dishesArm;
    const isPerPerson =
      offer.pricingMode === "per_person" ||
      (offer.pricingMode !== "flat_package" && (Number(offer.pricePerPerson) || 0) > 0);
    const fallbackFoodItems: SeatFoodItem[] =
      Array.isArray(offer.foodItems) && offer.foodItems.length > 0
        ? offer.foodItems.map((f, idx) => ({
            ...f,
            id: f.id || `food-${idx + 1}`,
            removable: f.removable !== false,
            maxQty: f.maxQty || 3,
            priceUnit: f.priceUnit === "fixed" ? "fixed" : "per_person",
            unitPriceDelta: Number(f.unitPriceDelta) || 0,
          }))
        : (offer.dishes || []).map((name, idx) => ({
            id: `food-${idx + 1}`,
            name,
            includedByDefault: true,
            removable: true,
            maxQty: 3,
            priceUnit: "per_person",
            unitPriceDelta: 0,
          }));

    setFormData({
      packageName: offer.packageName || "",
      pricingMode: isPerPerson ? "per_person" : "flat_package",
      pricePerPerson: offer.pricePerPerson || 0,
      minGuests: offer.minGuests || offer.pax || 10,
      maxGuests: offer.maxGuests || Math.max(offer.minGuests || offer.pax || 10, 200),
      pax: offer.pax || 1,
      price: offer.price || 0,
      image: offer.image || "",
      description: offer.description || "",
      location: offer.location || (locations.length > 0 ? locations[0].address : ""),
      atmosphere: offer.atmosphere || "family",
      cuisine: offer.cuisine || "armenian",
      entertainment: offer.entertainment || "none",
      amenities: offer.amenities || [],
      foodItems: fallbackFoodItems,
      extraServices: Array.isArray(offer.extraServices) ? offer.extraServices : [],
      dishesString: dishesArm,
      dishesEnString: Array.isArray(offer.dishesEn) ? offer.dishesEn.join(", ") : "",
      dishesRuString: Array.isArray(offer.dishesRu) ? offer.dishesRu.join(", ") : "",
      inclusionsString: Array.isArray(offer.inclusions) ? offer.inclusions.join(", ") : ""
    });
    setIsModalOpen(true);
  };

  const addDishFromMenu = (dish: any) => {
    const id = `food-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newItem: SeatFoodItem = {
      id,
      name: String(dish.name || "").trim(),
      category: dish.category || undefined,
      weight: dish.weight || undefined,
      image: dish.image || undefined,
      includedByDefault: true,
      removable: true,
      maxQty: 3,
      priceUnit: "per_person",
      unitPriceDelta: Math.max(0, Number(dish.specialPrice ?? dish.price) || 0),
    };
    setFormData((prev) => ({
      ...prev,
      foodItems: [...prev.foodItems, newItem],
    }));
  };

  const addEmptyFoodItem = () => {
    const id = `food-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setFormData((prev) => ({
      ...prev,
      foodItems: [
        ...prev.foodItems,
        {
          id,
          name: "",
          includedByDefault: true,
          removable: true,
          maxQty: 3,
          priceUnit: "per_person",
          unitPriceDelta: 1500,
        },
      ],
    }));
  };

  const addServicePreset = (kind: OfferServiceKind) => {
    const tpl = SERVICE_PRESET_TEMPLATES.find((t) => t.kind === kind) || SERVICE_PRESET_TEMPLATES[5];
    const id = `svc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const defaultName =
      locale === "ru" ? tpl.defaultName.ru : locale === "en" ? tpl.defaultName.en : tpl.defaultName.hy;
    setFormData((prev) => ({
      ...prev,
      extraServices: [
        ...prev.extraServices,
        {
          id,
          name: defaultName,
          kind: tpl.kind,
          price: tpl.suggestedPrice,
          pricingType: tpl.defaultPricingType,
          description: "",
        },
      ],
    }));
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-[hsl(var(--primary))] border-t-transparent"></div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <MenuLoyaltySettingsCard businessId={businessId} />

      {/* Top Tabs Switcher: Dishes / Sets / Banquet Packages */}
      <div className="flex flex-wrap items-center gap-2 p-1.5 rounded-2xl bg-[hsl(var(--muted))]/40 border border-[hsl(var(--border))] w-fit">
        <button
          type="button"
          onClick={() => setCatalogTab("dishes")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
            catalogTab === "dishes"
              ? "bg-emerald-500 text-white shadow-md shadow-emerald-500/20"
              : "text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
          }`}
        >
          <Utensils className="w-4 h-4" />
          <span>{locale === "hy" ? "Ուտեստներ (Մենյու)" : locale === "ru" ? "Блюда (Меню)" : "Dishes Menu"}</span>
        </button>

        <button
          type="button"
          onClick={() => setCatalogTab("sets")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
            catalogTab === "sets"
              ? "bg-amber-500 text-white shadow-md shadow-amber-500/20"
              : "text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>{locale === "hy" ? "Սեթեր" : locale === "ru" ? "Сеты" : "Combo Sets"}</span>
        </button>

        <button
          type="button"
          onClick={() => setCatalogTab("packages")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
            catalogTab === "packages"
              ? "bg-[hsl(var(--foreground))] text-[hsl(var(--background))] shadow-md"
              : "text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
          }`}
        >
          <Briefcase className="w-4 h-4" />
          <span>{locale === "hy" ? "Հատուկ Փաթեթներ" : locale === "ru" ? "Банкетные пакеты" : "Banquet Offers"}</span>
        </button>
      </div>

      {catalogTab === "dishes" && <MenuSetsManager mode="dishes" businessId={businessId} />}
      {catalogTab === "sets" && <MenuSetsManager mode="sets" businessId={businessId} />}

      {catalogTab === "packages" && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold tracking-tight">
                {locale === "hy"
                  ? "Միջոցառման և աթոռավճարով փաթեթներ"
                  : locale === "ru"
                    ? "Банкетные и посадочные пакеты"
                    : offersT.pageTitle || "Banquet & Seat Packages"}
              </h2>
              <p className="text-sm text-[hsl(var(--muted-foreground))]">
                {locale === "hy"
                  ? "Ստեղծեք մարդավճարով (աթոռավճարով) կամ ֆիքսված փաթեթներ․ հաճախորդները կարող են դիտել, փոփոխել սնունդը, ավելացնել ծառայություններ և տեսնել գինը։"
                  : locale === "ru"
                    ? "Создавайте пакеты с оплатой за гостя: клиенты смогут менять блюда, добавлять услуги (фото, декор и др.) и видеть итоговую цену."
                    : offersT.pageSub || "Create per-seat event packages where guests customize dishes & services with live pricing."}
              </p>
            </div>
            <button
              onClick={openAddModal}
              className="btn-primary py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 whitespace-nowrap text-sm font-medium cursor-pointer"
            >
              <Plus className="h-4 w-4" />{" "}
              {locale === "hy" ? "Ստեղծել Փաթեթ" : offersT.addPackage || "Add Package"}
            </button>
          </div>

      {offers.length === 0 ? (
        <div className="rounded-2xl border border-[hsl(var(--border))] border-dashed p-12 text-center bg-[hsl(var(--muted))]/20">
          <Utensils className="mx-auto h-10 w-10 text-[hsl(var(--muted-foreground))] mb-4" />
          <h3 className="text-lg font-semibold mb-2">{offersT.emptyTitle || "No packages yet"}</h3>
          <p className="text-[hsl(var(--muted-foreground))] max-w-sm mx-auto mb-6">
            {locale === "hy"
              ? "Ավելացրեք ձեր առաջին աթոռավճարով կամ միջոցառման փաթեթը, որպեսզի հաճախորդները տեսնեն պայմանները և գովազդեք առաջին էջում։"
              : offersT.emptySub || "Add your first event or seat-based package."}
          </p>
          <button onClick={openAddModal} className="btn-primary py-2 px-4 rounded-xl inline-flex items-center gap-2 cursor-pointer">
            <Plus className="h-4 w-4" /> {offersT.addFirstPackage || "Add Your First Package"}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {offers.map((offer) => {
            const isPerPerson =
              offer.pricingMode === "per_person" ||
              (offer.pricingMode !== "flat_package" && (Number(offer.pricePerPerson) || 0) > 0);
            const displayPrice = isPerPerson ? Number(offer.pricePerPerson) || 0 : Number(offer.price) || 0;
            const foodList =
              Array.isArray(offer.foodItems) && offer.foodItems.length > 0
                ? offer.foodItems.map((f) => f.name)
                : offer.dishes || [];
            const serviceList =
              Array.isArray(offer.extraServices) && offer.extraServices.length > 0
                ? offer.extraServices
                : [];
            const guestLabel = isPerPerson
              ? `${offer.minGuests || offer.pax || 10}–${offer.maxGuests || 200} ${locale === "hy" ? "անձ" : locale === "ru" ? "гостей" : "guests"}`
              : `${offer.pax} ${offer.pax === 1 ? (offersT.person || "Person") : (offersT.persons || "Persons")}`;

            return (
            <div key={offer._id} className="relative group rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] overflow-hidden shadow-sm transition-all hover:border-[hsl(var(--primary))]/30 hover:shadow-md flex flex-col justify-between">
              <div>
                {offer.image && (
                  <div className="h-36 w-full relative overflow-hidden bg-[hsl(var(--muted))]/40 border-b border-[hsl(var(--border))]">
                    <img src={offer.image} alt={offer.packageName} className="w-full h-full object-cover" />
                    <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-black/65 text-white backdrop-blur-sm">
                      {isPerPerson
                        ? locale === "hy" ? "Աթոռավճարով փաթեթ" : locale === "ru" ? "Оплата за гостя" : "Per-Seat Package"
                        : locale === "hy" ? "Ֆիքսված փաթեթ" : locale === "ru" ? "Фикс. пакет" : "Fixed Package"}
                    </span>
                  </div>
                )}

                <div className="p-5">
                  <div className="flex justify-between items-start gap-2 mb-3">
                    <div>
                      {!offer.image && (
                        <span className="inline-block mb-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                          {isPerPerson
                            ? locale === "hy" ? "Աթոռավճարով փաթեթ" : locale === "ru" ? "Оплата за гостя" : "Per-Seat Package"
                            : locale === "hy" ? "Ֆիքսված փաթեթ" : locale === "ru" ? "Фикс. пакет" : "Fixed Package"}
                        </span>
                      )}
                      <h3 className="font-semibold text-lg leading-snug">{offer.packageName}</h3>
                      {offer.description && (
                        <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1 line-clamp-2">{offer.description}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => openEditModal(offer)}
                        title={offersT.editModalTitle || "Edit"}
                        className="text-amber-500 hover:text-amber-700 p-1.5 bg-amber-500/10 hover:bg-amber-500/20 rounded-lg cursor-pointer transition-colors"
                      >
                        <Edit2 className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => handleDelete(offer._id)}
                        title={offersT.deleteConfirmBtn || "Delete"}
                        className="text-red-500 hover:text-red-700 p-1.5 bg-red-500/10 hover:bg-red-500/20 rounded-lg cursor-pointer transition-colors"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-3 text-sm text-[hsl(var(--muted-foreground))]">
                    {/* Price, Pax & Atmosphere Header Badges */}
                    <div className="flex items-center justify-between gap-2 flex-wrap pt-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 font-bold border border-emerald-500/20 text-xs">
                          <Tag className="h-3.5 w-3.5 text-emerald-500" />
                          <span>
                            {displayPrice.toLocaleString()} AMD{isPerPerson ? (locale === "hy" ? " / 1 անձ" : locale === "ru" ? " / гость" : " / seat") : ""}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[hsl(var(--muted))] text-[hsl(var(--foreground))] font-semibold text-xs border border-[hsl(var(--border))]">
                          <Users className="h-3.5 w-3.5 text-[hsl(var(--muted-foreground))]" />
                          <span>{guestLabel}</span>
                        </div>
                      </div>

                      {offer.atmosphere && (
                        <span className="text-[11px] font-semibold px-2.5 py-1 rounded-xl bg-[hsl(var(--muted))]/60 border border-[hsl(var(--border))] text-[hsl(var(--foreground))]">
                          {offer.atmosphere === 'family'
                            ? `👨‍👩‍👧‍👦 ${offersT.atmosphereFamily || 'Ընտանեկան'}`
                            : offer.atmosphere === 'friends'
                              ? `👥 ${offersT.atmosphereFriends || 'Ընկերական'}`
                              : offer.atmosphere === 'romantic'
                                ? `💖 ${offersT.atmosphereRomantic || 'Ռոմանտիկ'}`
                                : `⚡ ${offersT.atmosphereActive || 'Ակտիվ'}`}
                        </span>
                      )}
                    </div>

                    {/* Styled Location Badge */}
                    <div className="flex items-center gap-2 text-xs bg-[hsl(var(--muted))]/40 border border-[hsl(var(--border))]/80 px-3 py-2 rounded-xl" title={offer.location}>
                      <div className="p-1 rounded-lg bg-[hsl(var(--primary))]/10 text-[hsl(var(--primary))] shrink-0">
                        <MapPin className="w-3.5 h-3.5" />
                      </div>
                      <span className="truncate font-semibold text-[hsl(var(--foreground))] text-xs">
                        {offer.location}
                      </span>
                    </div>

                    {/* Dishes Summary */}
                    <div className="mt-2 pt-2.5 border-t border-[hsl(var(--border))]/60 space-y-1.5">
                      <p className="font-bold text-[11px] uppercase tracking-wider text-[hsl(var(--muted-foreground))] flex items-center gap-1.5">
                        <Utensils className="w-3 h-3 text-[hsl(var(--primary))]" />
                        <span>
                          {locale === "hy" ? `Մենյուի կազմ (${foodList.length})` : `${offersT.dishesHeading || "Dishes"} (${foodList.length})`}
                        </span>
                      </p>
                      <p className="line-clamp-2 text-xs font-medium text-[hsl(var(--foreground))] bg-[hsl(var(--muted))]/20 p-2 rounded-lg border border-[hsl(var(--border))]/40">
                        {foodList.join(', ')}
                      </p>
                    </div>

                    {/* Extra Services Summary */}
                    {(serviceList.length > 0 || (offer.inclusions && offer.inclusions.length > 0)) && (
                      <div className="pt-2 border-t border-[hsl(var(--border))]/40 space-y-1.5">
                        <p className="font-bold text-[11px] uppercase tracking-wider text-[hsl(var(--muted-foreground))]">
                          {locale === "hy" ? "Լրացուցիչ ծառայություններ" : offersT.inclusionsLabel || "Services & Inclusions"}
                        </p>
                        {serviceList.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {serviceList.slice(0, 4).map((svc) => (
                              <span
                                key={svc.id}
                                className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-[hsl(var(--muted))]/60 text-[hsl(var(--foreground))] border border-[hsl(var(--border))]"
                              >
                                {svc.name} · {Number(svc.price || 0).toLocaleString()} ֏
                              </span>
                            ))}
                          </div>
                        ) : (
                          <p className="line-clamp-2 text-xs">{offer.inclusions.join(', ')}</p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Card Action Footer: Explore Page + Advertise on Homepage */}
              <div className="px-5 py-3 border-t border-[hsl(var(--border))] bg-[hsl(var(--muted))]/20 flex items-center justify-between gap-2 flex-wrap">
                <Link
                  href={`/packages/${offer._id}`}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[hsl(var(--foreground))] hover:text-emerald-600 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>{locale === "hy" ? "Բացել փաթեթի էջը" : locale === "ru" ? "Страница пакета" : "View Package Page"}</span>
                </Link>
                <Link
                  href={`/dashboard/ads?promotePackage=${offer._id}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 hover:bg-emerald-500 hover:text-white transition-all"
                >
                  <Megaphone className="w-3.5 h-3.5" />
                  <span>{locale === "hy" ? "Գովազդել առաջին էջում" : locale === "ru" ? "Продвигать на главной" : "Promote on Homepage"}</span>
                </Link>
              </div>
            </div>
          );})}
        </div>
      )}
        </div>
      )}

      {isModalOpen && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-[hsl(var(--card))] border border-[hsl(var(--border))] rounded-2xl shadow-2xl w-full max-w-4xl max-h-[92vh] overflow-hidden flex flex-col animate-scale-in">
            <div className="px-6 py-4 border-b border-[hsl(var(--border))] flex justify-between items-center bg-[hsl(var(--muted))]/30">
              <h3 className="text-lg font-semibold">{editingId ? (offersT.editModalTitle || "Edit Package") : (offersT.createModalTitle || "Create Package")}</h3>
              <button onClick={() => setIsModalOpen(false)} className="text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] text-2xl leading-none cursor-pointer">&times;</button>
            </div>
            <div className="p-6 overflow-y-auto">
              <form id="offerForm" onSubmit={handleSubmit} className="space-y-5">
                {/* Package Cover Image + Name & Pricing Mode */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                  <div className="md:col-span-4 space-y-2">
                    <label className="block text-xs font-bold uppercase tracking-wider text-[hsl(var(--muted-foreground))]">
                      {locale === "hy" ? "Փաթեթի նկար" : locale === "ru" ? "Фото пакета" : "Package Cover"}
                    </label>
                    <div className="flex items-center gap-3">
                      <div
                        onClick={() => packageImageInputRef.current?.click()}
                        className="w-24 h-24 rounded-2xl border-2 border-dashed border-[hsl(var(--border))] hover:border-emerald-500 transition-colors flex items-center justify-center overflow-hidden bg-[hsl(var(--muted))]/30 cursor-pointer shrink-0 relative"
                      >
                        {formData.image ? (
                          <img src={formData.image} alt="Package cover" className="w-full h-full object-cover" />
                        ) : (
                          <div className="text-center p-2">
                            <ImagePlus className="w-5 h-5 mx-auto text-[hsl(var(--muted-foreground))]" />
                            <span className="text-[10px] text-[hsl(var(--muted-foreground))] block mt-1">
                              {locale === "hy" ? "Ներբեռնել" : "Upload"}
                            </span>
                          </div>
                        )}
                      </div>
                      <input
                        ref={packageImageInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          try {
                            const compressed = await compressOfferImage(file);
                            setFormData((prev) => ({ ...prev, image: compressed }));
                          } catch {}
                        }}
                      />
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <input
                          type="text"
                          placeholder="URL..."
                          value={formData.image.startsWith("data:") ? "" : formData.image}
                          onChange={(e) => setFormData({ ...formData, image: e.target.value })}
                          className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3 py-1.5 text-xs outline-none focus:border-emerald-500"
                        />
                        {formData.image && (
                          <button
                            type="button"
                            onClick={() => setFormData({ ...formData, image: "" })}
                            className="text-[11px] text-red-500 hover:underline cursor-pointer"
                          >
                            {locale === "hy" ? "Հեռացնել նկարը" : "Remove photo"}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="md:col-span-8 space-y-3">
                    <div>
                      <label className="block text-sm font-medium mb-1">
                        {offersT.packageNameLabel || (locale === "hy" ? "Փաթեթի անվանումը" : "Package Name")}
                      </label>
                      <input
                        required
                        type="text"
                        placeholder={locale === "hy" ? "օր․ Հարսանեկան կամ Տոնական աթոռավճար 15,000 ֏" : offersT.packageNamePlaceholder || "e.g. Classic Banquet Per-Seat"}
                        value={formData.packageName}
                        onChange={e => setFormData({ ...formData, packageName: e.target.value })}
                        className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-4 py-2.5 text-sm outline-none focus:border-[hsl(var(--primary))] transition-colors"
                      />
                    </div>

                    {/* Pricing Mode Switcher */}
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-[hsl(var(--muted-foreground))] mb-1.5">
                        {locale === "hy" ? "Հաշվարկի ձևաչափ" : locale === "ru" ? "Тип тарифа" : "Pricing Format"}
                      </label>
                      <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[hsl(var(--muted))]/40 border border-[hsl(var(--border))]">
                        <button
                          type="button"
                          onClick={() => setFormData({ ...formData, pricingMode: "per_person" })}
                          className={`px-3 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            formData.pricingMode === "per_person"
                              ? "bg-emerald-500 text-white shadow-sm"
                              : "text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
                          }`}
                        >
                          {locale === "hy" ? "Մարդավճարով (1 անձ)" : locale === "ru" ? "За человека (посадка)" : "Per Person (Seat Fee)"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setFormData({ ...formData, pricingMode: "flat_package" })}
                          className={`px-3 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            formData.pricingMode === "flat_package"
                              ? "bg-[hsl(var(--foreground))] text-[hsl(var(--background))] shadow-sm"
                              : "text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
                          }`}
                        >
                          {locale === "hy" ? "Ընդհանուր ֆիքսված գին" : locale === "ru" ? "Фикс. за пакет" : "Flat Package Price"}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Description */}
                <div>
                  <label className="block text-sm font-medium mb-1">
                    {locale === "hy" ? "Փաթեթի նկարագրություն" : locale === "ru" ? "Описание пакета" : "Package Description"}
                  </label>
                  <textarea
                    rows={2}
                    placeholder={locale === "hy"
                      ? "Նկարագրեք՝ ինչ է ներառում աթոռավճարը, սպասարկման պայմանները, սրահի հնարավորությունները..."
                      : "Describe what is included in the seat rate, hall conditions, dining experience..."}
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-4 py-2 text-sm outline-none focus:border-[hsl(var(--primary))] resize-none"
                  />
                </div>

                {/* Price & Guests Row */}
                {formData.pricingMode === "per_person" ? (
                  <div className="p-4 rounded-2xl border border-emerald-500/25 bg-emerald-500/5 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-bold mb-1">
                          {locale === "hy" ? "Աթոռավճար 1 անձի համար (AMD) *" : locale === "ru" ? "Цена за 1 гостя (AMD) *" : "Price Per Person (AMD) *"}
                        </label>
                        <input
                          required
                          type="number"
                          min="0"
                          value={formData.pricePerPerson}
                          onChange={(e) => setFormData({ ...formData, pricePerPerson: e.target.value === "" ? "" : Math.max(0, parseInt(e.target.value, 10) || 0) })}
                          className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3.5 py-2.5 text-sm font-bold outline-none focus:border-emerald-500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold mb-1">
                          {locale === "hy" ? "Նվազագույն հյուրեր *" : locale === "ru" ? "Мин. гостей *" : "Min Guests *"}
                        </label>
                        <input
                          required
                          type="number"
                          min="1"
                          value={formData.minGuests}
                          onChange={(e) => setFormData({ ...formData, minGuests: e.target.value === "" ? "" : Math.max(1, parseInt(e.target.value, 10) || 1) })}
                          className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold mb-1">
                          {locale === "hy" ? "Առավելագույն հյուրեր *" : locale === "ru" ? "Макс. гостей *" : "Max Guests *"}
                        </label>
                        <input
                          required
                          type="number"
                          min="1"
                          value={formData.maxGuests}
                          onChange={(e) => setFormData({ ...formData, maxGuests: e.target.value === "" ? "" : Math.max(1, parseInt(e.target.value, 10) || 1) })}
                          className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
                        />
                      </div>
                    </div>
                    <p className="text-[11px] text-emerald-700 dark:text-emerald-300 font-medium">
                      {locale === "hy"
                        ? `Հաշվարկի օրինակ՝ ${(Number(formData.pricePerPerson) || 0).toLocaleString()} ֏ / 1 անձ • ${Number(formData.minGuests) || 1} անձի դեպքում՝ ${((Number(formData.pricePerPerson) || 0) * (Number(formData.minGuests) || 1)).toLocaleString()} ֏`
                        : `Example: ${(Number(formData.pricePerPerson) || 0).toLocaleString()} AMD × ${Number(formData.minGuests) || 1} guests = ${((Number(formData.pricePerPerson) || 0) * (Number(formData.minGuests) || 1)).toLocaleString()} AMD`}
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium mb-1">{offersT.paxLabel || "Number of People (Pax)"}</label>
                      <input
                        required
                        type="number"
                        min="1"
                        value={formData.pax}
                        onChange={e => setFormData({ ...formData, pax: e.target.value === '' ? '' : parseInt(e.target.value) || '' })}
                        className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-4 py-2.5 text-sm outline-none focus:border-[hsl(var(--primary))] transition-colors"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1">{offersT.priceLabel || "Total Price (AMD)"}</label>
                      <input
                        required
                        type="number"
                        min="0"
                        value={formData.price}
                        onChange={e => setFormData({ ...formData, price: e.target.value === '' ? '' : parseInt(e.target.value) || 0 })}
                        className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-4 py-2.5 text-sm outline-none focus:border-[hsl(var(--primary))] transition-colors"
                      />
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* CUSTOM LOCATION DROPDOWN */}
                  <div className="relative" ref={locationRef}>
                    <label className="block text-sm font-medium mb-1">{offersT.locationLabel || "Location"}</label>
                    <LocationSelect
                      value={formData.location === 'all' ? '' : formData.location}
                      onChange={(e) => setFormData({ ...formData, location: e.target.value === '' ? 'all' : e.target.value })}
                      placeholder={offersT.allLocations || 'Բոլոր վայրերը'}
                      disablePlaceholder={false}
                      className="w-full flex items-center justify-between rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-4 py-2.5 text-sm outline-none focus:border-[hsl(var(--primary))] transition-all cursor-pointer select-none font-medium shadow-2xs hover:bg-[hsl(var(--muted))]/30"
                      onClick={() => setIsAtmosphereOpen(false)}
                      icon={<MapPin className="w-4 h-4 text-[hsl(var(--primary))] shrink-0" />}
                    />
                  </div>

                  {/* CUSTOM ATMOSPHERE DROPDOWN */}
                  <div className="relative" ref={atmosphereRef}>
                    <label className="block text-sm font-medium mb-1">{offersT.atmosphereLabel || "Միջավայր"}</label>
                    <button
                      type="button"
                      onClick={() => { setIsAtmosphereOpen(!isAtmosphereOpen); setIsLocationOpen(false); }}
                      className="w-full flex items-center justify-between rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-4 py-2.5 text-sm outline-none focus:border-[hsl(var(--primary))] transition-all cursor-pointer select-none font-medium shadow-2xs hover:bg-[hsl(var(--muted))]/30"
                    >
                      <div className="flex items-center gap-2 truncate">
                        <span className="text-base">
                          {formData.atmosphere === 'family' ? '👨‍👩‍👧‍👦' : formData.atmosphere === 'friends' ? '👥' : formData.atmosphere === 'romantic' ? '💖' : '⚡'}
                        </span>
                        <span className="font-semibold text-[hsl(var(--foreground))] text-xs sm:text-sm">
                          {formData.atmosphere === 'family'
                            ? (offersT.atmosphereFamily || 'Ընտանեկան')
                            : formData.atmosphere === 'friends'
                              ? (offersT.atmosphereFriends || 'Ընկերական')
                              : formData.atmosphere === 'romantic'
                                ? (offersT.atmosphereRomantic || 'Ռոմանտիկ')
                                : (offersT.atmosphereActive || 'Ակտիվ')}
                        </span>
                      </div>
                      <ChevronDown className={`w-4 h-4 text-[hsl(var(--muted-foreground))] transition-transform duration-200 ${isAtmosphereOpen ? 'rotate-180 text-[hsl(var(--primary))]' : ''}`} />
                    </button>

                    {isAtmosphereOpen && (
                      <div className="absolute left-0 right-0 top-full mt-1.5 z-40 bg-[hsl(var(--card))] border border-[hsl(var(--border))] rounded-2xl shadow-2xl p-1.5 animate-scale-in space-y-1 backdrop-blur-md">
                        {[
                          { id: 'family', icon: '👨‍👩‍👧‍👦', name: offersT.atmosphereFamily || 'Ընտանեկան', desc: offersT.atmosphereFamilyDesc || 'Հարմարավետ, ջերմ և ընտանեկան միջավայր' },
                          { id: 'friends', icon: '👥', name: offersT.atmosphereFriends || 'Ընկերական', desc: offersT.atmosphereFriendsDesc || 'Ջերմ հավաքույթների և ընկերական երեկոների համար' },
                          { id: 'romantic', icon: '💖', name: offersT.atmosphereRomantic || 'Ռոմանտիկ', desc: offersT.atmosphereRomanticDesc || 'Ռոմանտիկ ժամադրությունների և հանդիպումների համար' },
                          { id: 'active', icon: '⚡', name: offersT.atmosphereActive || 'Ակտիվ', desc: offersT.atmosphereActiveDesc || 'Ակտիվ, աշխույժ, երաժշտություն և պարեր' },
                        ].map((item) => {
                          const isSelected = formData.atmosphere === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => {
                                setFormData({ ...formData, atmosphere: item.id });
                                setIsAtmosphereOpen(false);
                              }}
                              className={`w-full flex items-center justify-between p-2.5 rounded-xl transition-all text-left cursor-pointer ${isSelected
                                ? 'bg-[hsl(var(--primary))]/10 border border-[hsl(var(--primary))]/30 text-[hsl(var(--primary))] font-bold shadow-2xs'
                                : 'hover:bg-[hsl(var(--muted))]/50 text-[hsl(var(--foreground))] border border-transparent'
                                }`}
                            >
                              <div className="flex items-center gap-3">
                                <span className="text-xl p-1.5 rounded-lg bg-[hsl(var(--muted))]/60 shrink-0">{item.icon}</span>
                                <div>
                                  <p className="text-xs sm:text-sm font-semibold">{item.name}</p>
                                  <p className="text-[11px] text-[hsl(var(--muted-foreground))] font-normal">{item.desc}</p>
                                </div>
                              </div>
                              {isSelected && <Check className="w-4 h-4 text-[hsl(var(--primary))] shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* CUSTOM CUISINE DROPDOWN */}
                  <div className="relative" ref={cuisineRef}>
                    <label className="block text-sm font-medium mb-1">{offersT.cuisineLabel || "Խոհանոց"}</label>
                    <button
                      type="button"
                      onClick={() => { setIsCuisineOpen(!isCuisineOpen); setIsAtmosphereOpen(false); setIsLocationOpen(false); setIsEntertainmentOpen(false); }}
                      className="w-full flex items-center justify-between rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-4 py-2.5 text-sm outline-none focus:border-[hsl(var(--primary))] transition-all cursor-pointer shadow-2xs hover:bg-[hsl(var(--muted))]/30"
                    >
                      <span className="font-semibold text-[hsl(var(--foreground))] text-xs sm:text-sm">
                        {formData.cuisine === 'armenian' ? '🇦🇲 Հայկական' :
                          formData.cuisine === 'georgian' ? '🇬🇪 Վրացական' :
                            formData.cuisine === 'russian' ? '🇷🇺 Ռուսական' :
                              formData.cuisine === 'italian' ? '🇮🇹 Իտալական' :
                                formData.cuisine === 'japanese' ? '🇯🇵 Ճապոնական' :
                                  formData.cuisine === 'fastfood' ? '🍔 Արագ սնունդ' : 'Այլ'}
                      </span>
                      <ChevronDown className={`w-4 h-4 text-[hsl(var(--muted-foreground))] transition-transform duration-200 ${isCuisineOpen ? 'rotate-180 text-[hsl(var(--primary))]' : ''}`} />
                    </button>
                    {isCuisineOpen && (
                      <div className="absolute left-0 right-0 top-full mt-1.5 z-40 bg-[hsl(var(--card))] border border-[hsl(var(--border))] rounded-2xl shadow-2xl p-1.5 max-h-60 overflow-y-auto backdrop-blur-md animate-scale-in">
                        {[
                          { id: 'armenian', name: '🇦🇲 Հայկական' },
                          { id: 'georgian', name: '🇬🇪 Վրացական' },
                          { id: 'russian', name: '🇷🇺 Ռուսական' },
                          { id: 'italian', name: '🇮🇹 Իտալական' },
                          { id: 'japanese', name: '🇯🇵 Ճապոնական' },
                          { id: 'fastfood', name: '🍔 Արագ սնունդ' },
                          { id: 'other', name: 'Այլ' }
                        ].map(c => (
                          <button key={c.id} type="button" onClick={() => { setFormData({ ...formData, cuisine: c.id }); setIsCuisineOpen(false); }} className={`w-full text-left p-2.5 rounded-xl transition-all hover:bg-[hsl(var(--muted))]/50 flex items-center justify-between ${formData.cuisine === c.id ? 'bg-[hsl(var(--primary))]/10 text-[hsl(var(--primary))] font-bold shadow-2xs' : 'text-[hsl(var(--foreground))]'}`}>
                            <span className="text-xs sm:text-sm">{c.name}</span>
                            {formData.cuisine === c.id && <Check className="w-4 h-4 shrink-0" />}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* CUSTOM ENTERTAINMENT DROPDOWN */}
                  <div className="relative" ref={entertainmentRef}>
                    <label className="block text-sm font-medium mb-1">{offersT.entertainmentLabel || "Ժամանց / Երաժշտություն"}</label>
                    <button
                      type="button"
                      onClick={() => { setIsEntertainmentOpen(!isEntertainmentOpen); setIsAtmosphereOpen(false); setIsLocationOpen(false); setIsCuisineOpen(false); }}
                      className="w-full flex items-center justify-between rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-4 py-2.5 text-sm outline-none focus:border-[hsl(var(--primary))] transition-all cursor-pointer shadow-2xs hover:bg-[hsl(var(--muted))]/30"
                    >
                      <span className="font-semibold text-[hsl(var(--foreground))] text-xs sm:text-sm">
                        {formData.entertainment === 'none' ? '🔇 Չկա / Ֆոնային' :
                          formData.entertainment === 'live' ? '🎸 Կենդանի երաժշտություն' :
                            formData.entertainment === 'dj' ? '🎧 DJ / Ակումբային' : 'Ընտրեք'}
                      </span>
                      <ChevronDown className={`w-4 h-4 text-[hsl(var(--muted-foreground))] transition-transform duration-200 ${isEntertainmentOpen ? 'rotate-180 text-[hsl(var(--primary))]' : ''}`} />
                    </button>
                    {isEntertainmentOpen && (
                      <div className="absolute left-0 right-0 top-full mt-1.5 z-40 bg-[hsl(var(--card))] border border-[hsl(var(--border))] rounded-2xl shadow-2xl p-1.5 max-h-60 overflow-y-auto backdrop-blur-md animate-scale-in">
                        {[
                          { id: 'none', name: '🔇 Չկա / Ֆոնային' },
                          { id: 'live', name: '🎸 Կենդանի երաժշտություն' },
                          { id: 'dj', name: '🎧 DJ / Ակումբային' }
                        ].map(e => (
                          <button key={e.id} type="button" onClick={() => { setFormData({ ...formData, entertainment: e.id }); setIsEntertainmentOpen(false); }} className={`w-full text-left p-2.5 rounded-xl transition-all hover:bg-[hsl(var(--muted))]/50 flex items-center justify-between ${formData.entertainment === e.id ? 'bg-[hsl(var(--primary))]/10 text-[hsl(var(--primary))] font-bold shadow-2xs' : 'text-[hsl(var(--foreground))]'}`}>
                            <span className="text-xs sm:text-sm">{e.name}</span>
                            {formData.entertainment === e.id && <Check className="w-4 h-4 shrink-0" />}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* INTERACTIVE FOOD ITEMS BUILDER */}
                <div className="space-y-3 pt-4 border-t border-[hsl(var(--border))]/60">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-[hsl(var(--foreground))]">
                        {locale === "hy"
                          ? "Փաթեթի սնունդ և ուտեստներ (կարգավորվող)"
                          : locale === "ru"
                            ? "Блюда пакета (настраиваемые гостем)"
                            : "Package Food & Dishes (Guest Adjustable)"}
                      </h4>
                      <p className="text-[11px] text-[hsl(var(--muted-foreground))]">
                        {locale === "hy"
                          ? "Նշեք՝ որ ուտեստն է ներառված աթոռավճարի մեջ և որքան կփոխվի գինը, երբ հաճախորդը ավելացնի կամ պակասեցնի այն։"
                          : "Mark which dishes are included in the seat fee and the ± price adjustment when a guest adds or removes each dish."}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {businessMenu.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setShowMenuPicker((v) => !v)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--muted))]/40 hover:bg-[hsl(var(--muted))] text-xs font-semibold cursor-pointer"
                        >
                          <Utensils className="w-3.5 h-3.5 text-emerald-500" />
                          <span>{locale === "hy" ? "Վերցնել իմ մենյուից" : "Pick from Menu"}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={addEmptyFoodItem}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500 text-white text-xs font-bold hover:bg-emerald-600 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{locale === "hy" ? "Ավելացնել ուտեստ" : "Add Dish"}</span>
                      </button>
                    </div>
                  </div>

                  {showMenuPicker && businessMenu.length > 0 && (
                    <div className="p-3 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--muted))]/25 space-y-2">
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span>{locale === "hy" ? "Սեղմեք՝ փաթեթի մեջ ավելացնելու համար" : "Click a dish to add to package"}</span>
                        <button type="button" onClick={() => setShowMenuPicker(false)} className="text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] cursor-pointer">
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto">
                        {businessMenu.map((dish: any, i: number) => (
                          <button
                            key={dish._id || i}
                            type="button"
                            onClick={() => addDishFromMenu(dish)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--background))] hover:border-emerald-500 text-xs font-medium cursor-pointer"
                          >
                            <Plus className="w-3 h-3 text-emerald-500" />
                            <span>{dish.name}</span>
                            <span className="text-[10px] text-[hsl(var(--muted-foreground))] tabular-nums">
                              {(Number(dish.specialPrice ?? dish.price) || 0).toLocaleString()} ֏
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {formData.foodItems.length > 0 && (
                    <div className="space-y-2.5">
                      {formData.foodItems.map((item, idx) => (
                        <div key={item.id || idx} className="p-3 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))]/70 space-y-2.5">
                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                            <div className="sm:col-span-5">
                              <label className="block text-[10px] font-bold uppercase text-[hsl(var(--muted-foreground))] mb-1">
                                {locale === "hy" ? "Ուտեստի անվանում *" : "Dish Name *"}
                              </label>
                              <input
                                type="text"
                                placeholder={locale === "hy" ? "օր․ Խոզի խորոված" : "Dish name"}
                                value={item.name}
                                onChange={(e) => {
                                  const next = [...formData.foodItems];
                                  next[idx] = { ...next[idx], name: e.target.value };
                                  setFormData({ ...formData, foodItems: next });
                                }}
                                className="w-full rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3 py-1.5 text-xs outline-none focus:border-emerald-500"
                              />
                            </div>
                            <div className="sm:col-span-3">
                              <label className="block text-[10px] font-bold uppercase text-[hsl(var(--muted-foreground))] mb-1">
                                {locale === "hy" ? "Քաշ / Չափ" : "Weight / Portion"}
                              </label>
                              <input
                                type="text"
                                placeholder={locale === "hy" ? "250 գ" : "250 g"}
                                value={item.weight || ""}
                                onChange={(e) => {
                                  const next = [...formData.foodItems];
                                  next[idx] = { ...next[idx], weight: e.target.value };
                                  setFormData({ ...formData, foodItems: next });
                                }}
                                className="w-full rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3 py-1.5 text-xs outline-none focus:border-emerald-500"
                              />
                            </div>
                            <div className="sm:col-span-3">
                              <label className="block text-[10px] font-bold uppercase text-[hsl(var(--muted-foreground))] mb-1">
                                {locale === "hy" ? "Գնային փոփոխություն (± ֏)" : "Price Delta (± AMD)"}
                              </label>
                              <input
                                type="number"
                                min="0"
                                value={item.unitPriceDelta}
                                onChange={(e) => {
                                  const next = [...formData.foodItems];
                                  next[idx] = { ...next[idx], unitPriceDelta: Math.max(0, Number(e.target.value) || 0) };
                                  setFormData({ ...formData, foodItems: next });
                                }}
                                className="w-full rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3 py-1.5 text-xs font-semibold outline-none focus:border-emerald-500"
                              />
                            </div>
                            <div className="sm:col-span-1 flex justify-end">
                              <button
                                type="button"
                                onClick={() => {
                                  setFormData({
                                    ...formData,
                                    foodItems: formData.foodItems.filter((_, i) => i !== idx),
                                  });
                                }}
                                className="p-1.5 rounded-lg text-red-500 hover:bg-red-500/10 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-3 text-[11px] pt-1">
                            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                              <input
                                type="checkbox"
                                checked={item.includedByDefault}
                                onChange={(e) => {
                                  const next = [...formData.foodItems];
                                  next[idx] = { ...next[idx], includedByDefault: e.target.checked };
                                  setFormData({ ...formData, foodItems: next });
                                }}
                                className="rounded border-[hsl(var(--border))] accent-emerald-500"
                              />
                              <span className="font-semibold text-[hsl(var(--foreground))]">
                                {locale === "hy" ? "Ներառված է բազային աթոռավճարում" : "Included in seat fee"}
                              </span>
                            </label>

                            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                              <input
                                type="checkbox"
                                checked={item.removable}
                                onChange={(e) => {
                                  const next = [...formData.foodItems];
                                  next[idx] = { ...next[idx], removable: e.target.checked };
                                  setFormData({ ...formData, foodItems: next });
                                }}
                                className="rounded border-[hsl(var(--border))] accent-emerald-500"
                              />
                              <span className="text-[hsl(var(--muted-foreground))]">
                                {locale === "hy" ? "Հաճախորդը կարող է հանել" : "Removable by guest"}
                              </span>
                            </label>

                            <div className="inline-flex items-center gap-1.5 ml-auto">
                              <span className="text-[hsl(var(--muted-foreground))]">
                                {locale === "hy" ? "Հաշվարկը՝" : "Unit:"}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  const next = [...formData.foodItems];
                                  next[idx] = { ...next[idx], priceUnit: "per_person" };
                                  setFormData({ ...formData, foodItems: next });
                                }}
                                className={`px-2 py-0.5 rounded-md font-semibold cursor-pointer ${
                                  item.priceUnit === "per_person"
                                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                    : "bg-[hsl(var(--muted))]/50 text-[hsl(var(--muted-foreground))]"
                                }`}
                              >
                                {locale === "hy" ? "1 անձի համար" : "Per person"}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const next = [...formData.foodItems];
                                  next[idx] = { ...next[idx], priceUnit: "fixed" };
                                  setFormData({ ...formData, foodItems: next });
                                }}
                                className={`px-2 py-0.5 rounded-md font-semibold cursor-pointer ${
                                  item.priceUnit === "fixed"
                                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                    : "bg-[hsl(var(--muted))]/50 text-[hsl(var(--muted-foreground))]"
                                }`}
                              >
                                {locale === "hy" ? "Ընդհանուր միջոցառման" : "Fixed / Event"}
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* EXTRA EVENT SERVICES BUILDER */}
                <div className="space-y-3 pt-4 border-t border-[hsl(var(--border))]/60">
                  <div>
                    <h4 className="text-sm font-bold text-[hsl(var(--foreground))]">
                      {locale === "hy"
                        ? "Լրացուցիչ միջոցառման ծառայություններ (Նկարահանում, Զարդարանք, DJ...)"
                        : locale === "ru"
                          ? "Дополнительные услуги (Фото, декор, музыка...)"
                          : "Optional Event Services (Photo, Decor, DJ...)"}
                    </h4>
                    <p className="text-[11px] text-[hsl(var(--muted-foreground))]">
                      {locale === "hy"
                        ? "Հաճախորդը կկարողանա նշել իր նախընտրած լրացուցիչ ծառայությունները փաթեթի էջում և տեսնել վերջնական արժեքը։"
                        : "Guests can toggle any of these add-on services inside the package explorer."}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {SERVICE_PRESET_TEMPLATES.map((tpl) => (
                      <button
                        key={tpl.kind}
                        type="button"
                        onClick={() => addServicePreset(tpl.kind)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--muted))]/30 hover:border-emerald-500 text-xs font-semibold cursor-pointer transition-colors"
                      >
                        <Plus className="w-3 h-3 text-emerald-500" />
                        <span>{locale === "ru" ? tpl.label.ru : locale === "en" ? tpl.label.en : tpl.label.hy}</span>
                      </button>
                    ))}
                  </div>

                  {formData.extraServices.length > 0 && (
                    <div className="space-y-2.5">
                      {formData.extraServices.map((svc, idx) => (
                        <div key={svc.id || idx} className="p-3 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))]/70 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                          <div className="sm:col-span-5">
                            <label className="block text-[10px] font-bold uppercase text-[hsl(var(--muted-foreground))] mb-1">
                              {locale === "hy" ? "Ծառայության անվանում *" : "Service Name *"}
                            </label>
                            <input
                              type="text"
                              value={svc.name}
                              onChange={(e) => {
                                const next = [...formData.extraServices];
                                next[idx] = { ...next[idx], name: e.target.value };
                                setFormData({ ...formData, extraServices: next });
                              }}
                              className="w-full rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3 py-1.5 text-xs outline-none focus:border-emerald-500"
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <label className="block text-[10px] font-bold uppercase text-[hsl(var(--muted-foreground))] mb-1">
                              {locale === "hy" ? "Արժեք (AMD)" : "Price (AMD)"}
                            </label>
                            <input
                              type="number"
                              min="0"
                              value={svc.price}
                              onChange={(e) => {
                                const next = [...formData.extraServices];
                                next[idx] = { ...next[idx], price: Math.max(0, Number(e.target.value) || 0) };
                                setFormData({ ...formData, extraServices: next });
                              }}
                              className="w-full rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3 py-1.5 text-xs font-semibold outline-none focus:border-emerald-500"
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <label className="block text-[10px] font-bold uppercase text-[hsl(var(--muted-foreground))] mb-1">
                              {locale === "hy" ? "Հաշվարկ" : "Billing"}
                            </label>
                            <div className="flex gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  const next = [...formData.extraServices];
                                  next[idx] = { ...next[idx], pricingType: "fixed" };
                                  setFormData({ ...formData, extraServices: next });
                                }}
                                className={`flex-1 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer border ${
                                  svc.pricingType === "fixed"
                                    ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300"
                                    : "border-[hsl(var(--border))] text-[hsl(var(--muted-foreground))]"
                                }`}
                              >
                                {locale === "hy" ? "Ընդհանուր" : "Fixed"}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const next = [...formData.extraServices];
                                  next[idx] = { ...next[idx], pricingType: "per_person" };
                                  setFormData({ ...formData, extraServices: next });
                                }}
                                className={`flex-1 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer border ${
                                  svc.pricingType === "per_person"
                                    ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300"
                                    : "border-[hsl(var(--border))] text-[hsl(var(--muted-foreground))]"
                                }`}
                              >
                                {locale === "hy" ? "1 անձ" : "/seat"}
                              </button>
                            </div>
                          </div>
                          <div className="sm:col-span-1 flex justify-end">
                            <button
                              type="button"
                              onClick={() => {
                                setFormData({
                                  ...formData,
                                  extraServices: formData.extraServices.filter((_, i) => i !== idx),
                                });
                              }}
                              className="p-1.5 rounded-lg text-red-500 hover:bg-red-500/10 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* DISHES SUMMARY / AI KEYWORDS (Optional when interactive dishes are configured) */}
                <div className="space-y-3 pt-3 border-t border-[hsl(var(--border))]/60">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-1">
                    <div>
                      <h4 className="text-sm font-bold text-[hsl(var(--foreground))]">
                        {locale === "hy" ? "Ամփոփ ցանկ և AI որոնման բառեր (ըստ ցանկության)" : offersT.dishesLabel || "Dishes Included"}
                      </h4>
                    </div>
                    {isTranslating && (
                      <span className="flex items-center gap-1.5 text-xs text-amber-500 animate-pulse font-semibold bg-amber-500/10 px-2.5 py-1 rounded-full border border-amber-500/20 self-start sm:self-auto">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        {offersT.translatingText || "Թարգմանվում է..."}
                      </span>
                    )}
                  </div>

                  {/* Primary Language Card - Always visible */}
                  {(['hy', 'en', 'ru'] as LangKey[])
                    .filter(langKey => langKey === primaryLang)
                    .map((langKey) => {
                      let flag = "🇦🇲";
                      let langTitle = "Հայերեն";
                      let placeholderText = "օր․ Խոզի խորոված, Խաչապուրի, Գինի";
                      let value = formData.dishesString;
                      let borderAccent = "border-blue-500 dark:border-blue-400";

                      if (langKey === 'en') {
                        flag = "🇬🇧";
                        langTitle = "English / Անգլերեն";
                        placeholderText = "e.g. Pork Khorovats, Khachapuri, Wine";
                        value = formData.dishesEnString;
                        borderAccent = "border-emerald-500 dark:border-emerald-400";
                      } else if (langKey === 'ru') {
                        flag = "🇷🇺";
                        langTitle = "Russian / Ռուսերեն";
                        placeholderText = "напр. Шашлык из свинины, Хачапури, Вино";
                        value = formData.dishesRuString;
                        borderAccent = "border-purple-500 dark:border-purple-400";
                      }

                      const scriptError = validateLanguageScript(langKey, value);

                      return (
                        <div
                          key={langKey}
                          className={`relative rounded-xl border-2 p-3.5 bg-[hsl(var(--card))] ${borderAccent} shadow-md bg-[hsl(var(--background))]/60`}
                        >
                          <div className="flex items-center justify-between mb-2">
                            <div className="flex items-center gap-2">
                              <label className="text-xs font-bold flex items-center gap-2 select-none">
                                <span>{flag} {langTitle}</span>
                                <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 font-semibold border border-amber-500/30">
                                  {offersT.primaryBadge || "⭐ Հիմնական (Primary)"}
                                </span>
                              </label>
                            </div>
                          </div>

                          <textarea
                            required={formData.foodItems.length === 0}
                            rows={2}
                            value={value}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (langKey === 'hy') setFormData({ ...formData, dishesString: val });
                              else if (langKey === 'en') setFormData({ ...formData, dishesEnString: val });
                              else if (langKey === 'ru') setFormData({ ...formData, dishesRuString: val });
                            }}
                            placeholder={placeholderText}
                            className={`w-full rounded-xl border bg-[hsl(var(--background))] px-3.5 py-2.5 text-sm outline-none transition-colors resize-none ${scriptError
                              ? "border-red-500 focus:border-red-600 bg-red-500/5 text-red-900 dark:text-red-200"
                              : "border-[hsl(var(--border))] focus:border-[hsl(var(--primary))]"
                              }`}
                          />

                          {scriptError && (
                            <div className="flex items-center gap-1.5 text-[11px] text-red-500 dark:text-red-400 font-medium pt-1.5 animate-fade-in">
                              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                              <span>{scriptError}</span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                </div>

                <div className="pt-3 border-t border-[hsl(var(--border))]/60">
                  <div
                    className={`flex items-center justify-between p-3 rounded-xl border transition-all duration-200 cursor-pointer select-none ${hasInclusions
                      ? "border-[#00e676]/40 bg-[#00e676]/5 shadow-sm"
                      : "border-[hsl(var(--border))] bg-[hsl(var(--background))] hover:border-[hsl(var(--border))]/80"
                      }`}
                    onClick={() => setHasInclusions(!hasInclusions)}
                  >
                    <div className="flex items-center gap-3">
                      <div className="relative inline-flex items-center">
                        <input
                          type="checkbox"
                          id="hasInclusionsCheckbox"
                          checked={hasInclusions}
                          onChange={(e) => setHasInclusions(e.target.checked)}
                          onClick={(e) => e.stopPropagation()}
                          className="sr-only peer"
                        />
                        <div className="w-11 h-6 bg-slate-200 dark:bg-slate-700/80 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-[#00e676]/40 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border after:border-slate-300 dark:after:border-slate-600 after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:bg-[#00e676] peer-checked:after:border-[#00e676] peer-checked:after:shadow-[0_0_8px_#00e676] peer-checked:bg-[#00e676]/20 peer-checked:border peer-checked:border-[#00e676]/40 shadow-inner transition-all"></div>
                      </div>
                      <label htmlFor="hasInclusionsCheckbox" className="text-sm font-semibold text-[hsl(var(--foreground))] cursor-pointer select-none">
                        {offersT.inclusionsLabel || "Additional Inclusions"}
                      </label>
                    </div>
                    <span className={`text-xs font-semibold px-2.5 py-1 rounded-full transition-colors ${hasInclusions
                      ? "bg-[#00e676]/15 text-[#00e676]"
                      : "bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))]"
                      }`}>
                      {hasInclusions ? (offersT.enabled || "Enabled") : (offersT.optional || "Optional")}
                    </span>
                  </div>

                  {hasInclusions && (
                    <div className="mt-3 space-y-1.5 animate-fade-in pl-6">
                      <p className="text-xs text-[hsl(var(--muted-foreground))] mb-1.5">
                        {offersT.inclusionsHelp || "Separate with commas (e.g. Live Music, Waiter Service, Decoration)"}
                      </p>
                      <textarea
                        rows={2}
                        placeholder={offersT.inclusionsPlaceholder || "e.g. Live Music, Waiter Service"}
                        value={formData.inclusionsString}
                        onChange={e => setFormData({ ...formData, inclusionsString: e.target.value })}
                        className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-4 py-2.5 text-sm outline-none focus:border-[hsl(var(--primary))] transition-colors resize-none"
                      />
                    </div>
                  )}
                </div>
              </form>
            </div>
            <div className="px-6 py-4 border-t border-[hsl(var(--border))] flex justify-end gap-3 bg-[hsl(var(--muted))]/30">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 text-sm font-medium text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] cursor-pointer"
              >
                {offersT.cancel || "Cancel"}
              </button>
              <button
                type="submit"
                form="offerForm"
                className="btn-primary py-2 px-6 rounded-xl text-sm font-medium shadow-sm cursor-pointer"
              >
                {editingId ? (offersT.saveChanges || "Save Changes") : (offersT.createBtn || "Create Package")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTargetId && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-[hsl(var(--card))] border border-[hsl(var(--border))] rounded-2xl p-6 max-w-sm w-full shadow-2xl space-y-4 animate-scale-in text-center">
            <div className="w-12 h-12 rounded-full bg-red-500/10 text-red-500 flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[hsl(var(--foreground))]">{offersT.deleteTitle || "Delete Package?"}</h3>
              <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1.5 leading-relaxed">
                {offersT.deleteDesc || "Are you sure you want to delete this offer? This action cannot be undone."}
              </p>
            </div>
            <div className="flex gap-3 pt-2">
              <button
                onClick={() => setDeleteTargetId(null)}
                className="flex-1 py-2.5 px-4 rounded-xl border border-[hsl(var(--border))] text-xs font-semibold hover:bg-[hsl(var(--muted))] transition-colors cursor-pointer"
              >
                {offersT.cancel || "Cancel"}
              </button>
              <button
                onClick={() => {
                  const id = deleteTargetId;
                  setDeleteTargetId(null);
                  if (id) executeDelete(id);
                }}
                className="flex-1 py-2.5 px-4 rounded-xl bg-red-500 hover:bg-red-600 text-white text-xs font-semibold shadow-md shadow-red-500/20 transition-all cursor-pointer"
              >
                {offersT.deleteConfirmBtn || "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
