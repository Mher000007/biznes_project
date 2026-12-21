"use client";

import React, { useMemo, useState } from "react";
import api from "@/lib/api";
import { sortWithPinnedSlots } from "@/lib/promotionSort";
import StatusRibbon, {
  FEATURED_STATUS_PRESETS,
  resolveFeaturedStatusDisplay,
  type FeaturedBadgeInfo,
} from "@/components/common/StatusRibbon";
import {
  Award,
  ArrowDown,
  ArrowUp,
  Check,
  Crown,
  GripVertical,
  Layers,
  Lock,
  MapPin,
  Pin,
  PinOff,
  PlusCircle,
  Radar,
  Search,
  Sparkles,
  Star,
  Tag,
  Trash2,
  Unlock,
  Utensils,
  X,
} from "lucide-react";

const C = {
  bg: "#1e1e2e",
  surface: "#252538",
  card: "#2a2a42",
  border: "rgba(255,255,255,0.09)",
  text: "#e8e8f8",
  muted: "rgba(220,220,255,0.58)",
  faint: "rgba(200,200,255,0.34)",
  violet: "#c4b5fd",
  violetDim: "rgba(167,139,250,0.22)",
  green: "#86efac",
  greenDim: "rgba(134,239,172,0.15)",
  amber: "#fcd34d",
  amberDim: "rgba(252,211,77,0.15)",
  red: "#fca5a5",
  redDim: "rgba(252,165,165,0.15)",
  emerald: "#6ee7b7",
};

export type AdminAdSection =
  | "menu_showcase_logo"
  | "menu_dish_ad"
  | "recommended_restaurant"
  | "premium_logo_slider"
  | "discover_badge_map"
  | "nearby_map_slider";

interface SectionConfig {
  key: AdminAdSection;
  label: string;
  desc: string;
  Icon: React.ElementType;
}

const SECTIONS: SectionConfig[] = [
  {
    key: "menu_showcase_logo",
    label: "Մենյուների բաժնի լոգո",
    desc: "«Մենյու և առաջարկներ» բաժնի ու /menus-ի առաջին շարքում բիզնեսի լոգոն և տարբերանշանը։",
    Icon: Award,
  },
  {
    key: "menu_dish_ad",
    label: "Հատուկ առաջարկ ուտեստներ",
    desc: "Ուտեստների հատուկ գներ, «Հատուկ առաջարկ» տարբերանշան և Spotlight ցուցափեղկ։",
    Icon: Utensils,
  },
  {
    key: "recommended_restaurant",
    label: "Առաջարկվող բիզնեսներ",
    desc: "Գլխավոր էջի «Առաջարկվող բիզնեսներ» սլայդեր և անկյունային տարբերանշան։",
    Icon: Sparkles,
  },
  {
    key: "premium_logo_slider",
    label: "Լոգոների սլայդեր",
    desc: "Գլխավոր էջի վերին պրեմիում լոգոների շարժվող ժապավեն։",
    Icon: Layers,
  },
  {
    key: "discover_badge_map",
    label: "Discover և քարտեզ",
    desc: "/discover կատալոգի վերին դիրք և քարտեզի ոսկե աստղ պին։",
    Icon: MapPin,
  },
  {
    key: "nearby_map_slider",
    label: "Մոտակայքի սլայդեր (քարտեզ)",
    desc: "Քարտեզի «Մոտակայքում» ռադարի ներքևի սլայդերի առաջին շարքերում ցուցադրում։",
    Icon: Radar,
  },
];

interface QueueEntry {
  uid: string;
  businessId: string;
  promoId?: string;
  business: any;
  title: string;
  subtitle?: string;
  image?: string;
  expiresAt?: string;
  order: number;
  isPinned: boolean;
  pinnedPosition?: number;
  grantedByAdmin?: boolean;
  grantedByRole?: "admin" | "staff";
  grantedByName?: string;
  pricePaid?: number;
  specialPrice?: number;
  originalPrice?: number;
  badgeInfo?: FeaturedBadgeInfo | null;
  maxMenuSpecialOffers?: number;
}

function isFutureDate(d?: string | Date | null): boolean {
  if (!d) return true;
  return new Date(d).getTime() > Date.now();
}

export default function AdminAdsControlPanel({
  businesses,
  onBusinessesChange,
  authHeaders,
  onReloadBusinesses,
}: {
  businesses: any[];
  onBusinessesChange: (next: any[]) => void;
  authHeaders: () => Record<string, any>;
  onReloadBusinesses?: () => Promise<void> | void;
}) {
  const [activeSection, setActiveSection] = useState<AdminAdSection>("menu_showcase_logo");
  const [savingOrder, setSavingOrder] = useState(false);
  const [draggedUid, setDraggedUid] = useState<string | null>(null);
  const [dragOverUid, setDragOverUid] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Grant / Edit Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [modalBizSearch, setModalBizSearch] = useState("");
  const [selectedBizId, setSelectedBizId] = useState("");
  const [durationPreset, setDurationPreset] = useState<number>(30);
  const [customDays, setCustomDays] = useState<string>("30");
  const [isPinnedModal, setIsPinnedModal] = useState(false);
  const [pinnedPosModal, setPinnedPosModal] = useState<string>("1");
  const [statusKey, setStatusKey] = useState("recommended");
  const [statusLabel, setStatusLabel] = useState("");
  const [badgeColor, setBadgeColor] = useState("#00c85373");
  const [foldColor, setFoldColor] = useState("#00963f66");
  const [maxOffersLimit, setMaxOffersLimit] = useState<string>("");
  const [selectedDishOffers, setSelectedDishOffers] = useState<
    Array<{
      key: string;
      targetItemId: string;
      targetItemName: string;
      targetItemType: "dish" | "set";
      targetItemImage: string;
      originalPrice: number;
      specialPrice: string;
      tagline: string;
    }>
  >([]);
  const [submitting, setSubmitting] = useState(false);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3200);
  };

  const sectionCounts = useMemo(() => {
    const counts: Record<AdminAdSection, number> = {
      menu_showcase_logo: 0,
      menu_dish_ad: 0,
      recommended_restaurant: 0,
      premium_logo_slider: 0,
      discover_badge_map: 0,
      nearby_map_slider: 0,
    };

    for (const b of businesses) {
      const activePromos = Array.isArray(b.promotions)
        ? b.promotions.filter((p: any) => p.active && isFutureDate(p.expiresAt))
        : [];
      if (
        (b.menuShowcase?.active && isFutureDate(b.menuShowcase.expiresAt)) ||
        activePromos.some((p: any) => p.type === "menu_showcase_logo")
      ) {
        counts.menu_showcase_logo++;
      }
      counts.menu_dish_ad += activePromos.filter((p: any) => p.type === "menu_dish_ad").length;
      if (b.featuredSlider?.active && isFutureDate(b.featuredSlider.expiresAt)) {
        counts.recommended_restaurant++;
      }
      if (b.premiumSlider?.active && isFutureDate(b.premiumSlider.expiresAt)) {
        counts.premium_logo_slider++;
      }
      if (
        (b.discoverBoost?.active && isFutureDate(b.discoverBoost.expiresAt)) ||
        activePromos.some((p: any) => p.type === "discover_badge_map")
      ) {
        counts.discover_badge_map++;
      }
      if (
        (b.nearbySliderBoost?.active && isFutureDate(b.nearbySliderBoost.expiresAt)) ||
        activePromos.some((p: any) => p.type === "nearby_map_slider")
      ) {
        counts.nearby_map_slider++;
      }
    }
    return counts;
  }, [businesses]);

  const queueItems: QueueEntry[] = useMemo(() => {
    const list: QueueEntry[] = [];

    for (const b of businesses) {
      const activePromos = Array.isArray(b.promotions)
        ? b.promotions.filter((p: any) => p.active && isFutureDate(p.expiresAt))
        : [];

      if (activeSection === "menu_showcase_logo") {
        const promo = activePromos.find((p: any) => p.type === "menu_showcase_logo");
        const sec = b.menuShowcase;
        if ((sec?.active && isFutureDate(sec.expiresAt)) || promo) {
          list.push({
            uid: String(b._id),
            businessId: String(b._id),
            business: b,
            title: b.name,
            subtitle: b.city || "Yerevan",
            image: b.logo,
            expiresAt: sec?.expiresAt || promo?.expiresAt,
            order: typeof sec?.order === "number" ? sec.order : 9999,
            isPinned: Boolean(sec?.isPinned),
            pinnedPosition: sec?.pinnedPosition,
            grantedByAdmin: promo?.grantedByAdmin ?? !promo,
            grantedByRole: promo?.grantedByRole ?? sec?.grantedByRole ?? ((promo?.grantedByAdmin ?? !promo) ? "admin" : undefined),
            grantedByName: promo?.grantedByName ?? sec?.grantedByName,
            pricePaid: promo?.pricePaid ?? 0,
            badgeInfo: sec,
            maxMenuSpecialOffers: b.adLimits?.maxMenuSpecialOffers,
          });
        }
      } else if (activeSection === "recommended_restaurant") {
        const promo = activePromos.find((p: any) => p.type === "recommended_restaurant");
        const sec = b.featuredSlider;
        if (sec?.active && isFutureDate(sec.expiresAt)) {
          list.push({
            uid: String(b._id),
            businessId: String(b._id),
            business: b,
            title: b.name,
            subtitle: b.city || "Yerevan",
            image: b.logo,
            expiresAt: sec.expiresAt,
            order: typeof sec.order === "number" ? sec.order : 9999,
            isPinned: Boolean(sec.isPinned),
            pinnedPosition: sec.pinnedPosition,
            grantedByAdmin: promo?.grantedByAdmin ?? !promo,
            grantedByRole: promo?.grantedByRole ?? sec?.grantedByRole ?? ((promo?.grantedByAdmin ?? !promo) ? "admin" : undefined),
            grantedByName: promo?.grantedByName ?? sec?.grantedByName,
            pricePaid: promo?.pricePaid ?? 0,
            badgeInfo: sec,
          });
        }
      } else if (activeSection === "premium_logo_slider") {
        const promo = activePromos.find((p: any) => p.type === "premium_logo_slider");
        const sec = b.premiumSlider;
        if (sec?.active && isFutureDate(sec.expiresAt)) {
          list.push({
            uid: String(b._id),
            businessId: String(b._id),
            business: b,
            title: b.name,
            subtitle: b.city || "Yerevan",
            image: b.logo,
            expiresAt: sec.expiresAt,
            order: typeof sec.order === "number" ? sec.order : 9999,
            isPinned: Boolean(sec.isPinned),
            pinnedPosition: sec.pinnedPosition,
            grantedByAdmin: promo?.grantedByAdmin ?? !promo,
            grantedByRole: promo?.grantedByRole ?? sec?.grantedByRole ?? ((promo?.grantedByAdmin ?? !promo) ? "admin" : undefined),
            grantedByName: promo?.grantedByName ?? sec?.grantedByName,
            pricePaid: promo?.pricePaid ?? 0,
          });
        }
      } else if (activeSection === "discover_badge_map") {
        const promo = activePromos.find((p: any) => p.type === "discover_badge_map");
        const sec = b.discoverBoost;
        if ((sec?.active && isFutureDate(sec.expiresAt)) || promo) {
          list.push({
            uid: String(b._id),
            businessId: String(b._id),
            business: b,
            title: b.name,
            subtitle: `${b.city || "Yerevan"}${b.address ? ` · ${b.address}` : ""}`,
            image: b.logo,
            expiresAt: sec?.expiresAt || promo?.expiresAt,
            order: typeof sec?.order === "number" ? sec.order : 9999,
            isPinned: Boolean(sec?.isPinned),
            pinnedPosition: sec?.pinnedPosition,
            grantedByAdmin: promo?.grantedByAdmin ?? !promo,
            grantedByRole: promo?.grantedByRole ?? sec?.grantedByRole ?? ((promo?.grantedByAdmin ?? !promo) ? "admin" : undefined),
            grantedByName: promo?.grantedByName ?? sec?.grantedByName,
            pricePaid: promo?.pricePaid ?? 0,
            badgeInfo: sec?.badgeLabel
              ? { active: true, status: "custom", statusLabel: sec.badgeLabel, badgeColor: "#d97706", foldColor: "#78350f" }
              : null,
          });
        }
      } else if (activeSection === "nearby_map_slider") {
        const promo = activePromos.find((p: any) => p.type === "nearby_map_slider");
        const sec = b.nearbySliderBoost;
        if ((sec?.active && isFutureDate(sec.expiresAt)) || promo) {
          list.push({
            uid: String(b._id),
            businessId: String(b._id),
            business: b,
            title: b.name,
            subtitle: `${b.city || "Yerevan"}${b.address ? ` · ${b.address}` : ""}`,
            image: b.logo,
            expiresAt: sec?.expiresAt || promo?.expiresAt,
            order: typeof sec?.order === "number" ? sec.order : 9999,
            isPinned: Boolean(sec?.isPinned),
            pinnedPosition: sec?.pinnedPosition,
            grantedByAdmin: promo?.grantedByAdmin ?? !promo,
            grantedByRole: promo?.grantedByRole ?? sec?.grantedByRole ?? ((promo?.grantedByAdmin ?? !promo) ? "admin" : undefined),
            grantedByName: promo?.grantedByName ?? sec?.grantedByName,
            pricePaid: promo?.pricePaid ?? 0,
            badgeInfo: sec?.badgeLabel
              ? { active: true, status: "custom", statusLabel: sec.badgeLabel, badgeColor: "#d97706", foldColor: "#78350f" }
              : null,
          });
        }
      } else if (activeSection === "menu_dish_ad") {
        for (const promo of activePromos) {
          if (promo.type !== "menu_dish_ad") continue;
          list.push({
            uid: `${b._id}:${promo._id}`,
            businessId: String(b._id),
            promoId: String(promo._id),
            business: b,
            title: promo.targetItemName || b.name,
            subtitle: `${b.name}${promo.tagline ? ` · "${promo.tagline}"` : ""}`,
            image: promo.targetItemImage || b.logo,
            expiresAt: promo.expiresAt,
            order: typeof promo.priorityOrder === "number" ? promo.priorityOrder : 9999,
            isPinned: Boolean(promo.isPinned),
            pinnedPosition: promo.pinnedPosition,
            grantedByAdmin: Boolean(promo.grantedByAdmin),
            grantedByRole: promo.grantedByRole ?? (promo.grantedByAdmin ? "admin" : undefined),
            grantedByName: promo.grantedByName,
            pricePaid: promo.pricePaid ?? 0,
            specialPrice: promo.specialPrice,
            originalPrice: promo.originalPrice,
            maxMenuSpecialOffers: b.adLimits?.maxMenuSpecialOffers,
          });
        }
      }
    }

    return sortWithPinnedSlots(list, (item) => ({
      order: item.order,
      isPinned: item.isPinned,
      pinnedPosition: item.pinnedPosition,
    }));
  }, [businesses, activeSection]);

  const persistSectionOrder = async (nextItems: QueueEntry[], toastText = "Դասավորությունն ու ֆիկսումները պահպանված են") => {
    setSavingOrder(true);
    try {
      const payloadItems = nextItems.map((entry, idx) => ({
        businessId: entry.businessId,
        promoId: entry.promoId,
        order: idx,
        isPinned: entry.isPinned,
        pinnedPosition: entry.isPinned ? idx : undefined,
      }));

      await api.put(
        `/admin/ads/section-reorder`,
        { section: activeSection, items: payloadItems },
        { headers: authHeaders() }
      );

      // Update local state optimistically in sync with server
      const sectionKeyMap: Record<string, string> = {
        menu_showcase_logo: "menuShowcase",
        recommended_restaurant: "featuredSlider",
        premium_logo_slider: "premiumSlider",
        discover_badge_map: "discoverBoost",
        nearby_map_slider: "nearbySliderBoost",
      };

      const nextBusinesses = businesses.map((biz) => {
        if (activeSection === "menu_dish_ad") {
          const matching = payloadItems.filter((p) => p.businessId === biz._id);
          if (matching.length === 0 || !Array.isArray(biz.promotions)) return biz;
          return {
            ...biz,
            promotions: biz.promotions.map((p: any) => {
              const found = matching.find((m) => m.promoId && m.promoId === String(p._id));
              if (!found) return p;
              return {
                ...p,
                priorityOrder: found.order,
                isPinned: found.isPinned,
                pinnedPosition: found.pinnedPosition,
              };
            }),
          };
        }
        const field = sectionKeyMap[activeSection];
        const found = payloadItems.find((p) => p.businessId === biz._id);
        if (!field || !found) return biz;
        return {
          ...biz,
          [field]: {
            ...(biz[field] || {}),
            active: true,
            order: found.order,
            isPinned: found.isPinned,
            pinnedPosition: found.pinnedPosition,
          },
        };
      });

      onBusinessesChange(nextBusinesses);
      showToast(toastText);
    } catch (err: any) {
      alert(err?.response?.data?.message || err?.message || "Failed to save ordering");
    } finally {
      setSavingOrder(false);
    }
  };

  const handleMoveItem = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= queueItems.length) return;
    const copy = [...queueItems];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    const normalized = copy.map((entry, i) => ({
      ...entry,
      order: i,
      pinnedPosition: entry.isPinned ? i : undefined,
    }));
    void persistSectionOrder(normalized);
  };

  const handleTogglePin = (index: number) => {
    const copy = queueItems.map((entry, i) => {
      if (i !== index) return entry;
      const nextPin = !entry.isPinned;
      return {
        ...entry,
        isPinned: nextPin,
        order: i,
        pinnedPosition: nextPin ? i : undefined,
      };
    });
    const entry = copy[index];
    void persistSectionOrder(
      copy,
      entry.isPinned
        ? `Տեղադրումը ֆիկսվեց #${index + 1} դիրքում`
        : "Դիրքի ֆիկսումը հանվեց"
    );
  };

  const handleSetPosition = (fromIdx: number, rawOneBased: number) => {
    const target = Math.max(0, Math.min(queueItems.length - 1, Math.round(rawOneBased) - 1));
    if (target === fromIdx) return;
    const copy = [...queueItems];
    const [moved] = copy.splice(fromIdx, 1);
    copy.splice(target, 0, { ...moved, isPinned: true });
    const normalized = copy.map((entry, i) => ({
      ...entry,
      order: i,
      pinnedPosition: entry.isPinned ? i : undefined,
    }));
    void persistSectionOrder(normalized, `Տեղափոխվեց և ֆիկսվեց #${target + 1} դիրքում`);
  };

  const handleRevoke = async (entry: QueueEntry) => {
    if (!confirm(`Կանգնեցնե՞լ «${entry.title}» գովազդը այս հատվածից։`)) return;
    try {
      const res = await api.delete(`/admin/ads/revoke`, {
        headers: authHeaders(),
        params: {
          businessId: entry.businessId,
          section: activeSection,
          ...(entry.promoId ? { promoId: entry.promoId } : {}),
        },
      });
      if (res.data?.success && res.data.data) {
        onBusinessesChange(
          businesses.map((b) => (b._id === entry.businessId ? res.data.data : b))
        );
        showToast("Գովազդը կանգնեցվեց");
      }
    } catch (err: any) {
      alert(err?.response?.data?.message || err?.message || "Failed to stop ad");
    }
  };

  const openModalForBusiness = (biz?: any) => {
    setModalBizSearch("");
    if (biz) {
      setSelectedBizId(biz._id);
      setMaxOffersLimit(
        typeof biz.adLimits?.maxMenuSpecialOffers === "number"
          ? String(biz.adLimits.maxMenuSpecialOffers)
          : ""
      );
      const sec =
        activeSection === "menu_showcase_logo"
          ? biz.menuShowcase
          : activeSection === "recommended_restaurant"
            ? biz.featuredSlider
            : activeSection === "premium_logo_slider"
              ? biz.premiumSlider
              : activeSection === "discover_badge_map"
                ? biz.discoverBoost
                : activeSection === "nearby_map_slider"
                  ? biz.nearbySliderBoost
                  : null;
      setIsPinnedModal(Boolean(sec?.isPinned));
      setPinnedPosModal(
        typeof sec?.pinnedPosition === "number" ? String(sec.pinnedPosition + 1) : "1"
      );
      setStatusKey(sec?.status || "recommended");
      setStatusLabel(sec?.statusLabel || sec?.badgeLabel || "");
      setBadgeColor(sec?.badgeColor || "#00c85373");
      setFoldColor(sec?.foldColor || "#00963f66");
      setSelectedDishOffers([]);
    } else {
      setSelectedBizId("");
      setIsPinnedModal(false);
      setPinnedPosModal(String(queueItems.length + 1));
      setStatusKey("recommended");
      setStatusLabel("");
      setBadgeColor("#00c85373");
      setFoldColor("#00963f66");
      setMaxOffersLimit("");
      setSelectedDishOffers([]);
    }
    setDurationPreset(30);
    setCustomDays("30");
    setModalOpen(true);
  };

  const modalBusiness = useMemo(
    () => businesses.find((b) => b._id === selectedBizId) || null,
    [businesses, selectedBizId]
  );

  const modalDishOptions = useMemo(() => {
    if (!modalBusiness) return [];
    return [
      ...((modalBusiness.menu || []).map((m: any, i: number) => ({
        key: `dish:${m._id || i}`,
        id: String(m._id || `dish-${i}`),
        type: "dish" as const,
        name: m.name,
        price: Number(m.price) || 0,
        image: m.image || "",
      })) || []),
      ...((modalBusiness.sets || []).map((s: any, i: number) => ({
        key: `set:${s._id || i}`,
        id: String(s._id || `set-${i}`),
        type: "set" as const,
        name: s.name,
        price: Number(s.price) || 0,
        image: s.image || "",
      })) || []),
    ];
  }, [modalBusiness]);

  const handleGrantFreeAd = async () => {
    if (!selectedBizId) return;
    setSubmitting(true);
    try {
      const effectiveDays =
        durationPreset === -1
          ? -1
          : Math.max(1, Number(customDays) || durationPreset || 30);

      const res = await api.post(
        `/admin/ads/grant`,
        {
          businessId: selectedBizId,
          section: activeSection,
          durationInDays: effectiveDays,
          isPinned: isPinnedModal,
          pinnedPosition: isPinnedModal ? Math.max(0, (Number(pinnedPosModal) || 1) - 1) : undefined,
          status: statusKey,
          statusLabel: statusLabel.trim(),
          badgeColor: statusKey === "none" ? "" : badgeColor,
          foldColor: statusKey === "none" ? "" : foldColor,
          badgeLabel: statusLabel.trim() || "Հատուկ առաջարկ",
          maxMenuSpecialOffers: maxOffersLimit.trim() ? Number(maxOffersLimit) : 0,
          offerItems:
            activeSection === "menu_dish_ad"
              ? selectedDishOffers.map((o) => ({
                targetItemId: o.targetItemId,
                targetItemName: o.targetItemName,
                targetItemType: o.targetItemType,
                targetItemImage: o.targetItemImage,
                originalPrice: o.originalPrice,
                specialPrice: Number(o.specialPrice) > 0 ? Number(o.specialPrice) : undefined,
                tagline: o.tagline.trim(),
              }))
              : undefined,
        },
        { headers: authHeaders() }
      );

      if (res.data?.success && res.data.data) {
        onBusinessesChange(
          businesses.map((b) => (b._id === selectedBizId ? res.data.data : b))
        );
        if (onReloadBusinesses) await onReloadBusinesses();
        setModalOpen(false);
        showToast("Անվճար գովազդը միացված է և պահպանված է");
      }
    } catch (err: any) {
      alert(err?.response?.data?.message || err?.message || "Failed to activate ad");
    } finally {
      setSubmitting(false);
    }
  };

  const activeConfig = SECTIONS.find((s) => s.key === activeSection)!;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {/* Header */}
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: C.text }}>
            Կայքի Գովազդների և Դասավորվածության Կառավարում
          </h2>
          <p style={{ margin: "4px 0 0", fontSize: 13, color: C.muted }}>
            Միացրեք կայքի բոլոր գովազդները անվճար, սահմանեք տևողություն ու սահմանաչափեր, և ֆիկսեք տեղերը ցանկացած հատվածում։
          </p>
        </div>

        <button
          type="button"
          onClick={() => openModalForBusiness()}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            padding: "10px 18px",
            borderRadius: 10,
            border: "none",
            background: "linear-gradient(135deg,#10b981,#059669)",
            color: "#fff",
            fontWeight: 700,
            fontSize: 13,
            cursor: "pointer",
          }}
        >
          <PlusCircle size={16} />
          Ակտիվացնել Անվճար Գովազդ
        </button>
      </div>

      {/* Placement Tabs */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {SECTIONS.map((sec) => {
          const isCurrent = sec.key === activeSection;
          const Icon = sec.Icon;
          return (
            <button
              key={sec.key}
              type="button"
              onClick={() => setActiveSection(sec.key)}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                padding: "10px 14px",
                borderRadius: 12,
                border: isCurrent ? `1px solid ${C.violet}` : `1px solid ${C.border}`,
                background: isCurrent ? C.violetDim : C.surface,
                color: isCurrent ? C.violet : C.muted,
                fontSize: 13,
                fontWeight: isCurrent ? 700 : 600,
                cursor: "pointer",
              }}
            >
              <Icon size={15} />
              <span>{sec.label}</span>
              <span
                style={{
                  padding: "2px 7px",
                  borderRadius: 99,
                  fontSize: 11,
                  fontWeight: 800,
                  background: isCurrent ? "rgba(196,181,253,0.22)" : "rgba(255,255,255,0.08)",
                  color: isCurrent ? C.text : C.muted,
                }}
              >
                {sectionCounts[sec.key]}
              </span>
            </button>
          );
        })}
      </div>

      {/* Section Ordering & Pinning Queue */}
      <div
        style={{
          background: C.card,
          borderRadius: 16,
          border: `1px solid ${C.border}`,
          padding: 20,
        }}
      >
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            marginBottom: 16,
            paddingBottom: 14,
            borderBottom: `1px solid ${C.border}`,
          }}
        >
          <div>
            <div style={{ fontSize: 15, fontWeight: 700, color: C.text }}>{activeConfig.label}</div>
            <div style={{ fontSize: 12, color: C.muted, marginTop: 2 }}>{activeConfig.desc}</div>
          </div>
          {queueItems.length > 0 && (
            <button
              type="button"
              disabled={savingOrder}
              onClick={() => persistSectionOrder(queueItems)}
              style={{
                padding: "8px 16px",
                borderRadius: 8,
                border: "none",
                background: "linear-gradient(135deg,#7c3aed,#4f46e5)",
                color: "#fff",
                fontWeight: 700,
                fontSize: 12,
                cursor: savingOrder ? "wait" : "pointer",
                opacity: savingOrder ? 0.7 : 1,
              }}
            >
              {savingOrder ? "Պահպանվում է..." : "Պահպանել հերթականությունը"}
            </button>
          )}
        </div>

        {queueItems.length === 0 ? (
          <div
            style={{
              textAlign: "center",
              padding: "36px 16px",
              borderRadius: 12,
              border: `1px dashed ${C.border}`,
            }}
          >
            <p style={{ margin: 0, color: C.muted, fontSize: 13 }}>
              Այս հատվածում ներկայումս ակտիվ գովազդներ չկան։ Սեղմեք վերևի կոճակը՝ բիզնեսին անվճար ավելացնելու համար։
            </p>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {queueItems.map((entry, idx) => {
              const badge = entry.badgeInfo
                ? resolveFeaturedStatusDisplay(entry.badgeInfo, "hy", true)
                : null;
              return (
                <div
                  key={entry.uid}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.effectAllowed = "move";
                    setDraggedUid(entry.uid);
                  }}
                  onDragEnter={(e) => {
                    e.preventDefault();
                    setDragOverUid(entry.uid);
                  }}
                  onDragOver={(e) => e.preventDefault()}
                  onDragEnd={() => {
                    setDraggedUid(null);
                    setDragOverUid(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (!draggedUid || draggedUid === entry.uid) {
                      setDraggedUid(null);
                      setDragOverUid(null);
                      return;
                    }
                    const from = queueItems.findIndex((q) => q.uid === draggedUid);
                    const to = queueItems.findIndex((q) => q.uid === entry.uid);
                    if (from !== -1 && to !== -1) {
                      const copy = [...queueItems];
                      const [moved] = copy.splice(from, 1);
                      copy.splice(to, 0, moved);
                      const normalized = copy.map((it, i) => ({
                        ...it,
                        order: i,
                        pinnedPosition: it.isPinned ? i : undefined,
                      }));
                      void persistSectionOrder(normalized);
                    }
                    setDraggedUid(null);
                    setDragOverUid(null);
                  }}
                  style={{
                    background: entry.isPinned ? "rgba(16,185,129,0.07)" : C.surface,
                    border:
                      dragOverUid === entry.uid
                        ? `2px dashed ${C.violet}`
                        : entry.isPinned
                          ? "1px solid rgba(16,185,129,0.38)"
                          : `1px solid ${C.border}`,
                    borderRadius: 12,
                    padding: "12px 14px",
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    gap: 12,
                    opacity: draggedUid === entry.uid ? 0.5 : 1,
                    cursor: "grab",
                  }}
                >
                  <GripVertical size={16} style={{ color: C.muted, flexShrink: 0 }} />

                  {/* Slot position # */}
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span
                      style={{
                        minWidth: 32,
                        height: 28,
                        borderRadius: 8,
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: 12,
                        fontWeight: 800,
                        background: entry.isPinned ? "rgba(16,185,129,0.22)" : "rgba(255,255,255,0.08)",
                        color: entry.isPinned ? C.green : C.text,
                      }}
                    >
                      #{idx + 1}
                    </span>

                    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                      <button
                        type="button"
                        disabled={idx === 0 || savingOrder}
                        onClick={() => handleMoveItem(idx, -1)}
                        style={{
                          padding: 2,
                          borderRadius: 4,
                          border: "none",
                          background: "rgba(255,255,255,0.06)",
                          color: idx === 0 ? C.faint : C.text,
                          cursor: idx === 0 ? "default" : "pointer",
                        }}
                        title="Բարձրացնել"
                      >
                        <ArrowUp size={11} />
                      </button>
                      <button
                        type="button"
                        disabled={idx === queueItems.length - 1 || savingOrder}
                        onClick={() => handleMoveItem(idx, 1)}
                        style={{
                          padding: 2,
                          borderRadius: 4,
                          border: "none",
                          background: "rgba(255,255,255,0.06)",
                          color: idx === queueItems.length - 1 ? C.faint : C.text,
                          cursor: idx === queueItems.length - 1 ? "default" : "pointer",
                        }}
                        title="Իջեցնել"
                      >
                        <ArrowDown size={11} />
                      </button>
                    </div>
                  </div>

                  {/* Image + Info */}
                  {entry.image ? (
                    <img
                      src={entry.image}
                      alt={entry.title}
                      style={{
                        width: 40,
                        height: 40,
                        borderRadius: 10,
                        objectFit: "cover",
                        border: `1px solid ${C.border}`,
                        flexShrink: 0,
                      }}
                    />
                  ) : (
                    <div
                      style={{
                        width: 40,
                        height: 40,
                        borderRadius: 10,
                        background: "rgba(255,255,255,0.06)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontWeight: 800,
                        color: C.violet,
                        flexShrink: 0,
                      }}
                    >
                      {entry.title.charAt(0).toUpperCase()}
                    </div>
                  )}

                  <div style={{ flex: 1, minWidth: 190 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <span style={{ fontWeight: 700, fontSize: 14, color: C.text }}>
                        {entry.title}
                      </span>

                      {badge && (
                        <span
                          style={{
                            padding: "2px 8px",
                            borderRadius: 99,
                            background: badge.bgColor,
                            color: "#fff",
                            fontSize: 10,
                            fontWeight: 800,
                          }}
                        >
                          {badge.label}
                        </span>
                      )}

                      {entry.isPinned && (
                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                            padding: "2px 8px",
                            borderRadius: 99,
                            background: C.greenDim,
                            color: C.green,
                            fontSize: 10,
                            fontWeight: 800,
                          }}
                        >
                          <Lock size={10} />
                          Ֆիկսված տեղում
                        </span>
                      )}

                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 4,
                          padding: "2px 8px",
                          borderRadius: 99,
                          background: entry.grantedByAdmin
                            ? entry.grantedByRole === "staff"
                              ? C.violetDim
                              : "rgba(251,191,36,0.18)"
                            : "rgba(255,255,255,0.07)",
                          color: entry.grantedByAdmin
                            ? entry.grantedByRole === "staff"
                              ? C.violet
                              : C.amber
                            : C.muted,
                          border: entry.grantedByAdmin && entry.grantedByRole !== "staff"
                            ? "1px solid rgba(251,191,36,0.35)"
                            : "none",
                          fontSize: 10,
                          fontWeight: 700,
                        }}
                      >
                        {entry.grantedByAdmin && entry.grantedByRole !== "staff" && <Crown size={10} />}
                        {entry.grantedByAdmin
                          ? entry.grantedByRole === "staff"
                            ? `Աշխատակից${entry.grantedByName ? `՝ ${entry.grantedByName}` : ""} • Անվճար`
                            : "Հիմնական Ադմին • Անվճար"
                          : `${Number(entry.pricePaid || 0).toLocaleString()} ֏`}
                      </span>
                    </div>

                    <div style={{ fontSize: 12, color: C.muted, marginTop: 3 }}>
                      {entry.subtitle}
                      {entry.specialPrice ? (
                        <span style={{ marginLeft: 8, color: C.green, fontWeight: 700 }}>
                          Հատուկ գին՝ {Number(entry.specialPrice).toLocaleString()} ֏
                          {entry.originalPrice && entry.originalPrice > entry.specialPrice
                            ? ` (նախկին՝ ${Number(entry.originalPrice).toLocaleString()} ֏)`
                            : ""}
                        </span>
                      ) : null}
                      {" · "}
                      {entry.expiresAt && new Date(entry.expiresAt).getFullYear() < 2090
                        ? `Մինչև ${new Date(entry.expiresAt).toLocaleDateString()}`
                        : "Անժամկետ"}
                      {entry.maxMenuSpecialOffers
                        ? ` · Առավ. ${entry.maxMenuSpecialOffers} ուտեստ`
                        : ""}
                    </div>
                  </div>

                  {/* Direct position jump */}
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <label style={{ fontSize: 11, color: C.muted }}>Դիրք՝</label>
                    <select
                      value={idx + 1}
                      disabled={savingOrder}
                      onChange={(e) => handleSetPosition(idx, Number(e.target.value))}
                      style={{
                        padding: "5px 8px",
                        borderRadius: 7,
                        background: "rgba(0,0,0,0.28)",
                        border: `1px solid ${C.border}`,
                        color: C.text,
                        fontSize: 12,
                        fontWeight: 700,
                      }}
                    >
                      {queueItems.map((_, slotIdx) => (
                        <option key={slotIdx} value={slotIdx + 1}>
                          #{slotIdx + 1}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Pin Toggle */}
                  <button
                    type="button"
                    disabled={savingOrder}
                    onClick={() => handleTogglePin(idx)}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 5,
                      padding: "6px 11px",
                      borderRadius: 8,
                      border: `1px solid ${entry.isPinned ? "rgba(16,185,129,0.5)" : C.border}`,
                      background: entry.isPinned ? C.greenDim : "rgba(255,255,255,0.06)",
                      color: entry.isPinned ? C.green : C.text,
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    {entry.isPinned ? <PinOff size={13} /> : <Pin size={13} />}
                    {entry.isPinned ? "Ապաֆիկսել" : "Ֆիկսել"}
                  </button>

                  {/* Edit / Quota / Extend */}
                  <button
                    type="button"
                    onClick={() => openModalForBusiness(entry.business)}
                    style={{
                      padding: "6px 11px",
                      borderRadius: 8,
                      border: "none",
                      background: C.violetDim,
                      color: C.violet,
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    Կարգավորել
                  </button>

                  {/* Stop / Revoke */}
                  <button
                    type="button"
                    onClick={() => handleRevoke(entry)}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                      padding: "6px 10px",
                      borderRadius: 8,
                      border: "none",
                      background: C.redDim,
                      color: C.red,
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    <Trash2 size={13} />
                    Հեռացնել
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Quick Business Ad Limits Directory */}
      <div
        style={{
          background: C.card,
          borderRadius: 16,
          border: `1px solid ${C.border}`,
          padding: 20,
        }}
      >
        <div style={{ fontSize: 15, fontWeight: 700, color: C.text, marginBottom: 4 }}>
          Բոլոր Բիզնեսները — Արագ Անվճար Կառավարում և Սահմանաչափեր
        </div>
        <p style={{ margin: "0 0 14px", fontSize: 12, color: C.muted }}>
          Ընտրեք ցանկացած բիզնես՝ նրա համար կայքի գովազդները անվճար միացնելու, տևողությունը փոխելու կամ հատուկ առաջարկների առավելագույն քանակը սահմանելու համար։
        </p>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 10 }}>
          {businesses.slice(0, 12).map((b) => {
            const activeCount = Array.isArray(b.promotions)
              ? b.promotions.filter((p: any) => p.active && isFutureDate(p.expiresAt)).length
              : 0;
            return (
              <div
                key={b._id}
                style={{
                  background: C.surface,
                  border: `1px solid ${C.border}`,
                  borderRadius: 12,
                  padding: "12px 14px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: C.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {b.name}
                  </div>
                  <div style={{ fontSize: 11, color: C.muted, marginTop: 2 }}>
                    Ակտիվ գովազդներ՝ {activeCount}
                    {b.adLimits?.maxMenuSpecialOffers
                      ? ` · Առավ. ${b.adLimits.maxMenuSpecialOffers} ուտեստ`
                      : ""}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => openModalForBusiness(b)}
                  style={{
                    padding: "6px 10px",
                    borderRadius: 8,
                    border: "none",
                    background: "rgba(16,185,129,0.16)",
                    color: C.green,
                    fontSize: 11,
                    fontWeight: 700,
                    cursor: "pointer",
                    flexShrink: 0,
                  }}
                >
                  Կառավարել
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Grant / Configure Free Ad Modal */}
      {modalOpen && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 9999,
            background: "rgba(0,0,0,0.68)",
            backdropFilter: "blur(6px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
        >
          <div
            style={{
              width: "100%",
              maxWidth: 640,
              maxHeight: "90vh",
              overflowY: "auto",
              background: C.card,
              borderRadius: 18,
              border: `1px solid ${C.border}`,
              padding: 24,
              display: "flex",
              flexDirection: "column",
              gap: 16,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: C.text }}>
                  Անվճար Գովազդի Ակտիվացում (0 ֏)
                </h3>
                <p style={{ margin: "2px 0 0", fontSize: 12, color: C.muted }}>
                  {activeConfig.label}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                style={{
                  padding: 6,
                  borderRadius: 8,
                  border: "none",
                  background: "rgba(255,255,255,0.08)",
                  color: C.text,
                  cursor: "pointer",
                }}
              >
                <X size={16} />
              </button>
            </div>

            {/* Section switcher inside modal too */}
            <div>
              <label style={{ fontSize: 12, fontWeight: 700, color: C.muted, display: "block", marginBottom: 6 }}>
                Գովազդային հատված
              </label>
              <select
                value={activeSection}
                onChange={(e) => setActiveSection(e.target.value as AdminAdSection)}
                style={{
                  width: "100%",
                  padding: 10,
                  borderRadius: 10,
                  background: "rgba(0,0,0,0.28)",
                  border: `1px solid ${C.border}`,
                  color: C.text,
                  fontSize: 13,
                }}
              >
                {SECTIONS.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Business selector */}
            <div>
              <label style={{ fontSize: 12, fontWeight: 700, color: C.muted, display: "block", marginBottom: 6 }}>
                Ընտրել Բիզնես
              </label>
              <div style={{ position: "relative", marginBottom: 8 }}>
                <Search size={14} style={{ position: "absolute", left: 10, top: 11, color: C.muted }} />
                <input
                  type="text"
                  placeholder="Փնտրել բիզնեսի անունով..."
                  value={modalBizSearch}
                  onChange={(e) => setModalBizSearch(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "9px 12px 9px 32px",
                    borderRadius: 10,
                    background: "rgba(0,0,0,0.22)",
                    border: `1px solid ${C.border}`,
                    color: C.text,
                    fontSize: 13,
                  }}
                />
              </div>
              <div
                style={{
                  maxHeight: 150,
                  overflowY: "auto",
                  borderRadius: 10,
                  border: `1px solid ${C.border}`,
                  background: "rgba(0,0,0,0.16)",
                }}
              >
                {businesses
                  .filter((b) =>
                    (b.name || "").toLowerCase().includes(modalBizSearch.toLowerCase())
                  )
                  .slice(0, 40)
                  .map((b) => (
                    <div
                      key={b._id}
                      onClick={() => {
                        setSelectedBizId(b._id);
                        setMaxOffersLimit(
                          typeof b.adLimits?.maxMenuSpecialOffers === "number"
                            ? String(b.adLimits.maxMenuSpecialOffers)
                            : ""
                        );
                        setSelectedDishOffers([]);
                      }}
                      style={{
                        padding: "9px 12px",
                        borderBottom: `1px solid ${C.border}`,
                        background:
                          selectedBizId === b._id ? "rgba(124,58,237,0.25)" : "transparent",
                        color: C.text,
                        fontSize: 13,
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                      }}
                    >
                      <span>{b.name}</span>
                      <span style={{ fontSize: 11, color: C.muted }}>{b.city || "Yerevan"}</span>
                    </div>
                  ))}
              </div>
            </div>

            {/* Duration + Custom Limits */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <div>
                <label style={{ fontSize: 12, fontWeight: 700, color: C.muted, display: "block", marginBottom: 6 }}>
                  Տևողություն (օրեր կամ Անժամկետ)
                </label>
                <div style={{ display: "flex", gap: 6 }}>
                  <select
                    value={durationPreset}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setDurationPreset(val);
                      if (val > 0) setCustomDays(String(val));
                    }}
                    style={{
                      flex: 1,
                      padding: 9,
                      borderRadius: 10,
                      background: "rgba(0,0,0,0.28)",
                      border: `1px solid ${C.border}`,
                      color: C.text,
                      fontSize: 12,
                    }}
                  >
                    <option value={7}>7 օր</option>
                    <option value={14}>14 օր</option>
                    <option value={30}>30 օր</option>
                    <option value={90}>90 օր</option>
                    <option value={365}>365 օր</option>
                    <option value={-1}>Անժամկետ</option>
                  </select>
                  {durationPreset !== -1 && (
                    <input
                      type="number"
                      min={1}
                      max={3650}
                      value={customDays}
                      onChange={(e) => setCustomDays(e.target.value)}
                      style={{
                        width: 72,
                        padding: 9,
                        borderRadius: 10,
                        background: "rgba(0,0,0,0.28)",
                        border: `1px solid ${C.border}`,
                        color: C.text,
                        fontSize: 12,
                      }}
                      title="Կամայական օրերի քանակ"
                    />
                  )}
                </div>
              </div>

              <div>
                <label style={{ fontSize: 12, fontWeight: 700, color: C.muted, display: "block", marginBottom: 6 }}>
                  Հատուկ առաջարկ ուտեստների սահմանաչափ
                </label>
                <input
                  type="number"
                  min={0}
                  placeholder="Դատարկ = Անսահմանափակ"
                  value={maxOffersLimit}
                  onChange={(e) => setMaxOffersLimit(e.target.value)}
                  style={{
                    width: "100%",
                    padding: 9,
                    borderRadius: 10,
                    background: "rgba(0,0,0,0.28)",
                    border: `1px solid ${C.border}`,
                    color: C.text,
                    fontSize: 12,
                  }}
                />
              </div>
            </div>

            {/* Pin & Exact Slot Lock */}
            <div
              style={{
                padding: 12,
                borderRadius: 12,
                background: "rgba(0,0,0,0.2)",
                border: `1px solid ${C.border}`,
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
              }}
            >
              <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", fontSize: 13, color: C.text, fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={isPinnedModal}
                  onChange={(e) => setIsPinnedModal(e.target.checked)}
                />
                <span>Ֆիկսել կոնկրետ տեղում (չի տեղաշարժվի նոր գովազդներից)</span>
              </label>

              {isPinnedModal && (
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <span style={{ fontSize: 12, color: C.muted }}>Տեղ #</span>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={pinnedPosModal}
                    onChange={(e) => setPinnedPosModal(e.target.value)}
                    style={{
                      width: 64,
                      padding: "6px 8px",
                      borderRadius: 8,
                      background: "rgba(0,0,0,0.3)",
                      border: `1px solid ${C.border}`,
                      color: C.text,
                      fontSize: 13,
                      fontWeight: 700,
                    }}
                  />
                </div>
              )}
            </div>

            {/* Badge / Ribbon customization for logo & featured sections */}
            {(activeSection === "menu_showcase_logo" ||
              activeSection === "recommended_restaurant" ||
              activeSection === "discover_badge_map" ||
              activeSection === "nearby_map_slider") && (
                <div
                  style={{
                    padding: 12,
                    borderRadius: 12,
                    background: "rgba(0,0,0,0.2)",
                    border: `1px solid ${C.border}`,
                    display: "flex",
                    flexDirection: "column",
                    gap: 10,
                  }}
                >
                  <div style={{ fontSize: 12, fontWeight: 700, color: C.muted }}>
                    Տարբերանշան քարտի անկյունում
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {FEATURED_STATUS_PRESETS.map((p) => (
                      <button
                        key={p.key}
                        type="button"
                        onClick={() => {
                          setStatusKey(p.key);
                          setBadgeColor(p.bgColor);
                          setFoldColor(p.foldColor);
                          setStatusLabel("");
                        }}
                        style={{
                          padding: "5px 10px",
                          borderRadius: 99,
                          background: p.bgColor,
                          color: "#fff",
                          fontSize: 11,
                          fontWeight: 800,
                          border: statusKey === p.key ? "2px solid #fff" : "2px solid transparent",
                          cursor: "pointer",
                        }}
                      >
                        {p.adminLabel}
                      </button>
                    ))}
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <input
                      type="text"
                      placeholder="Կամայական գրառում (օր․ Առաջարկվող)"
                      value={statusLabel}
                      onChange={(e) => setStatusLabel(e.target.value)}
                      style={{
                        flex: 1,
                        padding: "8px 10px",
                        borderRadius: 8,
                        background: "rgba(0,0,0,0.28)",
                        border: `1px solid ${C.border}`,
                        color: C.text,
                        fontSize: 12,
                      }}
                    />
                    <div
                      style={{
                        position: "relative",
                        width: 140,
                        height: 40,
                        borderRadius: 8,
                        background: C.surface,
                        border: `1px solid ${C.border}`,
                        flexShrink: 0,
                      }}
                    >
                      <StatusRibbon
                        topClassName="top-1.5"
                        label={
                          statusLabel.trim() ||
                          FEATURED_STATUS_PRESETS.find((p) => p.key === statusKey)?.labels.hy ||
                          "Առաջարկվող"
                        }
                        bgColor={badgeColor}
                        foldColor={foldColor}
                      />
                    </div>
                  </div>
                </div>
              )}

            {/* Multi-Dish Selector for menu_dish_ad */}
            {activeSection === "menu_dish_ad" && modalBusiness && (
              <div
                style={{
                  padding: 12,
                  borderRadius: 12,
                  background: "rgba(0,0,0,0.2)",
                  border: `1px solid ${C.border}`,
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                }}
              >
                <div style={{ fontSize: 12, fontWeight: 700, color: C.muted }}>
                  Նշեք ուտեստները «Հատուկ առաջարկ» դարձնելու և հատուկ գին տալու համար
                </div>
                {modalDishOptions.length > 0 ? (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {modalDishOptions.map((opt) => {
                      const picked = selectedDishOffers.some((s) => s.key === opt.key);
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => {
                            setSelectedDishOffers((prev) =>
                              picked
                                ? prev.filter((s) => s.key !== opt.key)
                                : [
                                  ...prev,
                                  {
                                    key: opt.key,
                                    targetItemId: opt.id,
                                    targetItemName: opt.name,
                                    targetItemType: opt.type,
                                    targetItemImage: opt.image,
                                    originalPrice: opt.price,
                                    specialPrice:
                                      opt.price > 0
                                        ? String(Math.round((opt.price * 0.85) / 50) * 50)
                                        : "",
                                    tagline: "Հատուկ առաջարկ",
                                  },
                                ]
                            );
                          }}
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 6,
                            padding: "6px 10px",
                            borderRadius: 8,
                            border: picked ? `1px solid ${C.green}` : `1px solid ${C.border}`,
                            background: picked ? C.greenDim : "rgba(255,255,255,0.05)",
                            color: picked ? C.green : C.text,
                            fontSize: 12,
                            cursor: "pointer",
                          }}
                        >
                          <span>{opt.name}</span>
                          <span style={{ opacity: 0.7 }}>{opt.price.toLocaleString()} ֏</span>
                          {picked && <Check size={12} />}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p style={{ margin: 0, fontSize: 12, color: C.muted }}>
                    Տվյալ բիզնեսը դեռ ուտեստ չունի՝ կակտիվացվի ընդհանուր մենյուի առաջարկ։
                  </p>
                )}

                {selectedDishOffers.map((offer) => (
                  <div
                    key={offer.key}
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1fr 120px 1fr",
                      gap: 8,
                      alignItems: "center",
                      background: C.surface,
                      padding: 8,
                      borderRadius: 8,
                      border: `1px solid ${C.border}`,
                    }}
                  >
                    <div style={{ fontSize: 12, fontWeight: 600, color: C.text }}>
                      {offer.targetItemName}{" "}
                      <span style={{ color: C.muted, fontSize: 11 }}>
                        ({offer.originalPrice.toLocaleString()} ֏)
                      </span>
                    </div>
                    <input
                      type="number"
                      min={0}
                      placeholder="Հատուկ գին"
                      value={offer.specialPrice}
                      onChange={(e) =>
                        setSelectedDishOffers((prev) =>
                          prev.map((s) =>
                            s.key === offer.key ? { ...s, specialPrice: e.target.value } : s
                          )
                        )
                      }
                      style={{
                        padding: "6px 8px",
                        borderRadius: 6,
                        background: "rgba(0,0,0,0.3)",
                        border: `1px solid ${C.border}`,
                        color: C.green,
                        fontSize: 12,
                        fontWeight: 700,
                      }}
                    />
                    <input
                      type="text"
                      placeholder="Կարճ տեքստ"
                      value={offer.tagline}
                      onChange={(e) =>
                        setSelectedDishOffers((prev) =>
                          prev.map((s) =>
                            s.key === offer.key ? { ...s, tagline: e.target.value } : s
                          )
                        )
                      }
                      style={{
                        padding: "6px 8px",
                        borderRadius: 6,
                        background: "rgba(0,0,0,0.3)",
                        border: `1px solid ${C.border}`,
                        color: C.text,
                        fontSize: 12,
                      }}
                    />
                  </div>
                ))}
              </div>
            )}

            <button
              type="button"
              disabled={!selectedBizId || submitting}
              onClick={handleGrantFreeAd}
              style={{
                width: "100%",
                padding: 13,
                borderRadius: 10,
                border: "none",
                background: "linear-gradient(135deg,#10b981,#059669)",
                color: "#fff",
                fontWeight: 800,
                fontSize: 14,
                cursor: !selectedBizId || submitting ? "not-allowed" : "pointer",
                opacity: !selectedBizId || submitting ? 0.55 : 1,
              }}
            >
              {submitting ? "Պահպանվում է..." : "Միացնել Անվճար և Պահպանել (0 ֏)"}
            </button>
          </div>
        </div>
      )}

      {toastMsg && (
        <div
          style={{
            position: "fixed",
            bottom: 24,
            right: 24,
            zIndex: 99999,
            padding: "12px 18px",
            borderRadius: 12,
            background: "#065f46",
            border: "1px solid rgba(110,231,183,0.4)",
            color: "#ecfdf5",
            fontWeight: 700,
            fontSize: 13,
            boxShadow: "0 12px 30px rgba(0,0,0,0.35)",
          }}
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
}
