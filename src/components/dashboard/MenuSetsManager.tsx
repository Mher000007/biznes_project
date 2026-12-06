"use client";
import React, { useState, useEffect, useRef } from "react";
import axios from "axios";
import { getApiUrl } from "@/lib/utils";
import { useI18n } from "@/i18n";
import { compressImageFile } from "@/lib/imageUtils";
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

const DISH_CATEGORIES = [
  { id: "Տաք ուտեստներ", hy: "Տաք ուտեստներ", en: "Main Dishes", ru: "Горячие блюда" },
  { id: "Խորոված և Մսեղեն", hy: "Խորոված և Մսեղեն", en: "BBQ & Meats", ru: "Шашлык и мясо" },
  { id: "Աղցաններ", hy: "Աղցաններ", en: "Salads", ru: "Салаты" },
  { id: "Ապուրներ", hy: "Ապուրներ", en: "Soups", ru: "Супы" },
  { id: "Նախուտեստներ", hy: "Նախուտեստներ", en: "Appetizers", ru: "Закуски" },
  { id: "Խմորեղեն և Պիցցա", hy: "Խմորեղեն և Պիցցա", en: "Bakery & Pizza", ru: "Выпечка и пицца" },
  { id: "Աղանդեր", hy: "Աղանդեր", en: "Desserts", ru: "Десерты" },
  { id: "Ըմպելիքներ", hy: "Ըմպելիքներ", en: "Drinks", ru: "Напитки" },
];

export default function MenuSetsManager({ mode, businessId }: MenuSetsManagerProps) {
  const { locale } = useI18n();
  const [resolvedBizId, setResolvedBizId] = useState<string | null>(businessId);
  const [dishes, setDishes] = useState<DishItem[]>([]);
  const [sets, setSets] = useState<SetItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [uploadingImg, setUploadingImg] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [formState, setFormState] = useState({
    name: "",
    category: DISH_CATEGORIES[0].id,
    price: "",
    weight: "",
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
      category: DISH_CATEGORIES[0].id,
      price: "",
      weight: "",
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
      setFormState({
        name: item.name || "",
        category: item.category || DISH_CATEGORIES[0].id,
        price: String(item.price ?? ""),
        weight: item.weight || "",
        pax: "2",
        ingredients: item.ingredients || item.description || "",
        description: item.description || "",
        image: item.image || "",
      });
    } else {
      const item = sets[index];
      setFormState({
        name: item.name || "",
        category: "Set",
        price: String(item.price ?? ""),
        weight: item.weight || "",
        pax: String(item.pax ?? "2"),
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
    const numericPrice = Math.max(0, Number(formState.price) || 0);
    if (!formState.name.trim()) return;

    if (mode === "dishes") {
      const entry: DishItem = {
        ...(editingIndex !== null && dishes[editingIndex]?._id ? { _id: dishes[editingIndex]._id } : {}),
        name: formState.name.trim(),
        category: formState.category,
        price: numericPrice,
        weight: formState.weight.trim(),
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
        weight: formState.weight.trim(),
        pax: Math.max(1, Number(formState.pax) || 2),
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
                ? "Ավելացրեք ձեր առաջին ուտեստը՝ նկարով, գնով և բաղադրությամբ, որպեսզի հաճախորդները կարողանան կազմել անհատական մենյու։"
                : "Add your first dish with image, price, and ingredients so customers can build custom orders."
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
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {items.map((item: any, index: number) => (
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
                    {item.category}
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
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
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

            <form id="menuSetForm" onSubmit={handleSaveItem} className="p-6 overflow-y-auto space-y-4">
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
                    <label className="block text-xs font-bold mb-1">
                      {locale === "hy" ? "Բաժին / Կատեգորիա" : "Category"}
                    </label>
                    <select
                      value={formState.category}
                      onChange={(e) => setFormState({ ...formState, category: e.target.value })}
                      className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
                    >
                      {DISH_CATEGORIES.map((c) => (
                        <option key={c.id} value={c.id}>
                          {locale === "ru" ? c.ru : locale === "en" ? c.en : c.hy}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-bold mb-1">
                      {locale === "hy" ? "Անձանց քանակը (Pax)" : "Servings (Pax)"}
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={formState.pax}
                      onChange={(e) => setFormState({ ...formState, pax: e.target.value })}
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
                    type="number"
                    min="0"
                    value={formState.price}
                    onChange={(e) => setFormState({ ...formState, price: e.target.value })}
                    placeholder="4500"
                    className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">
                    {locale === "hy" ? "Քաշը / Չափաբաժինը" : "Weight / Portion"}
                  </label>
                  <input
                    type="text"
                    value={formState.weight}
                    onChange={(e) => setFormState({ ...formState, weight: e.target.value })}
                    placeholder={mode === "dishes" ? "350 գ" : "1.8 կգ"}
                    className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
                  />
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
