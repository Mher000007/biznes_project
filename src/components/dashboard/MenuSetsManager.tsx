"use client";
import React, { useState, useEffect, useRef } from "react";
import axios from "axios";
import { getApiUrl } from "@/lib/utils";
import { useI18n } from "@/i18n";
import { compressImageFile } from "@/lib/imageUtils";
import { DISH_CATEGORIES, getDishCategoryLabel } from "@/lib/dishCategories";
import CustomSelect from "@/components/ui/CustomSelect";
import {
  Plus,
  Edit2,
  Trash2,
  Utensils,
  Layers,
  ImagePlus,
  Scale,
  Users,
  Sparkles,
  Check,
  X,
  Loader2,
  Tag,
} from "lucide-react";

export interface DishItem {
  _id?: string;
  id?: string;
  name: string;
  category?: string;
  price: number;
  weight?: string;
  ingredients?: string;
  description?: string;
  image?: string;
  isPromoted?: boolean;
}

export interface SetItem {
  _id?: string;
  id?: string;
  name: string;
  price: number;
  weight?: string;
  pax?: number;
  ingredients?: string;
  description?: string;
  image?: string;
  isPromoted?: boolean;
}

interface MenuSetsManagerProps {
  mode: "dishes" | "sets";
  businessId: string | null;
}

type WeightUnit = "g" | "kg";

function sanitizeNumericInput(raw: string, allowDecimal: boolean): string {
  if (!allowDecimal) {
    return raw.replace(/\D/g, "");
  }
  const normalized = raw.replace(/,/g, ".").replace(/[^0-9.]/g, "");
  const dotIdx = normalized.indexOf(".");
  if (dotIdx === -1) return normalized;
  return (
    normalized.slice(0, dotIdx + 1) +
    normalized.slice(dotIdx + 1).replace(/\./g, "")
  );
}

function parseWeightField(
  rawWeight?: string,
  defaultUnit: WeightUnit = "g"
): { value: string; unit: WeightUnit } {
  const raw = (rawWeight || "").trim();
  if (!raw) return { value: "", unit: defaultUnit };

  let unit: WeightUnit = defaultUnit;
  if (/(կգ|кг|kg)\b/i.test(raw)) {
    unit = "kg";
  } else if (/(գ|г|g)\b/i.test(raw)) {
    unit = "g";
  }

  const match = raw.replace(/,/g, ".").match(/\d+(?:\.\d+)?/);
  const numeric = match ? sanitizeNumericInput(match[0], unit === "kg") : "";
  return { value: numeric, unit };
}

function formatWeightForSave(
  rawValue: string,
  unit: WeightUnit,
  locale: string
): string {
  const cleaned = sanitizeNumericInput(rawValue, unit === "kg").replace(/\.$/, "");
  if (!cleaned) return "";
  const unitLabel =
    unit === "kg"
      ? locale === "ru"
        ? "кг"
        : locale === "en"
          ? "kg"
          : "կգ"
      : locale === "ru"
        ? "г"
        : locale === "en"
          ? "g"
          : "գ";
  return `${cleaned} ${unitLabel}`;
}

export default function MenuSetsManager({ mode, businessId }: MenuSetsManagerProps) {
  const { locale } = useI18n();
  const [resolvedBizId, setResolvedBizId] = useState<string | null>(businessId);
  const [dishes, setDishes] = useState<DishItem[]>([]);
  const [sets, setSets] = useState<SetItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState<string>("all");

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [uploadingImg, setUploadingImg] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [formState, setFormState] = useState<{
    name: string;
    category: string;
    price: string;
    weight: string;
    weightUnit: WeightUnit;
    pax: string;
    ingredients: string;
    description: string;
    image: string;
  }>({
    name: "",
    category: DISH_CATEGORIES[0].id,
    price: "",
    weight: "",
    weightUnit: mode === "sets" ? "kg" : "g",
    pax: "2",
    ingredients: "",
    description: "",
    image: "",
  });

  useEffect(() => {
    async function loadMenuAndSets() {
      setLoading(true);
      try {
        const token = typeof window !== "undefined" ? window.localStorage.getItem("token") : null;
        if (!token) {
          setLoading(false);
          return;
        }
        const headers = { Authorization: `Bearer ${token}` };
        let bId = businessId;
        let bizObj: any = null;

        if (!bId) {
          const meRes = await axios.get(`${getApiUrl()}/businesses/me/all`, { headers });
          bizObj = meRes.data?.data?.[0];
          bId = bizObj?._id || null;
        } else {
          const bRes = await axios.get(`${getApiUrl()}/businesses/${bId}`, { headers });
          bizObj = bRes.data?.data;
        }

        if (bId) setResolvedBizId(bId);
        if (bizObj) {
          setDishes(Array.isArray(bizObj.menu) ? bizObj.menu : []);
          setSets(Array.isArray(bizObj.sets) ? bizObj.sets : []);
        }
      } catch (err) {
        console.error("Failed to load business menu & sets:", err);
      } finally {
        setLoading(false);
      }
    }
    loadMenuAndSets();
  }, [businessId]);

  useEffect(() => {
    if (!isModalOpen) return;

    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;
    const prevBodyPaddingRight = body.style.paddingRight;
    const prevHtmlOverscroll = html.style.overscrollBehavior;
    const prevBodyOverscroll = body.style.overscrollBehavior;

    const scrollbarWidth = window.innerWidth - html.clientWidth;
    if (scrollbarWidth > 0) {
      const currentPadding = parseFloat(window.getComputedStyle(body).paddingRight) || 0;
      body.style.paddingRight = `${currentPadding + scrollbarWidth}px`;
    }

    html.style.overflow = "hidden";
    body.style.overflow = "hidden";
    html.style.overscrollBehavior = "none";
    body.style.overscrollBehavior = "none";

    const handleTouchMove = (e: TouchEvent) => {
      let el = e.target as HTMLElement | null;
      while (el) {
        if (
          (el.id === "menuSetForm" ||
            el.dataset.selectScroll === "true" ||
            el.tagName === "TEXTAREA") &&
          el.scrollHeight > el.clientHeight
        ) {
          return;
        }
        el = el.parentElement;
      }
      if (e.cancelable) {
        e.preventDefault();
      }
    };

    document.addEventListener("touchmove", handleTouchMove, { passive: false });

    return () => {
      document.removeEventListener("touchmove", handleTouchMove);
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
      body.style.paddingRight = prevBodyPaddingRight;
      html.style.overscrollBehavior = prevHtmlOverscroll;
      body.style.overscrollBehavior = prevBodyOverscroll;
    };
  }, [isModalOpen]);

  const persistCatalog = async (nextDishes: DishItem[], nextSets: SetItem[]) => {
    if (!resolvedBizId) return;
    setSaving(true);
    try {
      const token = typeof window !== "undefined" ? window.localStorage.getItem("token") : null;
      const res = await axios.put(
        `${getApiUrl()}/businesses/${resolvedBizId}`,
        { menu: nextDishes, sets: nextSets },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (res.data?.success && res.data?.data) {
        setDishes(Array.isArray(res.data.data.menu) ? res.data.data.menu : nextDishes);
        setSets(Array.isArray(res.data.data.sets) ? res.data.data.sets : nextSets);
        setSaveMessage(
          locale === "hy"
            ? "Փոփոխությունները հաջողությամբ պահպանվեցին"
            : locale === "ru"
            ? "Изменения успешно сохранены"
            : "Changes saved successfully"
        );
        setTimeout(() => setSaveMessage(null), 3000);
      }
    } catch (err: any) {
      console.error("Failed to save menu/sets:", err);
      alert(err?.response?.data?.message || "Failed to save changes");
    } finally {
      setSaving(false);
    }
  };

  const openAdd = () => {
    setEditingIndex(null);
    setFormState({
      name: "",
      category: activeCategory !== "all" ? activeCategory : DISH_CATEGORIES[0].id,
      price: "",
      weight: "",
      weightUnit: mode === "sets" ? "kg" : "g",
      pax: "2",
      ingredients: "",
      description: "",
      image: "",
    });
    setIsModalOpen(true);
  };

  const openEdit = (index: number) => {
    setEditingIndex(index);
    if (mode === "dishes") {
      const item = dishes[index];
      const parsedWeight = parseWeightField(item.weight, "g");
      setFormState({
        name: item.name || "",
        category: item.category || DISH_CATEGORIES[0].id,
        price: sanitizeNumericInput(String(item.price ?? ""), false),
        weight: parsedWeight.value,
        weightUnit: parsedWeight.unit,
        pax: "2",
        ingredients: item.ingredients || item.description || "",
        description: item.description || "",
        image: item.image || "",
      });
    } else {
      const item = sets[index];
      const parsedWeight = parseWeightField(item.weight, "kg");
      setFormState({
        name: item.name || "",
        category: "Set",
        price: sanitizeNumericInput(String(item.price ?? ""), false),
        weight: parsedWeight.value,
        weightUnit: parsedWeight.unit,
        pax: sanitizeNumericInput(String(item.pax ?? "2"), false) || "2",
        ingredients: item.ingredients || item.description || "",
        description: item.description || "",
        image: item.image || "",
      });
    }
    setIsModalOpen(true);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImg(true);
    try {
      const compressed = await compressImageFile(file, {
        maxWidth: 640,
        maxHeight: 640,
        quality: 0.72,
        mimeType: "image/jpeg",
      });
      setFormState((prev) => ({ ...prev, image: compressed }));
    } catch (err) {
      console.error("Image compression error:", err);
    } finally {
      setUploadingImg(false);
    }
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericPrice = Math.max(
      0,
      Number(sanitizeNumericInput(formState.price, false)) || 0
    );
    const formattedWeight = formatWeightForSave(
      formState.weight,
      formState.weightUnit,
      locale
    );
    if (!formState.name.trim()) return;

    if (mode === "dishes") {
      const entry: DishItem = {
        ...(editingIndex !== null && dishes[editingIndex]?._id ? { _id: dishes[editingIndex]._id } : {}),
        name: formState.name.trim(),
        category: formState.category,
        price: numericPrice,
        weight: formattedWeight,
        ingredients: formState.ingredients.trim(),
        description: formState.ingredients.trim(),
        image: formState.image.trim(),
        isPromoted: editingIndex !== null ? dishes[editingIndex]?.isPromoted : false,
      };
      const updated =
        editingIndex !== null
          ? dishes.map((d, i) => (i === editingIndex ? entry : d))
          : [entry, ...dishes];
      setDishes(updated);
      setIsModalOpen(false);
      await persistCatalog(updated, sets);
    } else {
      const entry: SetItem = {
        ...(editingIndex !== null && sets[editingIndex]?._id ? { _id: sets[editingIndex]._id } : {}),
        name: formState.name.trim(),
        price: numericPrice,
        weight: formattedWeight,
        pax: Math.max(1, Number(sanitizeNumericInput(formState.pax, false)) || 2),
        ingredients: formState.ingredients.trim(),
        description: formState.ingredients.trim(),
        image: formState.image.trim(),
        isPromoted: editingIndex !== null ? sets[editingIndex]?.isPromoted : false,
      };
      const updated =
        editingIndex !== null
          ? sets.map((s, i) => (i === editingIndex ? entry : s))
          : [entry, ...sets];
      setSets(updated);
      setIsModalOpen(false);
      await persistCatalog(dishes, updated);
    }
  };

  const handleDeleteItem = async (index: number) => {
    if (mode === "dishes") {
      const updated = dishes.filter((_, i) => i !== index);
      setDishes(updated);
      await persistCatalog(updated, sets);
    } else {
      const updated = sets.filter((_, i) => i !== index);
      setSets(updated);
      await persistCatalog(dishes, updated);
    }
  };

  if (loading) {
    return (
      <div className="flex h-52 items-center justify-center">
        <Loader2 className="h-7 w-7 animate-spin text-emerald-500" />
      </div>
    );
  }

  const items = mode === "dishes" ? dishes : sets;
  const indexedItems = items.map((item: any, index: number) => ({ item, index }));
  const visibleItems =
    mode === "dishes" && activeCategory !== "all"
      ? indexedItems.filter(({ item }) => (item.category || "").trim() === activeCategory)
      : indexedItems;
  const categoryCounts = new Map<string, number>();
  if (mode === "dishes") {
    for (const d of dishes) {
      const key = (d.category || "").trim();
      if (key) categoryCounts.set(key, (categoryCounts.get(key) || 0) + 1);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[hsl(var(--card))] border border-[hsl(var(--border))] rounded-2xl p-5 shadow-sm">
        <div>
          <h3 className="text-lg font-bold flex items-center gap-2">
            {mode === "dishes" ? (
              <Utensils className="w-5 h-5 text-emerald-500" />
            ) : (
              <Layers className="w-5 h-5 text-amber-500" />
            )}
            <span>
              {mode === "dishes"
                ? locale === "hy"
                  ? "Ռեստորանի Մենյու (Ուտեստներ)"
                  : locale === "ru"
                  ? "Меню ресторана (Блюда)"
                  : "Restaurant Menu (Dishes)"
                : locale === "hy"
                ? "Հատուկ Սեթեր"
                : locale === "ru"
                ? "Комбо-сеты"
                : "Signature Combo Sets"}
            </span>
          </h3>
          <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1">
            {mode === "dishes"
              ? locale === "hy"
                ? "Խմբագրեք ձեր ուտեստների նկարները, գները, քաշերը և բաղադրությունը։ Դրանք կցուցադրվեն ձեր բիզնես էջում և գլխավոր էջի մենյուում։"
                : "Manage dish photos, prices, weights, and ingredients shown on your profile and homepage showcase."
              : locale === "hy"
              ? "Ներկայացրեք խմբային սեթեր՝ նկարներով, ճշգրիտ քաշով, բաղադրությամբ և արժեքով։"
              : "Create combo sets with photos, total weights, ingredients, serving size, and pricing."}
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {saveMessage && (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-3 py-1.5 rounded-xl">
              <Check className="w-3.5 h-3.5" />
              {saveMessage}
            </span>
          )}
          <button
            type="button"
            onClick={openAdd}
            disabled={saving}
            className="btn-primary py-2.5 px-4 rounded-xl flex items-center gap-2 text-sm font-semibold cursor-pointer shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>
              {mode === "dishes"
                ? locale === "hy"
                  ? "Ավելացնել Ուտեստ"
                  : locale === "ru"
                  ? "Добавить блюдо"
                  : "Add Dish"
                : locale === "hy"
                ? "Ավելացնել Սեթ"
                : locale === "ru"
                ? "Добавить сет"
                : "Add Set"}
            </span>
          </button>
        </div>
      </div>

      {/* 12 Food Section Filter Strip (Dishes mode) */}
      {mode === "dishes" && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveCategory("all")}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
              activeCategory === "all"
                ? "bg-emerald-500 text-white border-emerald-500 shadow-sm"
                : "bg-[hsl(var(--card))] text-[hsl(var(--muted-foreground))] border-[hsl(var(--border))] hover:text-[hsl(var(--foreground))]"
            }`}
          >
            {locale === "hy" ? "Բոլորը" : locale === "ru" ? "Все" : "All"} ({dishes.length})
          </button>
          {DISH_CATEGORIES.map((cat) => {
            const count = categoryCounts.get(cat.id) || 0;
            const active = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                  active
                    ? "bg-emerald-500 text-white border-emerald-500 shadow-sm"
                    : "bg-[hsl(var(--card))] text-[hsl(var(--muted-foreground))] border-[hsl(var(--border))] hover:text-[hsl(var(--foreground))]"
                }`}
              >
                {getDishCategoryLabel(cat.id, locale)}
                {count > 0 ? ` (${count})` : ""}
              </button>
            );
          })}
        </div>
      )}

      {/* Empty State or Cards Grid */}
      {items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[hsl(var(--border))] p-12 text-center bg-[hsl(var(--muted))]/20">
          {mode === "dishes" ? (
            <Utensils className="mx-auto h-10 w-10 text-emerald-500/60 mb-3" />
          ) : (
            <Layers className="mx-auto h-10 w-10 text-amber-500/60 mb-3" />
          )}
          <h4 className="text-base font-bold mb-1">
            {mode === "dishes"
              ? locale === "hy"
                ? "Դեռևս ուտեստներ չկան"
                : "No dishes added yet"
              : locale === "hy"
              ? "Դեռևս սեթեր չկան"
              : "No sets added yet"}
          </h4>
          <p className="text-xs text-[hsl(var(--muted-foreground))] max-w-md mx-auto mb-5">
            {mode === "dishes"
              ? locale === "hy"
                ? "Ավելացրեք ձեր առաջին ուտեստը՝ նշելով սննդի բաժինը, նկարը, գինը և բաղադրությունը։"
                : "Add your first dish with category, image, price, and ingredients so customers can build custom orders."
              : locale === "hy"
              ? "Ստեղծեք սեթեր՝ նշելով կազմը, քաշը և արժեքը։"
              : "Create your first combo set with ingredients, weight, and price."}
          </p>
          <button
            type="button"
            onClick={openAdd}
            className="btn-primary py-2.5 px-5 rounded-xl inline-flex items-center gap-2 text-sm font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>
              {mode === "dishes"
                ? locale === "hy"
                  ? "Ավելացնել առաջին ուտեստը"
                  : "Add First Dish"
                : locale === "hy"
                ? "Ավելացնել առաջին սեթը"
                : "Add First Set"}
            </span>
          </button>
        </div>
      ) : visibleItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[hsl(var(--border))] p-10 text-center bg-[hsl(var(--muted))]/20 space-y-3">
          <p className="text-sm font-semibold text-[hsl(var(--muted-foreground))]">
            {locale === "hy"
              ? `«${getDishCategoryLabel(activeCategory, locale)}» բաժնում դեռ ուտեստներ չկան։`
              : `No dishes in "${getDishCategoryLabel(activeCategory, locale)}" yet.`}
          </p>
          <button
            type="button"
            onClick={openAdd}
            className="btn-primary py-2 px-4 rounded-xl inline-flex items-center gap-2 text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>
              {locale === "hy"
                ? `Ավելացնել «${getDishCategoryLabel(activeCategory, locale)}» բաժնում`
                : `Add to ${getDishCategoryLabel(activeCategory, locale)}`}
            </span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {visibleItems.map(({ item, index }) => (
            <div
              key={item._id || index}
              className="group rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] overflow-hidden shadow-sm hover:shadow-md hover:border-emerald-500/40 transition-all flex flex-col"
            >
              <div className="relative h-44 bg-[hsl(var(--muted))]/40 overflow-hidden">
                {item.image ? (
                  <img
                    src={item.image}
                    alt={item.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center text-[hsl(var(--muted-foreground))]/50">
                    <ImagePlus className="w-8 h-8 mb-1" />
                    <span className="text-[11px]">{locale === "hy" ? "Առանց նկարի" : "No photo"}</span>
                  </div>
                )}

                {item.isPromoted && (
                  <div className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-gradient-to-r from-amber-500 to-orange-500 text-white text-[10px] font-bold flex items-center gap-1 shadow-md">
                    <Sparkles className="w-3 h-3" />
                    <span>{locale === "hy" ? "Գովազդվող" : "Promoted"}</span>
                  </div>
                )}

                <div className="absolute top-3 right-3 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEdit(index)}
                    className="p-2 rounded-xl bg-black/60 backdrop-blur-md text-white hover:bg-amber-500 transition-colors cursor-pointer"
                    title={locale === "hy" ? "Խմբագրել" : "Edit"}
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteItem(index)}
                    className="p-2 rounded-xl bg-black/60 backdrop-blur-md text-white hover:bg-red-500 transition-colors cursor-pointer"
                    title={locale === "hy" ? "Ջնջել" : "Delete"}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {mode === "dishes" && item.category && (
                  <div className="absolute bottom-2.5 left-3 px-2.5 py-0.5 rounded-lg bg-black/65 backdrop-blur-md text-white text-[10px] font-semibold">
                    {getDishCategoryLabel(item.category, locale)}
                  </div>
                )}
              </div>

              <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="font-bold text-base leading-snug">{item.name}</h4>
                    <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold text-xs border border-emerald-500/20">
                      <Tag className="w-3 h-3" />
                      {Number(item.price || 0).toLocaleString()} AMD
                    </span>
                  </div>

                  {(item.ingredients || item.description) && (
                    <p className="text-xs text-[hsl(var(--muted-foreground))] mt-2 line-clamp-3 leading-relaxed">
                      <span className="font-semibold text-[hsl(var(--foreground))]/80">
                        {locale === "hy" ? "Բաղադրություն․ " : "Ingredients: "}
                      </span>
                      {item.ingredients || item.description}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-[hsl(var(--border))]/50 text-[11px] font-semibold text-[hsl(var(--muted-foreground))]">
                  {item.weight && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[hsl(var(--muted))]/60">
                      <Scale className="w-3 h-3 text-emerald-500" />
                      {item.weight}
                    </span>
                  )}
                  {mode === "sets" && item.pax && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[hsl(var(--muted))]/60">
                      <Users className="w-3 h-3 text-amber-500" />
                      {item.pax} {locale === "hy" ? "անձ" : "pax"}
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm overscroll-contain">
          <div className="bg-[hsl(var(--card))] border border-[hsl(var(--border))] rounded-2xl shadow-2xl w-full max-w-xl max-h-[92vh] overflow-hidden flex flex-col">
            <div className="px-6 py-4 border-b border-[hsl(var(--border))] flex items-center justify-between bg-[hsl(var(--muted))]/30">
              <h3 className="text-lg font-bold">
                {editingIndex !== null
                  ? mode === "dishes"
                    ? locale === "hy"
                      ? "Խմբագրել Ուտեստը"
                      : "Edit Dish"
                    : locale === "hy"
                    ? "Խմբագրել Սեթը"
                    : "Edit Set"
                  : mode === "dishes"
                  ? locale === "hy"
                    ? "Նոր Ուտեստ"
                    : "New Dish"
                  : locale === "hy"
                  ? "Նոր Սեթ"
                  : "New Set"}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-[hsl(var(--muted))] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form id="menuSetForm" onSubmit={handleSaveItem} className="p-6 overflow-y-auto overscroll-contain space-y-4">
              {/* Image Picker */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[hsl(var(--muted-foreground))] mb-2">
                  {locale === "hy" ? "Նկար" : "Photo"}
                </label>
                <div className="flex items-center gap-4">
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    className="w-28 h-28 rounded-2xl border-2 border-dashed border-[hsl(var(--border))] hover:border-emerald-500 transition-colors flex items-center justify-center overflow-hidden bg-[hsl(var(--muted))]/30 cursor-pointer shrink-0 relative"
                  >
                    {uploadingImg ? (
                      <Loader2 className="w-6 h-6 animate-spin text-emerald-500" />
                    ) : formState.image ? (
                      <img src={formState.image} alt="Preview" className="w-full h-full object-cover" />
                    ) : (
                      <div className="text-center p-2">
                        <ImagePlus className="w-6 h-6 mx-auto text-[hsl(var(--muted-foreground))]" />
                        <span className="text-[10px] text-[hsl(var(--muted-foreground))] block mt-1">
                          {locale === "hy" ? "Ներբեռնել" : "Upload"}
                        </span>
                      </div>
                    )}
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleImageUpload}
                    className="hidden"
                  />
                  <div className="flex-1 space-y-2">
                    <input
                      type="text"
                      value={formState.image}
                      onChange={(e) => setFormState({ ...formState, image: e.target.value })}
                      placeholder={locale === "hy" ? "Կամ տեղադրեք նկարի հղումը (URL)..." : "Or paste image URL..."}
                      className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3.5 py-2 text-xs outline-none focus:border-emerald-500"
                    />
                    {formState.image && (
                      <button
                        type="button"
                        onClick={() => setFormState({ ...formState, image: "" })}
                        className="text-xs text-red-500 hover:underline cursor-pointer"
                      >
                        {locale === "hy" ? "Հեռացնել նկարը" : "Remove photo"}
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold mb-1">
                    {mode === "dishes"
                      ? locale === "hy"
                        ? "Ուտեստի անվանումը *"
                        : "Dish Name *"
                      : locale === "hy"
                      ? "Սեթի անվանումը *"
                      : "Set Name *"}
                  </label>
                  <input
                    required
                    type="text"
                    value={formState.name}
                    onChange={(e) => setFormState({ ...formState, name: e.target.value })}
                    placeholder={
                      mode === "dishes"
                        ? locale === "hy"
                          ? "օր. Խոզի խորոված"
                          : "e.g. Pork BBQ"
                        : locale === "hy"
                        ? "օր. Ընտանեկան Սեթ #1"
                        : "e.g. Family Set #1"
                    }
                    className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
                  />
                </div>

                {mode === "dishes" ? (
                  <div>
                    <label
                      htmlFor="dish-category-select"
                      className="block text-xs font-bold mb-1"
                    >
                      {locale === "hy" ? "Սննդի բաժին / Կատեգորիա *" : locale === "ru" ? "Раздел меню *" : "Food Section / Category *"}
                    </label>
                    <CustomSelect
                      id="dish-category-select"
                      maxDropdownHeight={460}
                      value={formState.category}
                      onChange={(nextCategory) =>
                        setFormState({ ...formState, category: nextCategory })
                      }
                      options={[
                        ...DISH_CATEGORIES.map((c) => ({
                          value: c.id,
                          label: locale === "ru" ? c.ru : locale === "en" ? c.en : c.hy,
                        })),
                        ...(formState.category &&
                        !DISH_CATEGORIES.some((c) => c.id === formState.category)
                          ? [{ value: formState.category, label: formState.category }]
                          : []),
                      ]}
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-bold mb-1">
                      {locale === "hy" ? "Անձանց քանակը (Pax)" : "Servings (Pax)"}
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      value={formState.pax}
                      onChange={(e) =>
                        setFormState({
                          ...formState,
                          pax: sanitizeNumericInput(e.target.value, false),
                        })
                      }
                      placeholder="2"
                      className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold mb-1">
                    {locale === "hy" ? "Գինը (AMD) *" : "Price (AMD) *"}
                  </label>
                  <input
                    required
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    value={formState.price}
                    onChange={(e) =>
                      setFormState({
                        ...formState,
                        price: sanitizeNumericInput(e.target.value, false),
                      })
                    }
                    placeholder="4500"
                    className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">
                    {locale === "hy" ? "Քաշը / Չափաբաժինը" : "Weight / Portion"}
                  </label>
                  <div className="flex items-stretch rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] overflow-hidden focus-within:border-emerald-500 transition-colors">
                    <input
                      type="text"
                      inputMode={formState.weightUnit === "kg" ? "decimal" : "numeric"}
                      value={formState.weight}
                      onChange={(e) =>
                        setFormState({
                          ...formState,
                          weight: sanitizeNumericInput(
                            e.target.value,
                            formState.weightUnit === "kg"
                          ),
                        })
                      }
                      placeholder={formState.weightUnit === "kg" ? "1.8" : "350"}
                      className="flex-1 min-w-0 bg-transparent px-3.5 py-2.5 text-sm outline-none tabular-nums"
                    />
                    <div className="flex items-center p-1 gap-0.5 bg-[hsl(var(--muted))]/45 border-l border-[hsl(var(--border))] shrink-0">
                      {(["g", "kg"] as const).map((unit) => {
                        const active = formState.weightUnit === unit;
                        const unitText =
                          unit === "g"
                            ? locale === "hy"
                              ? "գ"
                              : locale === "ru"
                                ? "г"
                                : "g"
                            : locale === "hy"
                              ? "կգ"
                              : locale === "ru"
                                ? "кг"
                                : "kg";
                        return (
                          <button
                            key={unit}
                            type="button"
                            onClick={() =>
                              setFormState((prev) => ({
                                ...prev,
                                weightUnit: unit,
                                weight: sanitizeNumericInput(prev.weight, unit === "kg"),
                              }))
                            }
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                              active
                                ? "bg-emerald-500 text-white shadow-sm"
                                : "text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
                            }`}
                          >
                            {unitText}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">
                  {locale === "hy" ? "Բաղադրությունը" : "Ingredients / Composition"}
                </label>
                <textarea
                  rows={3}
                  value={formState.ingredients}
                  onChange={(e) => setFormState({ ...formState, ingredients: e.target.value })}
                  placeholder={
                    mode === "dishes"
                      ? locale === "hy"
                        ? "օր. Տավարի միս, լոլիկ, պղպեղ, կանաչի, սոխ, հատուկ սոուս"
                        : "e.g. Beef tenderloin, tomatoes, fresh herbs, spices"
                      : locale === "hy"
                      ? "օր. Խոզի խորոված 600գ, Լուլա քաբաբ 400գ, Ամառային աղցան, Կարտոֆիլ ֆրի, Լավաշ, 2 հյութ"
                      : "e.g. Pork BBQ 600g, Lula Kebab 400g, Summer Salad, Fries, Lavash"
                  }
                  className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500 resize-none"
                />
              </div>
            </form>

            <div className="px-6 py-4 border-t border-[hsl(var(--border))] flex justify-end gap-3 bg-[hsl(var(--muted))]/30">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 text-sm font-medium text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] cursor-pointer"
              >
                {locale === "hy" ? "Չեղարկել" : "Cancel"}
              </button>
              <button
                type="submit"
                form="menuSetForm"
                disabled={saving}
                className="btn-primary py-2.5 px-6 rounded-xl text-sm font-semibold cursor-pointer flex items-center gap-2"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{locale === "hy" ? "Պահպանել" : "Save"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
