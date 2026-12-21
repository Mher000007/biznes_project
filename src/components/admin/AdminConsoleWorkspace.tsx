"use client";
import React, { useState, useEffect, useCallback, useRef, useMemo } from "react";
import axios from "axios";
import api from "@/lib/api";
import { getApiUrl, isHeroVideoUrl } from "@/lib/utils";
import { useAlert } from "@/context/AlertContext";
import StatusRibbon, {
  FEATURED_STATUS_PRESETS,
  resolveFeaturedStatusDisplay,
} from "@/components/common/StatusRibbon";
import AdminAdsControlPanel from "@/components/admin/AdminAdsControlPanel";
import AdminOverviewPanel from "@/components/admin/AdminOverviewPanel";
import AdminLoginScreen from "@/components/admin/AdminLoginScreen";
import AdminStaffAuditPanel from "@/components/admin/AdminStaffAuditPanel";
import dashStyles from "@/components/dashboard/Dashboard.module.scss";
import {
  BarChart3, Building2, CalendarDays, Gem, Flag, Users,
  Mail, Phone, Trash2, CheckCircle2,
  X, Ban, RefreshCw, LogOut, CheckCircle, AlertOctagon,
  UserCircle2, UserCog, Crown, Briefcase, Star, Eye, EyeOff, Tag, Award,
  MessageSquare, Send, CheckSquare, Square, HeadphonesIcon, Coins, ImageIcon, PlusCircle, GripVertical, Sparkles,
  MapPin, Link2, Search, Megaphone, Video,
  PanelLeftClose, PanelLeftOpen
} from "lucide-react";

function formatHeroMediaSource(url: string): string {
  if (!url) return "Աղբյուր չկա";
  if (url.startsWith("/api/uploads/")) return "Վերբեռնված ֆայլ (HD)";
  if (url.startsWith("/")) return "Տեղական ֆայլ";
  if (url.startsWith("data:video/")) return "Վերբեռնված վիդեո";
  if (url.startsWith("data:image/")) return "Վերբեռնված նկար";
  try {
    return new URL(url).hostname;
  } catch {
    return url.slice(0, 32);
  }
}

const API = getApiUrl();
type PortalMode = "admin" | "staff";
function getPortalStorageKeys(mode: PortalMode) {
  return mode === "staff"
    ? { tokenKey: "staff-token", userKey: "staff-user" }
    : { tokenKey: "admin-token", userKey: "admin-user" };
}
function getPortalToken(mode: PortalMode) {
  if (typeof window === "undefined") return null;
  const { tokenKey } = getPortalStorageKeys(mode);
  const t = localStorage.getItem(tokenKey);
  return t && t !== "undefined" && t !== "null" ? t : null;
}
function getPortalAuthHeaders(mode: PortalMode) {
  const t = getPortalToken(mode);
  return t ? { Authorization: `Bearer ${t}` } : {};
}

function isAllowedPortalUser(user: any, mode: PortalMode): boolean {
  if (!user) return false;
  if (user.accountStatus === "frozen" || user.accountStatus === "pending_deletion") return false;
  return mode === "staff"
    ? (user.role === "staff" || user.role === "admin") && user.staffAccessEnabled !== false
    : user.role === "admin";
}

function isExplicitPortalRevocation(err: any): boolean {
  const status = err?.response?.status;
  const code = err?.response?.data?.code;
  if (
    code === "SESSION_REVOKED" ||
    code === "STAFF_ACCESS_DISABLED" ||
    code === "ACCOUNT_FROZEN" ||
    code === "ACCOUNT_PENDING_DELETION"
  ) {
    return true;
  }
  return status === 403 && code === "STAFF_ACCESS_DISABLED";
}

const portalRecoveryInFlight: Record<PortalMode, Promise<"recovered" | "revoked" | "transient"> | null> = {
  admin: null,
  staff: null,
};

async function recoverPortalSession(mode: PortalMode): Promise<"recovered" | "revoked" | "transient"> {
  if (portalRecoveryInFlight[mode]) {
    return portalRecoveryInFlight[mode]!;
  }
  const { tokenKey, userKey } = getPortalStorageKeys(mode);

  const runRecovery = async (): Promise<"recovered" | "revoked" | "transient"> => {
    const existingToken = getPortalToken(mode);
    if (existingToken) {
      try {
        const meRes = await axios.get(`${API}/auth/me`, {
          headers: { Authorization: `Bearer ${existingToken}` },
        });
        const meUser = meRes.data?.user;
        if (isAllowedPortalUser(meUser, mode)) {
          if (meRes.data?.token) {
            localStorage.setItem(tokenKey, meRes.data.token);
          }
          localStorage.setItem(userKey, JSON.stringify(meUser));
          return "recovered";
        }
        return "revoked";
      } catch (meErr: any) {
        if (!meErr?.response || meErr.response.status >= 500) {
          return "transient";
        }
        if (isExplicitPortalRevocation(meErr)) {
          return "revoked";
        }
        // Only continue to refresh cookie if this was an expired 401 token
        if (meErr.response.status !== 401) {
          return "revoked";
        }
      }
    }

    try {
      const refreshRes = await axios.post(`${API}/auth/refresh`, {}, { withCredentials: true });
      const refreshedUser = refreshRes.data?.user;
      const refreshedToken = refreshRes.data?.token;
      if (refreshRes.data?.success && refreshedToken && isAllowedPortalUser(refreshedUser, mode)) {
        localStorage.setItem(tokenKey, refreshedToken);
        localStorage.setItem(userKey, JSON.stringify(refreshedUser));
        return "recovered";
      }
      return "revoked";
    } catch (refreshErr: any) {
      if (!refreshErr?.response || refreshErr.response.status >= 500) {
        return "transient";
      }
      return "revoked";
    }
  };

  portalRecoveryInFlight[mode] = runRecovery().finally(() => {
    portalRecoveryInFlight[mode] = null;
  });
  return portalRecoveryInFlight[mode]!;
}

function compressImageFile(file: File, maxWidth = 2560, maxHeight = 1440, quality = 0.9): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const src = e.target?.result as string;
      if (!src) return resolve("");
      const img = new Image();
      img.onload = () => {
        let width = img.width;
        let height = img.height;
        if (width > maxWidth || height > maxHeight) {
          if (width / height > maxWidth / maxHeight) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          } else {
            width = Math.round((width * maxHeight) / height);
            height = maxHeight;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL("image/jpeg", quality));
        } else {
          resolve(src);
        }
      };
      img.onerror = () => resolve(src);
      img.src = src;
    };
    reader.onerror = () => resolve("");
    reader.readAsDataURL(file);
  });
}

/* ── Dark theme color palette ── */
import AdminLiveChat from "@/app/admin-secure/AdminLiveChat";

const C = {
  bg: "#1e1e2e",
  surface: "#252538",
  card: "#2a2a42",
  border: "rgba(255,255,255,0.09)",
  text: "#e8e8f8",
  muted: "rgba(220,220,255,0.55)",
  faint: "rgba(200,200,255,0.28)",
  violet: "#c4b5fd",
  violetDim: "rgba(167,139,250,0.22)",
  green: "#86efac",
  greenDim: "rgba(134,239,172,0.15)",
  amber: "#fcd34d",
  amberDim: "rgba(252,211,77,0.15)",
  red: "#fca5a5",
  redDim: "rgba(252,165,165,0.15)",
  sky: "#7dd3fc",
  pink: "#f9a8d4",
  emerald: "#6ee7b7",
  yellow: "#fde68a",
};



interface ExternalPlaceCandidate {
  _id: string;
  name: string;
  address?: string;
  city?: string;
  phone?: string;
  lat?: number;
  lng?: number;
  status?: string;
  category?: string;
  phoneMatchStatus?: "matched" | "mismatch" | "unavailable";
}

interface Business {
  _id: string; name: string; slug: string; email: string;
  phone?: string; city?: string; address?: string; description?: string;
  website?: string; verified: boolean; active: boolean;
  phoneVerified?: boolean; emailVerified?: boolean; onboardingStatus?: string;
  requestedExternalPlaceId?: ExternalPlaceCandidate | string;
  linkedExternalPlace?: ExternalPlaceCandidate | null;
  suggestedExternalPlaces?: ExternalPlaceCandidate[];
  phoneMatchStatus?: "matched" | "mismatch" | "unavailable";
  officialMapPhone?: string | null;
  locations?: Array<{
    _id: string;
    name: string;
    address: string;
    city: string;
    phone?: string;
    rating?: number;
    reviewCount?: number;
    isPrimary?: boolean;
    active?: boolean;
    status?: string;
    externalPlaceId?: ExternalPlaceCandidate;
    requestedExternalPlaceId?: ExternalPlaceCandidate;
    suggestedExternalPlaces?: ExternalPlaceCandidate[];
  }>;
  pendingBranchLinksCount?: number;
  rating: number; reviewCount: number; views: number; createdAt: string;
  owner?: { name: string; email: string; username?: string; phone?: string; phoneVerified?: boolean; verified?: boolean; contactEmail?: string; };
  category?: { name: string };
  gallery?: string[];
  operatingHours?: Array<{ day: string; open: string; close: string; closed: boolean }>;
  promotions?: any[];
  menu?: any[];
  sets?: any[];
  approvedByRole?: "admin" | "staff";
  approvedByName?: string;
  ownerActivatedAt?: string;
  ownerActivatedByName?: string;
  featuredSlider?: {
    active: boolean;
    expiresAt?: string;
    order?: number;
    isPinned?: boolean;
    pinnedPosition?: number;
    status?: string;
    statusLabel?: string;
    badgeColor?: string;
    foldColor?: string;
    grantedByRole?: "admin" | "staff";
    grantedByName?: string;
  };
  premiumSlider?: {
    active: boolean;
    expiresAt?: string;
    order?: number;
    grantedByRole?: "admin" | "staff";
    grantedByName?: string;
  };
  menuShowcase?: {
    active: boolean;
    expiresAt?: string;
    order?: number;
    isPinned?: boolean;
    pinnedPosition?: number;
    status?: string;
    statusLabel?: string;
    badgeColor?: string;
    foldColor?: string;
    grantedByRole?: "admin" | "staff";
    grantedByName?: string;
  };
  discoverBoost?: {
    active: boolean;
    expiresAt?: string;
    order?: number;
    isPinned?: boolean;
    pinnedPosition?: number;
    badgeLabel?: string;
    grantedByRole?: "admin" | "staff";
    grantedByName?: string;
  };
}
interface Booking {
  _id: string; customerName: string; customerPhone: string;
  serviceName: string; date: string; timeSlot: string;
  status: "pending" | "confirmed" | "completed" | "cancelled"; createdAt: string;
  totalPrice?: number;
  depositAmount?: number;
  paidAmount?: number;
  paymentStatus?: string;
  businessPlan?: string;
  commissionRate?: number;
  commissionEarned?: number;
  commissionExpected?: number;
  business?: { _id?: string; name: string; slug: string };
}
interface Subscription {
  _id: string; plan: "starter" | "standard" | "premium";
  price?: number;
  commissionRate?: number;
  isGifted?: boolean;
  status: "active" | "expired" | "cancelled";
  startDate: string; endDate: string;
  business?: { _id: string; name: string; email: string; slug: string };
}
interface Review {
  _id: string; comment: string; rating: number;
  reportedReason?: string; reportedAt?: string; status: string;
  author?: { name: string; email: string };
  business?: { _id: string; name: string; slug: string; email?: string };
}
type UserRoleFilterKey =
  | "all"
  | "business_owner"
  | "staff"
  | "verified_customers"
  | "unverified_customers"
  | "admin";

interface User {
  _id: string;
  name: string;
  username?: string;
  email?: string;
  phone?: string;
  phoneVerified?: boolean;
  verified?: boolean;
  accountType?: "personal" | "business";
  accountStatus?: "active" | "frozen" | "pending_deletion";
  role: "user" | "business_owner" | "staff" | "admin";
  staffTitle?: string;
  staffAccessEnabled?: boolean;
  treeoCoins?: number;
  createdAt: string;
}
interface Stats {
  totalBusinesses: number; pendingBusinesses: number; verifiedBusinesses: number;
  totalBookings: number; confirmedBookings: number; cancelledBookings: number;
  activeSubscriptions: number; totalUsers: number; totalReviews: number;
  flaggedReviews: number; totalRevenue: number;
  subscriptionRevenue?: number;
  totalCommissions?: number;
  expectedCommissions?: number;
  totalAdRevenue?: number;
}
interface SubscriptionGift {
  _id: string;
  business: { _id: string; name: string; email: string; slug: string };
  plan: 'starter' | 'standard' | 'premium';
  durationValue: number;
  durationUnit: 'days' | 'months' | 'permanent';
  startDate: string;
  endDate: string;
  reason: string;
  giftedBy: { name: string; email: string };
  actionType: 'create' | 'extend' | 'overwrite';
  createdAt: string;
}

interface PromoCode {
  _id: string;
  code: string;
  plan: 'starter' | 'standard' | 'premium';
  discountType: 'percent' | 'amount' | 'free';
  discountValue: number;
  durationValue: number;
  durationUnit: 'days' | 'months' | 'permanent';
  maxUses?: number;
  usesCount: number;
  startDate?: string;
  expiryDate?: string;
  restrictedToBusinesses: Array<{ _id: string; name: string; slug: string }>;
  isActive: boolean;
  redemptions: Array<{
    business: string;
    user: string;
    redeemedAt: string;
  }>;
  createdAt: string;
}

type TabKey = "overview" | "staff" | "businesses" | "bookings" | "subscriptions" | "reviews" | "users" | "promocodes" | "messages" | "livechat" | "heroimages" | "slider" | "featuredSlider" | "adsmanager";

/* ─────────────── STAT CARD ─────────────── */
function StatCard({ label, value, sub, color }: { label: string; value: string | number; sub?: string; color: string }) {
  return (
    <div style={{
      background: C.card, borderRadius: 16, padding: "20px 22px",
      border: `1px solid ${C.border}`
    }}>
      <p style={{
        fontSize: 11, fontWeight: 700, color: C.muted, textTransform: "uppercase",
        letterSpacing: "0.08em", margin: "0 0 8px"
      }}>{label}</p>
      <p style={{ fontSize: 28, fontWeight: 900, color, margin: 0 }}>{value}</p>
      {sub && <p style={{ fontSize: 12, color: C.faint, marginTop: 4 }}>{sub}</p>}
    </div>
  );
}

/* ─────────────── ADMIN DASHBOARD ─────────────── */
function AdminDashboard({ portalMode, onLogout }: { portalMode: PortalMode; onLogout: () => void }) {
  const isStaffPortal = portalMode === "staff";
  const { userKey } = getPortalStorageKeys(portalMode);
  const authHeaders = useCallback(() => getPortalAuthHeaders(portalMode), [portalMode]);

  const [currentActor, setCurrentActor] = useState<{ name?: string; role?: string; staffTitle?: string } | null>(() => {
    if (typeof window === "undefined") return null;
    try {
      const raw = localStorage.getItem(userKey);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = localStorage.getItem(userKey);
      setCurrentActor(raw ? JSON.parse(raw) : null);
    } catch {
      setCurrentActor(null);
    }
  }, [userKey]);

  const [tab, setTab] = useState<TabKey>(() => (isStaffPortal ? "businesses" : "overview"));
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [stats, setStats] = useState<Stats | null>(null);
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [bizSubTab, setBizSubTab] = useState<"pending" | "verified" | "all">("all");
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [adminReply, setAdminReply] = useState("");
  const [resolveAction, setResolveAction] = useState<"keep" | "delete" | null>(null);
  const [selectedBusiness, setSelectedBusiness] = useState<Business | null>(null);
  const [selectedLinkPlaceMap, setSelectedLinkPlaceMap] = useState<Record<string, string>>({});
  const [branchLinkPlaceMap, setBranchLinkPlaceMap] = useState<Record<string, string>>({});
  const [showExtManager, setShowExtManager] = useState(false);
  const [extPlaces, setExtPlaces] = useState<any[]>([]);
  const [extSearch, setExtSearch] = useState("");
  const [extStatusFilter, setExtStatusFilter] = useState<"all" | "unclaimed" | "claimed" | "hidden">("unclaimed");
  const [extLoading, setExtLoading] = useState(false);

  const [promos, setPromos] = useState<PromoCode[]>([]);
  const [gifts, setGifts] = useState<SubscriptionGift[]>([]);
  const [promoSubTab, setPromoSubTab] = useState<"active" | "inactive" | "all">("active");
  const [planSubTab, setPlanSubTab] = useState<"subscriptions" | "gifts">("subscriptions");

  // Hero media (images & videos) state
  const [heroImages, setHeroImages] = useState<string[]>([]);
  const [heroImgInput, setHeroImgInput] = useState("");
  const [heroSaving, setHeroSaving] = useState(false);
  const [heroSaveMsg, setHeroSaveMsg] = useState("");
  const [heroUploading, setHeroUploading] = useState(false);
  const [heroUploadProgress, setHeroUploadProgress] = useState(0);
  const [heroUploadMsg, setHeroUploadMsg] = useState("");
  const [heroUploadError, setHeroUploadError] = useState("");
  // Live slides: what HeroSection is actually showing right now
  const [liveSlides, setLiveSlides] = useState<{ src: string; alt: string; source: "admin" | "business" | "default" }[]>([]);
  const [heroLoadingLive, setHeroLoadingLive] = useState(false);
  const [heroShowLive, setHeroShowLive] = useState(false);

  // Users tab hover & filter states
  const [usersHoverOpen, setUsersHoverOpen] = useState(false);
  const [dropdownPos, setDropdownPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const hoverTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const [userRoleFilter, setUserRoleFilter] = useState<UserRoleFilterKey>("all");
  const [userSearchQuery, setUserSearchQuery] = useState("");

  const { showAlert } = useAlert();

  // Live background auto-refresh state & guards
  const [autoRefreshEnabled, setAutoRefreshEnabled] = useState(true);
  const [isBgSyncing, setIsBgSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [refreshSignal, setRefreshSignal] = useState(0);

  const loadInFlightRef = useRef(false);
  const hasInitialLoadRef = useRef(false);
  const authExpiredRef = useRef(false);
  const lastSyncTimestampRef = useRef(0);
  const tabRef = useRef<TabKey>(tab);
  tabRef.current = tab;
  const heroBusyRef = useRef(false);
  heroBusyRef.current = heroSaving || heroUploading || heroImgInput.trim().length > 0;
  const showExtManagerRef = useRef(false);
  showExtManagerRef.current = showExtManager;
  const extFiltersRef = useRef({ q: extSearch, status: extStatusFilter });
  extFiltersRef.current = { q: extSearch, status: extStatusFilter };
  const onLogoutRef = useRef(onLogout);
  onLogoutRef.current = onLogout;
  const showAlertRef = useRef(showAlert);
  showAlertRef.current = showAlert;

  const handleUsersMouseEnter = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    const rect = e.currentTarget.getBoundingClientRect();
    setDropdownPos({ top: rect.top, left: rect.right + 6 });
    setUsersHoverOpen(true);
  };

  const handleUsersMouseLeave = () => {
    hoverTimeoutRef.current = setTimeout(() => {
      setUsersHoverOpen(false);
    }, 200);
  };

  const handleDropdownMouseEnter = () => {
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    setUsersHoverOpen(true);
  };

  const handleDropdownMouseLeave = () => {
    setUsersHoverOpen(false);
  };

  // Gifting subscription state
  const [giftModalOpen, setGiftModalOpen] = useState(false);

  // Slider State
  const [sliderModalOpen, setSliderModalOpen] = useState(false);
  const [sliderSelectedBizId, setSliderSelectedBizId] = useState("");
  const [sliderDuration, setSliderDuration] = useState(30);
  const [sliderSaving, setSliderSaving] = useState(false);
  const [sliderSearchTerm, setSliderSearchTerm] = useState("");
  const [sliderReordering, setSliderReordering] = useState(false);
  const [sliderDraggedId, setSliderDraggedId] = useState<string | null>(null);
  const [sliderDragOverId, setSliderDragOverId] = useState<string | null>(null);
  const [sliderToastState, setSliderToastState] = useState<"hidden" | "visible" | "hiding">("hidden");

  // Featured Slider State
  const [featuredModalOpen, setFeaturedModalOpen] = useState(false);
  const [featuredSelectedBizId, setFeaturedSelectedBizId] = useState("");
  const [featuredDuration, setFeaturedDuration] = useState(30);
  const [featuredStatusKey, setFeaturedStatusKey] = useState<string>("vip");
  const [featuredStatusLabel, setFeaturedStatusLabel] = useState<string>("");
  const [featuredBadgeColor, setFeaturedBadgeColor] = useState<string>("#00c85373");
  const [featuredFoldColor, setFeaturedFoldColor] = useState<string>("#00963f66");
  const [featuredUpdatingId, setFeaturedUpdatingId] = useState<string | null>(null);
  const [featuredSaving, setFeaturedSaving] = useState(false);
  const [featuredSearchTerm, setFeaturedSearchTerm] = useState("");
  const [featuredReordering, setFeaturedReordering] = useState(false);
  const [featuredDraggedId, setFeaturedDraggedId] = useState<string | null>(null);
  const [featuredDragOverId, setFeaturedDragOverId] = useState<string | null>(null);
  const [featuredToastState, setFeaturedToastState] = useState<"hidden" | "visible" | "hiding">("hidden");
  const [featuredToastMsg, setFeaturedToastMsg] = useState("Դիրքերը պահպանված են!");

  const triggerFeaturedToast = (msg: string) => {
    setFeaturedToastMsg(msg);
    setFeaturedToastState("visible");
    setTimeout(() => {
      setFeaturedToastState("hiding");
      setTimeout(() => setFeaturedToastState("hidden"), 300);
    }, 3000);
  };

  const openFeaturedModalForBusiness = (biz?: Business) => {
    if (biz) {
      setFeaturedSelectedBizId(biz._id);
      const fs = biz.featuredSlider;
      const isCurrentlyActive = Boolean(
        fs?.active && (!fs.expiresAt || new Date(fs.expiresAt) > new Date())
      );
      if (isCurrentlyActive && fs) {
        const key = fs.status || "none";
        const preset = FEATURED_STATUS_PRESETS.find((p) => p.key === key);
        setFeaturedStatusKey(key);
        setFeaturedStatusLabel(fs.statusLabel || "");
        setFeaturedBadgeColor(fs.badgeColor || preset?.bgColor || "#00c85373");
        setFeaturedFoldColor(fs.foldColor || preset?.foldColor || "#00963f66");
      } else {
        setFeaturedStatusKey("vip");
        setFeaturedStatusLabel("");
        setFeaturedBadgeColor("#00c85373");
        setFeaturedFoldColor("#00963f66");
      }
      setFeaturedDuration(30);
    } else {
      setFeaturedSelectedBizId("");
      setFeaturedSearchTerm("");
      setFeaturedStatusKey("vip");
      setFeaturedStatusLabel("");
      setFeaturedBadgeColor("#00c85373");
      setFeaturedFoldColor("#00963f66");
      setFeaturedDuration(30);
    }
    setFeaturedModalOpen(true);
  };
  const [giftingBusiness, setGiftingBusiness] = useState<Business | null>(null);
  const [giftPlan, setGiftPlan] = useState<'starter' | 'standard' | 'premium'>('standard');
  const [giftDurationValue, setGiftDurationValue] = useState(1);
  const [giftDurationUnit, setGiftDurationUnit] = useState<'days' | 'months' | 'permanent'>('months');
  const [giftReason, setGiftReason] = useState("");
  const [giftActionType, setGiftActionType] = useState<'extend' | 'overwrite'>('overwrite');
  const [giftingInProgress, setGiftingInProgress] = useState(false);
  const [giftError, setGiftError] = useState("");

  // Promo code creation state
  const [createPromoModalOpen, setCreatePromoModalOpen] = useState(false);
  const [newPromoCode, setNewPromoCode] = useState("");
  const [newPromoPlan, setNewPromoPlan] = useState<'starter' | 'standard' | 'premium'>('standard');
  const [newPromoDiscountType, setNewPromoDiscountType] = useState<'percent' | 'amount' | 'free'>('free');
  const [newPromoDiscountValue, setNewPromoDiscountValue] = useState(0);
  const [newPromoDurationValue, setNewPromoDurationValue] = useState(1);
  const [newPromoDurationUnit, setNewPromoDurationUnit] = useState<'days' | 'months' | 'permanent'>('months');
  const [newPromoMaxUses, setNewPromoMaxUses] = useState<number | ''>('');
  const [newPromoStartDate, setNewPromoStartDate] = useState("");
  const [newPromoExpiryDate, setNewPromoExpiryDate] = useState("");
  const [newPromoRestrictedBusinesses, setNewPromoRestrictedBusinesses] = useState<string[]>([]);
  const [promoError, setPromoError] = useState("");
  const [promoSuccess, setPromoSuccess] = useState("");
  const [creatingPromo, setCreatingPromo] = useState(false);

  // Messaging state
  const [selectedMsgUsers, setSelectedMsgUsers] = useState<string[]>([]);
  const [msgAudience, setMsgAudience] = useState<"verified_customers" | "selected" | "all">("verified_customers");
  const [msgCategory, setMsgCategory] = useState<"offer" | "news" | "system">("offer");
  const [msgSendInApp, setMsgSendInApp] = useState(true);
  const [msgSendSms, setMsgSendSms] = useState(true);
  const [msgSendEmail, setMsgSendEmail] = useState(false);
  const [msgUserFilter, setMsgUserFilter] = useState<"verified_customers" | "with_phone" | "all">("verified_customers");
  const [msgSearchQuery, setMsgSearchQuery] = useState("");
  const [msgModalOpen, setMsgModalOpen] = useState(false);
  const [msgTitle, setMsgTitle] = useState("");
  const [msgContent, setMsgContent] = useState("");
  const [sendingMsg, setSendingMsg] = useState(false);
  const [msgSuccess, setMsgSuccess] = useState("");
  const [msgError, setMsgError] = useState("");

  // Top Up Coins Modal State
  const [coinModalOpen, setCoinModalOpen] = useState(false);
  const [coinUser, setCoinUser] = useState<User | null>(null);
  const [coinAmount, setCoinAmount] = useState<number | string>(500);
  const [coinAction, setCoinAction] = useState<"add" | "set" | "subtract">("add");
  const [coinSubmitting, setCoinSubmitting] = useState(false);
  const [coinSuccessMsg, setCoinSuccessMsg] = useState("");

  const openCoinModal = (user: User) => {
    setCoinUser(user);
    setCoinAmount(500);
    setCoinAction("add");
    setCoinSuccessMsg("");
    setCoinModalOpen(true);
  };

  const handleCoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!coinUser) return;
    setCoinSubmitting(true);
    setCoinSuccessMsg("");
    try {
      const res = await axios.post(
        `${API}/admin/users/${coinUser._id}/coins`,
        { amount: Number(coinAmount), action: coinAction },
        { headers: authHeaders() }
      );
      if (res.data?.success) {
        setCoinSuccessMsg(res.data.message || "Coins updated successfully!");
        setTimeout(() => {
          setCoinModalOpen(false);
          setCoinSuccessMsg("");
          load();
        }, 1200);
      }
    } catch (err: any) {
      showAlert({ message: err.response?.data?.message || "Failed to update coins", type: "error" });
    } finally {
      setCoinSubmitting(false);
    }
  };

  const runLoad = useCallback(async (opts?: { silent?: boolean }) => {
    const silent = Boolean(opts?.silent);
    if (silent && (loadInFlightRef.current || authExpiredRef.current)) return;

    loadInFlightRef.current = true;
    if (silent) {
      setIsBgSyncing(true);
    } else {
      setLoadingData(true);
    }

    try {
      const h = authHeaders();
      const requests = isStaffPortal
        ? [
          axios.get(`${API}/admin/stats`, { headers: h }),
          axios.get(`${API}/admin/businesses`, { headers: h }),
          axios.get(`${API}/admin/bookings`, { headers: h }),
          axios.get(`${API}/admin/reports`, { headers: h }),
          axios.get(`${API}/admin/staff/recipients`, { headers: h }),
          axios.get(`${API}/admin/promos`, { headers: h }),
        ]
        : [
          axios.get(`${API}/admin/stats`, { headers: h }),
          axios.get(`${API}/admin/businesses`, { headers: h }),
          axios.get(`${API}/admin/bookings`, { headers: h }),
          axios.get(`${API}/admin/subscriptions`, { headers: h }),
          axios.get(`${API}/admin/reports`, { headers: h }),
          axios.get(`${API}/admin/users`, { headers: h }),
          axios.get(`${API}/admin/promos`, { headers: h }),
          axios.get(`${API}/admin/gifts`, { headers: h }),
        ];

      const results = await Promise.allSettled(requests);

      const explicitRevocation = results.some(
        (r) => r.status === "rejected" && isExplicitPortalRevocation(r.reason)
      );
      if (explicitRevocation) {
        if (!authExpiredRef.current) {
          authExpiredRef.current = true;
          showAlertRef.current({
            message: isStaffPortal
              ? "Ձեր մուտքը կասեցվել է կամ սեսիան անջատվել է հիմնական ադմինի կողմից։"
              : "Ձեր ադմինիստրատորի սեսիան անջատվել է: Խնդրում ենք կրկին մուտք գործել:",
            type: "error",
          });
          onLogoutRef.current();
        }
        return;
      }

      const has401 = results.some(
        (r) => r.status === "rejected" && (r.reason as any)?.response?.status === 401
      );
      if (has401) {
        const outcome = await recoverPortalSession(portalMode);
        if (outcome === "recovered") {
          loadInFlightRef.current = false;
          await runLoad({ silent });
          return;
        }
        if (outcome === "transient") {
          return;
        }
        if (!authExpiredRef.current) {
          authExpiredRef.current = true;
          showAlertRef.current({
            message: isStaffPortal
              ? "Ձեր աշխատակցի մուտքը անվավեր է դարձել։ Խնդրում ենք կրկին մուտք գործել։"
              : "Ձեր ադմինիստրատորի մուտքը անվավեր է դարձել։ Խնդրում ենք կրկին մուտք գործել։",
            type: "error",
          });
          onLogoutRef.current();
        }
        return;
      }

      if (isStaffPortal) {
        const [statsRes, bizRes, bookRes, revRes, recipientsRes, promosRes] = results;
        if (statsRes.status === "fulfilled" && statsRes.value.data?.success) setStats(statsRes.value.data.data);
        if (bizRes.status === "fulfilled" && bizRes.value.data?.success) setBusinesses(bizRes.value.data.data);
        if (bookRes.status === "fulfilled" && bookRes.value.data?.success) setBookings(bookRes.value.data.data);
        if (revRes.status === "fulfilled" && revRes.value.data?.success) setReviews(revRes.value.data.data);
        if (recipientsRes.status === "fulfilled" && recipientsRes.value.data?.success) setAllUsers(recipientsRes.value.data.data);
        if (promosRes.status === "fulfilled" && promosRes.value.data?.success) setPromos(promosRes.value.data.data);
      } else {
        const [statsRes, bizRes, bookRes, subRes, revRes, usersRes, promosRes, giftsRes] = results;

        if (statsRes.status === "fulfilled" && statsRes.value.data?.success) setStats(statsRes.value.data.data);
        if (bizRes.status === "fulfilled" && bizRes.value.data?.success) setBusinesses(bizRes.value.data.data);
        if (bookRes.status === "fulfilled" && bookRes.value.data?.success) setBookings(bookRes.value.data.data);
        if (subRes.status === "fulfilled" && subRes.value.data?.success) setSubscriptions(subRes.value.data.data);
        if (revRes.status === "fulfilled" && revRes.value.data?.success) setReviews(revRes.value.data.data);
        if (usersRes.status === "fulfilled" && usersRes.value.data?.success) setAllUsers(usersRes.value.data.data);
        if (promosRes.status === "fulfilled" && promosRes.value.data?.success) setPromos(promosRes.value.data.data);
        if (giftsRes.status === "fulfilled" && giftsRes.value.data?.success) setGifts(giftsRes.value.data.data);
      }

      // Load hero media (avoid overwriting staged edits while admin/staff is actively working in Hero Media tab)
      if (!silent || (tabRef.current !== "heroimages" && !heroBusyRef.current)) {
        try {
          const heroRes = await axios.get(`${API}/hero-images`);
          if (heroRes.data?.success) setHeroImages(heroRes.data.data || []);
        } catch { }
      }

      // Silently refresh open external map places drawer if currently visible
      if (silent && tabRef.current === "businesses" && showExtManagerRef.current) {
        try {
          const { q, status } = extFiltersRef.current;
          const extRes = await axios.get(
            `${API}/admin/external-places?q=${encodeURIComponent(q)}&status=${encodeURIComponent(status)}`,
            { headers: h }
          );
          if (extRes.data?.success) {
            setExtPlaces(extRes.data.data || []);
          }
        } catch { }
      }

      const now = new Date();
      lastSyncTimestampRef.current = now.getTime();
      setLastSyncedAt(now);

      if (hasInitialLoadRef.current) {
        setRefreshSignal((prev) => prev + 1);
      } else {
        hasInitialLoadRef.current = true;
      }
    } catch (err) {
      if (!silent) {
        console.error("Admin data load failed:", err);
      }
    } finally {
      loadInFlightRef.current = false;
      if (silent) {
        setIsBgSyncing(false);
      } else {
        setLoadingData(false);
      }
    }
  }, [authHeaders, isStaffPortal]);

  const load = useCallback(() => {
    void runLoad({ silent: false });
  }, [runLoad]);

  useEffect(() => { load(); }, [load]);

  // Automatic silent polling (every 15s) + immediate catch-up when returning to the tab
  useEffect(() => {
    if (!autoRefreshEnabled) return;

    const triggerSilentSync = (minCooldownMs: number) => {
      if (typeof document !== "undefined" && document.hidden) return;
      if (loadInFlightRef.current || authExpiredRef.current) return;
      if (Date.now() - lastSyncTimestampRef.current < minCooldownMs) return;
      void runLoad({ silent: true });
    };

    const intervalId = window.setInterval(() => {
      triggerSilentSync(12000);
    }, 15000);

    const handleVisibilityOrFocus = () => {
      triggerSilentSync(3000);
    };

    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
    };
  }, [autoRefreshEnabled, runLoad]);

  // Fetch the live slides (replicating HeroSection logic)
  const fetchLiveSlides = async () => {
    setHeroLoadingLive(true);
    try {
      // 1. Check admin-configured images
      const heroRes = await axios.get(`${API}/hero-images`);
      const filteredAdminHero = Array.isArray(heroRes.data?.data)
        ? heroRes.data.data.filter(
            (url: unknown): url is string =>
              typeof url === "string" && url.trim().length > 0 && !url.includes("/images/editorial/")
          )
        : [];
      if (heroRes.data?.success && filteredAdminHero.length > 0) {
        setLiveSlides(filteredAdminHero.map((url: string, i: number) => ({
          src: url,
          alt: isHeroVideoUrl(url) ? `Hero video ${i + 1}` : `Hero image ${i + 1}`,
          source: "admin" as const
        })));
        setHeroLoadingLive(false);
        return;
      }
      // 2. Check premium businesses
      const isValidLiveMedia = (u: unknown): u is string =>
        typeof u === "string" && u.trim().length > 0 && !u.includes("/images/editorial/");
      const bizRes = await axios.get(`${API}/businesses?premiumOnly=true`);
      if (bizRes.data?.success && bizRes.data.data?.length > 0) {
        const slides: { src: string; alt: string; source: "business" }[] = [];
        bizRes.data.data.forEach((biz: any) => {
          let img = "";
          if (Array.isArray(biz.metadata?.coverUrl)) {
            img = biz.metadata.coverUrl.find(isValidLiveMedia) || "";
          } else if (isValidLiveMedia(biz.metadata?.coverUrl)) {
            img = biz.metadata.coverUrl;
          }
          if (!img && Array.isArray(biz.images)) {
            img = biz.images.find(isValidLiveMedia) || "";
          }
          if (!img && isValidLiveMedia(biz.logo)) {
            img = biz.logo;
          }
          if (img) {
            slides.push({ src: img, alt: biz.name, source: "business" as const });
          }
        });
        setLiveSlides(slides);
        setHeroLoadingLive(false);
        return;
      }
      setLiveSlides([]);
    } catch {
      setLiveSlides([]);
    }
    setHeroLoadingLive(false);
  };

  const handleAdminActionError = async (err: any, fallbackMessage: string) => {
    const status = err?.response?.status;
    if (isExplicitPortalRevocation(err)) {
      showAlert({
        message: isStaffPortal
          ? "Ձեր մուտքը կասեցվել է կամ սեսիան անջատվել է հիմնական ադմինի կողմից։"
          : "Ձեր ադմինիստրատորի սեսիան անջատվել է: Խնդրում ենք կրկին մուտք գործել:",
        type: "error",
      });
      onLogout();
      return;
    }
    if (status === 401) {
      const outcome = await recoverPortalSession(portalMode);
      if (outcome === "recovered") {
        showAlert({
          message: "Մուտքի թոքենը թարմացվել է․ խնդրում ենք կրկին սեղմել կոճակը։",
          type: "info",
        });
        return;
      }
      if (outcome === "transient") {
        showAlert({ message: fallbackMessage, type: "error" });
        return;
      }
      showAlert({
        message: isStaffPortal
          ? "Ձեր աշխատակցի մուտքը անվավեր է դարձել։ Խնդրում ենք կրկին մուտք գործել։"
          : "Ձեր ադմինիստրատորի մուտքը անվավեր է դարձել։ Խնդրում ենք կրկին մուտք գործել։",
        type: "error",
      });
      onLogout();
      return;
    }
    showAlert({ message: err?.response?.data?.message || fallbackMessage, type: "error" });
  };

  const approveBiz = async (id: string, explicitPlaceId?: string) => {
    try {
      const targetPlaceId =
        explicitPlaceId !== undefined ? explicitPlaceId : selectedLinkPlaceMap[id];
      await axios.put(
        `${API}/admin/businesses/${id}/approve`,
        targetPlaceId ? { externalPlaceId: targetPlaceId } : {},
        { headers: authHeaders() }
      );
      setSelectedBusiness(null);
      load();
    } catch (err: any) {
      handleAdminActionError(err, "Failed to approve business");
    }
  };

  const fetchExternalPlacesAdmin = async (q = extSearch, status = extStatusFilter) => {
    setExtLoading(true);
    try {
      const res = await axios.get(
        `${API}/admin/external-places?q=${encodeURIComponent(q)}&status=${encodeURIComponent(status)}`,
        { headers: authHeaders() }
      );
      if (res.data?.success) {
        setExtPlaces(res.data.data || []);
      }
    } catch (err: any) {
      handleAdminActionError(err, "Failed to load map places");
    } finally {
      setExtLoading(false);
    }
  };

  const toggleExternalPlaceStatus = async (placeId: string, status: "unclaimed" | "hidden") => {
    try {
      await axios.patch(
        `${API}/admin/external-places/${placeId}/status`,
        { status },
        { headers: authHeaders() }
      );
      fetchExternalPlacesAdmin();
    } catch (err: any) {
      handleAdminActionError(err, "Failed to update map place status");
    }
  };

  const linkBranchPlace = async (locationId: string, externalPlaceId: string) => {
    try {
      await axios.put(
        `${API}/admin/locations/${locationId}/link`,
        { externalPlaceId: externalPlaceId || "" },
        { headers: authHeaders() }
      );
      showAlert({ message: "Մասնաճյուղի կապումը թարմացվեց:", type: "success" });
      setSelectedBusiness(null);
      load();
    } catch (err: any) {
      handleAdminActionError(err, "Failed to link branch to map place");
    }
  };
  const rejectBiz = async (id: string) => {
    if (!confirm("Suspend this business?")) return;
    try {
      await axios.put(`${API}/admin/businesses/${id}/reject`, {}, { headers: authHeaders() });
      load();
    } catch (err: any) {
      handleAdminActionError(err, "Failed to suspend business");
    }
  };
  const deleteBiz = async (id: string) => {
    if (!confirm("Permanently delete this business and all its data?")) return;
    try {
      await axios.delete(`${API}/admin/businesses/${id}`, { headers: authHeaders() });
      load();
    } catch (err: any) {
      handleAdminActionError(err, "Failed to delete business");
    }
  };
  const deleteBook = async (id: string) => {
    if (!confirm("Delete this booking?")) return;
    try {
      await axios.delete(`${API}/admin/bookings/${id}`, { headers: authHeaders() });
      load();
    } catch (err: any) {
      handleAdminActionError(err, "Failed to delete booking");
    }
  };
  const deleteSub = async (id: string) => {
    if (!confirm("Delete this subscription?")) return;
    try {
      await axios.delete(`${API}/admin/subscriptions/${id}`, { headers: authHeaders() });
      load();
    } catch (err: any) {
      handleAdminActionError(err, "Failed to delete subscription");
    }
  };
  const deleteUserById = async (id: string) => {
    if (!confirm("Permanently delete this user account?")) return;
    try {
      await axios.delete(`${API}/admin/users/${id}`, { headers: authHeaders() });
      load();
    } catch (err: any) {
      handleAdminActionError(err, "Failed to delete user account");
    }
  };

  const handleGiftSubscriptionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!giftingBusiness) return;
    setGiftingInProgress(true);
    setGiftError("");
    try {
      const res = await axios.post(
        `${API}/admin/businesses/${giftingBusiness._id}/gift`,
        {
          plan: giftPlan,
          durationValue: giftDurationValue,
          durationUnit: giftDurationUnit,
          reason: giftReason,
          actionType: giftActionType,
        },
        { headers: authHeaders() }
      );
      if (res.data?.success) {
        setGiftModalOpen(false);
        setGiftingBusiness(null);
        setGiftReason("");
        setGiftPlan("standard");
        setGiftDurationValue(1);
        setGiftDurationUnit("months");
        load();
      }
    } catch (err: any) {
      setGiftError(err.response?.data?.message || "Failed to gift subscription");
    } finally {
      setGiftingInProgress(false);
    }
  };

  const handleCreatePromoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingPromo(true);
    setPromoError("");
    setPromoSuccess("");
    try {
      const res = await axios.post(
        `${API}/admin/promos`,
        {
          code: newPromoCode,
          plan: newPromoPlan,
          discountType: newPromoDiscountType,
          discountValue: newPromoDiscountValue,
          durationValue: newPromoDurationValue,
          durationUnit: newPromoDurationUnit,
          maxUses: newPromoMaxUses || null,
          startDate: newPromoStartDate || null,
          expiryDate: newPromoExpiryDate || null,
          restrictedToBusinesses: newPromoRestrictedBusinesses,
        },
        { headers: authHeaders() }
      );
      if (res.data?.success) {
        setPromoSuccess("Promo code created successfully!");
        setNewPromoCode("");
        setNewPromoPlan("standard");
        setNewPromoDiscountType("free");
        setNewPromoDiscountValue(0);
        setNewPromoDurationValue(1);
        setNewPromoDurationUnit("months");
        setNewPromoMaxUses("");
        setNewPromoStartDate("");
        setNewPromoExpiryDate("");
        setNewPromoRestrictedBusinesses([]);
        setTimeout(() => {
          setCreatePromoModalOpen(false);
          setPromoSuccess("");
        }, 1500);
        load();
      }
    } catch (err: any) {
      setPromoError(err.response?.data?.message || "Failed to create promo code");
    } finally {
      setCreatingPromo(false);
    }
  };

  const handleTogglePromo = async (id: string) => {
    try {
      await axios.put(`${API}/admin/promos/${id}/toggle`, {}, { headers: authHeaders() });
      load();
    } catch (err: any) {
      console.error("Error toggling promo code status", err);
      showAlert({ message: err.response?.data?.message || "Failed to toggle promo code status", type: "error" });
    }
  };

  const handleDeletePromo = async (id: string) => {
    if (!confirm("Are you sure you want to delete this promo code?")) return;
    try {
      await axios.delete(`${API}/admin/promos/${id}`, { headers: authHeaders() });
      load();
    } catch (err: any) {
      console.error("Error deleting promo code", err);
      showAlert({ message: err.response?.data?.message || "Failed to delete promo code", type: "error" });
    }
  };

  const handleSendMsg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msgTitle.trim() || !msgContent.trim()) return;
    if (msgAudience === "selected" && selectedMsgUsers.length === 0) {
      setMsgError("Ընտրեք առնվազն մեկ ստացող ցուցակից կամ նշեք «Լիարժեք գրանցված հաճախորդներ»։");
      return;
    }
    if (!msgSendInApp && !msgSendSms && !msgSendEmail) {
      setMsgError("Նշեք առաքման առնվազն մեկ եղանակ (Հաշիվ, SMS կամ Էլ. փոստ)։");
      return;
    }

    setSendingMsg(true);
    setMsgError("");
    setMsgSuccess("");
    try {
      const payload = {
        title: msgTitle.trim(),
        message: msgContent.trim(),
        category: msgCategory,
        targetAudience: msgAudience,
        userIds:
          msgAudience === "selected"
            ? selectedMsgUsers
            : msgAudience === "all"
              ? ["all"]
              : [],
        sendInApp: msgSendInApp,
        sendSms: msgSendSms,
        sendEmail: msgSendEmail,
      };
      const res = await axios.post(
        `${API}/admin/notifications/send`,
        payload,
        { headers: authHeaders() }
      );
      if (res.data?.success) {
        const ds = res.data.deliverySummary || {};
        const totalSms = Number(ds.smsDelivered || 0) + Number(ds.smsMockLogged || 0);
        const smsNote = msgSendSms
          ? ds.smsGatewayConfigured
            ? ` • SMS՝ ${ds.smsDelivered || 0}/${ds.phonesFound || 0} հեռախոսահամարի`
            : ` • SMS՝ ${totalSms}/${ds.phonesFound || 0} համար (թեստային log ռեժիմ, SMS gateway կարգավորված չէ)`
          : "";
        const inAppNote = msgSendInApp ? `Հաշիվներ՝ ${ds.targetedUsers ?? 0}` : "";
        const emailNote = msgSendEmail ? ` • Էլ. փոստ՝ ${ds.emailsSent ?? 0}` : "";
        setMsgSuccess(
          `Հաղորդագրությունը Treeo-ի անունից ուղարկվեց (${inAppNote}${smsNote}${emailNote})։`
        );
        setMsgTitle("");
        setMsgContent("");
        if (msgAudience === "selected") setSelectedMsgUsers([]);
        setTimeout(() => {
          setMsgSuccess("");
        }, 6500);
      }
    } catch (err: any) {
      setMsgError(err.response?.data?.message || "Չհաջողվեց ուղարկել հաղորդագրությունը");
    } finally {
      setSendingMsg(false);
    }
  };

  const toggleMsgUser = (id: string) => {
    setSelectedMsgUsers(prev => prev.includes(id) ? prev.filter(u => u !== id) : [...prev, id]);
  };

  const toggleAllMsgUsers = () => {
    if (selectedMsgUsers.includes('all')) {
      setSelectedMsgUsers([]);
    } else {
      setSelectedMsgUsers(['all']);
    }
  };

  const generatePromoCode = () => {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    let result = "";
    for (let i = 0; i < 8; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setNewPromoCode(result);
  };

  const submitResolve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvingId || !resolveAction || adminReply.trim().length < 5) return;
    try {
      await axios.put(`${API}/admin/reports/${resolvingId}/resolve`,
        { action: resolveAction, adminReply: adminReply.trim() }, { headers: authHeaders() });
      setResolvingId(null); setAdminReply(""); setResolveAction(null); load();
    } catch (err: any) {
      handleAdminActionError(err, "Failed to resolve report");
    }
  };

  const filteredBiz = businesses.filter(b => {
    if (bizSubTab === "pending") return !b.verified;
    if (bizSubTab === "verified") return b.verified;
    return true;
  });

  const userBreakdown = useMemo(() => {
    let partnersTotal = 0;
    let partnersVerified = 0;
    let staffTotal = 0;
    let staffActive = 0;
    let customersTotal = 0;
    let customersFullyRegistered = 0;
    let customersUnverified = 0;
    let adminsTotal = 0;
    let inactiveAccounts = 0;

    for (const u of allUsers) {
      const isInactiveStatus =
        u.accountStatus === "frozen" || u.accountStatus === "pending_deletion";
      if (isInactiveStatus) inactiveAccounts++;

      if (u.role === "business_owner") {
        partnersTotal++;
        if (u.verified) partnersVerified++;
      } else if (u.role === "staff") {
        staffTotal++;
        if (u.staffAccessEnabled !== false && !isInactiveStatus) staffActive++;
      } else if (u.role === "admin") {
        adminsTotal++;
      } else if (u.role === "user") {
        customersTotal++;
        if (u.verified && !isInactiveStatus) {
          customersFullyRegistered++;
        } else if (!u.verified) {
          customersUnverified++;
        }
      }
    }

    return {
      all: allUsers.length,
      partnersTotal,
      partnersVerified,
      staffTotal,
      staffActive,
      customersTotal,
      customersFullyRegistered,
      customersUnverified,
      adminsTotal,
      inactiveAccounts,
    };
  }, [allUsers]);

  const matchesUserFilter = (u: User, filter: UserRoleFilterKey): boolean => {
    if (filter === "all") return true;
    if (filter === "business_owner") return u.role === "business_owner";
    if (filter === "staff") return u.role === "staff";
    if (filter === "admin") return u.role === "admin";
    if (filter === "verified_customers") {
      return (
        u.role === "user" &&
        Boolean(u.verified) &&
        u.accountStatus !== "frozen" &&
        u.accountStatus !== "pending_deletion"
      );
    }
    if (filter === "unverified_customers") {
      return u.role === "user" && !u.verified;
    }
    return true;
  };

  const filteredUsers = allUsers.filter(u => {
    if (!matchesUserFilter(u, userRoleFilter)) return false;
    if (userSearchQuery.trim()) {
      const q = userSearchQuery.toLowerCase().trim();
      const nameMatch = u.name?.toLowerCase().includes(q);
      const emailMatch = u.email?.toLowerCase().includes(q);
      const usernameMatch = u.username?.toLowerCase().includes(q);
      const titleMatch = u.staffTitle?.toLowerCase().includes(q);
      return nameMatch || emailMatch || usernameMatch || titleMatch;
    }
    return true;
  });

  type TabDef = { key: TabKey; label: string; Icon: React.ElementType };
  const allTabs: TabDef[] = [
    { key: "overview", label: "Ակնարկ", Icon: BarChart3 },
    { key: "staff", label: "Թիմ և Աուդիտ", Icon: UserCog },
    { key: "businesses", label: "Բիզնեսներ", Icon: Building2 },
    { key: "bookings", label: "Ամրագրումներ", Icon: CalendarDays },
    { key: "subscriptions", label: "Պլաններ", Icon: Gem },
    { key: "reviews", label: "Բողոքներ", Icon: Flag },
    { key: "users", label: "Օգտատերեր", Icon: Users },
    { key: "promocodes", label: "Պրոմո Կոդեր", Icon: Tag },
    { key: "messages", label: "Ծանուցումներ", Icon: MessageSquare },
    { key: "livechat", label: "Կենդանի Չաթ", Icon: HeadphonesIcon },
    { key: "heroimages", label: "Հերո Նկարներ և Վիդեո", Icon: Video },
    { key: "slider", label: "Պրեմիում Սլայդեր", Icon: Star },
    { key: "featuredSlider", label: "Առաջարկվող Բիզնեսներ", Icon: Sparkles },
    { key: "adsmanager", label: "Գովազդներ և Դիրքեր", Icon: Megaphone },
  ];
  const staffAllowedTabs = new Set<TabKey>([
    "businesses",
    "bookings",
    "reviews",
    "promocodes",
    "messages",
    "livechat",
    "heroimages",
    "slider",
    "featuredSlider",
    "adsmanager",
  ]);
  const tabs: TabDef[] = isStaffPortal
    ? allTabs.filter((t) => staffAllowedTabs.has(t.key))
    : allTabs;

  const tabBtn = (t: TabDef) => {
    const active = tab === t.key;
    const selectTab = (next: TabKey) => {
      setTab(next);
      setIsMobileSidebarOpen(false);
    };

    if (t.key === "users") {
      const userCounts = {
        all: userBreakdown.all,
        business_owner: userBreakdown.partnersTotal,
        staff: userBreakdown.staffTotal,
        verified_customers: userBreakdown.customersFullyRegistered,
        unverified_customers: userBreakdown.customersUnverified,
        admin: userBreakdown.adminsTotal,
      };

      return (
        <div key={t.key} className="relative">
          <button
            type="button"
            onClick={() => selectTab(t.key)}
            onMouseEnter={handleUsersMouseEnter}
            onMouseLeave={handleUsersMouseLeave}
            className={`group relative flex items-center py-2 w-full cursor-pointer border-0 ${isSidebarCollapsed
              ? "px-3 lg:px-0 lg:w-10 lg:h-10 lg:mx-auto lg:justify-center"
              : "px-3.5"
              } ${dashStyles.sidebarNavLink} ${active ? dashStyles.sidebarNavLinkActive : ""}`}
          >
            <t.Icon className="h-4 w-4 shrink-0" />
            <div
              className={`flex items-center justify-between overflow-hidden transition-all duration-300 ${isSidebarCollapsed
                ? "max-w-[200px] opacity-100 lg:max-w-0 lg:opacity-0 lg:ml-0 ml-3"
                : "max-w-[200px] opacity-100 ml-2.5 flex-1 gap-1.5"
                }`}
            >
              <span className="truncate text-left">{t.label}</span>
              <div className="flex items-center gap-1 shrink-0">
                {userRoleFilter !== "all" && (
                  <span
                    style={{
                      fontSize: 9,
                      fontWeight: 800,
                      padding: "2px 6px",
                      borderRadius: 99,
                      background: "rgba(16, 185, 129, 0.22)",
                      color: C.emerald,
                      textTransform: "uppercase",
                    }}
                  >
                    {userRoleFilter === "verified_customers"
                      ? "Հաճ․"
                      : userRoleFilter === "unverified_customers"
                        ? "Անավ․"
                        : userRoleFilter === "business_owner"
                          ? "Գործ․"
                          : userRoleFilter === "staff"
                            ? "Աշխ․"
                            : "Ադմ․"}
                  </span>
                )}
                {allUsers.length > 0 && (
                  <span className="flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-white/15 text-white text-[10px] font-bold">
                    {allUsers.length}
                  </span>
                )}
              </div>
            </div>
          </button>

          {usersHoverOpen && (
            <div
              onMouseEnter={handleDropdownMouseEnter}
              onMouseLeave={handleDropdownMouseLeave}
              className={`${dashStyles.sidebarGlassPopover} text-slate-100`}
              style={{
                position: "fixed",
                top: dropdownPos.top,
                left: dropdownPos.left,
                minWidth: 255,
                padding: 6,
                zIndex: 99999,
                display: "flex",
                flexDirection: "column",
                gap: 2,
              }}
            >
              <div
                style={{
                  padding: "6px 10px",
                  fontSize: 10,
                  fontWeight: 800,
                  color: C.faint,
                  textTransform: "uppercase",
                  letterSpacing: "0.06em",
                }}
              >
                Ֆիլտրել ըստ Կարգավիճակի
              </div>
              {[
                { key: "all", label: "Բոլոր Հաշիվները", count: userCounts.all, icon: Users, color: C.emerald },
                { key: "business_owner", label: "Գործընկերներ (Բիզնես)", count: userCounts.business_owner, icon: Briefcase, color: C.sky },
                { key: "staff", label: "Աշխատակիցներ", count: userCounts.staff, icon: UserCog, color: C.emerald },
                { key: "verified_customers", label: "Լիարժեք Գրանցված Հաճ․", count: userCounts.verified_customers, icon: CheckCircle2, color: C.green },
                { key: "unverified_customers", label: "Չհաստատված Հաճախորդներ", count: userCounts.unverified_customers, icon: UserCircle2, color: C.amber },
                { key: "admin", label: "Ադմինիստրատորներ", count: userCounts.admin, icon: Crown, color: C.violet },
              ].map((item) => {
                const isSelected = active && userRoleFilter === item.key;
                const ItemIcon = item.icon;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      selectTab("users");
                      setUserRoleFilter(item.key as any);
                      setUsersHoverOpen(false);
                    }}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: "8px 10px",
                      borderRadius: 12,
                      border: "none",
                      background: isSelected ? "rgba(0, 200, 83, 0.22)" : "transparent",
                      color: isSelected ? "#ffffff" : C.text,
                      cursor: "pointer",
                      fontSize: 12,
                      fontWeight: 600,
                      transition: "background 0.15s",
                      width: "100%",
                      textAlign: "left",
                    }}
                    onMouseEnter={(e) => {
                      if (!isSelected) e.currentTarget.style.background = "rgba(255,255,255,0.07)";
                    }}
                    onMouseLeave={(e) => {
                      if (!isSelected) e.currentTarget.style.background = "transparent";
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <ItemIcon size={14} color={item.color} />
                      <span>{item.label}</span>
                    </div>
                    <span
                      style={{
                        fontSize: 10,
                        fontWeight: 700,
                        padding: "2px 7px",
                        borderRadius: 99,
                        background: isSelected ? "#10b981" : "rgba(255,255,255,0.08)",
                        color: isSelected ? "#0b1116" : C.muted,
                      }}
                    >
                      {item.count}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      );
    }

    return (
      <button
        key={t.key}
        type="button"
        onClick={() => selectTab(t.key)}
        className={`group relative flex items-center py-2 cursor-pointer border-0 ${isSidebarCollapsed
          ? "px-3 lg:px-0 lg:w-10 lg:h-10 lg:mx-auto lg:justify-center"
          : "w-full px-3.5"
          } ${dashStyles.sidebarNavLink} ${active ? dashStyles.sidebarNavLinkActive : ""}`}
      >
        <t.Icon className="h-4 w-4 shrink-0" />
        <div
          className={`flex items-center justify-between overflow-hidden transition-all duration-300 ${isSidebarCollapsed
            ? "max-w-[200px] opacity-100 lg:max-w-0 lg:opacity-0 lg:ml-0 ml-3"
            : "max-w-[200px] opacity-100 ml-2.5 flex-1 gap-1.5"
            }`}
        >
          <span className="truncate text-left">{t.label}</span>
          {t.key === "businesses" && stats?.pendingBusinesses ? (
            <span className="flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-extrabold shadow-sm">
              {stats.pendingBusinesses}
            </span>
          ) : null}
          {t.key === "reviews" && stats?.flaggedReviews ? (
            <span className="flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-rose-500 text-white text-[10px] font-extrabold shadow-sm">
              {stats.flaggedReviews}
            </span>
          ) : null}
        </div>
        {isSidebarCollapsed && (
          <div
            className={`hidden lg:block absolute left-full top-1/2 -translate-y-1/2 ml-3 px-3 py-1.5 ${dashStyles.sidebarGlassPopover} text-slate-100 text-xs font-semibold opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all whitespace-nowrap z-50`}
          >
            {t.label}
          </div>
        )}
      </button>
    );
  };

  const btnSm = (label: string, onClick: () => void, color: string, dim: string, icon?: React.ReactNode) => (
    <button onClick={onClick}
      style={{
        display: "flex", alignItems: "center", gap: 6, padding: "7px 14px",
        borderRadius: 8, border: "none", cursor: "pointer", fontSize: 12, fontWeight: 700,
        background: color, color: "#fff", transition: "opacity 0.15s"
      }}
      onMouseEnter={e => (e.currentTarget.style.opacity = "0.85")}
      onMouseLeave={e => (e.currentTarget.style.opacity = "1")}>
      {icon}{label}
    </button>
  );

  const iconBtn = (onClick: () => void, icon: React.ReactNode, color: string, dim: string, title?: string) => (
    <button onClick={onClick} title={title}
      style={{
        background: dim, border: "none", color, padding: 8, borderRadius: 8,
        cursor: "pointer", display: "flex", transition: "opacity 0.15s"
      }}
      onMouseEnter={e => (e.currentTarget.style.opacity = "0.75")}
      onMouseLeave={e => (e.currentTarget.style.opacity = "1")}>
      {icon}
    </button>
  );

  const sectionHead = (title: string, sub: string) => (
    <div style={{ marginBottom: 20 }}>
      <h2 style={{ fontSize: 18, fontWeight: 800, color: C.text, margin: 0 }}>{title}</h2>
      <p style={{ fontSize: 12, color: C.muted, marginTop: 4 }}>{sub}</p>
    </div>
  );

  const emptyState = (Icon: React.ElementType, msg: string) => (
    <div style={{
      textAlign: "center", padding: "64px 0", background: C.card,
      borderRadius: 16, border: `1px solid ${C.border}`
    }}>
      <Icon size={40} color={C.faint} style={{ marginBottom: 12 }} />
      <p style={{ fontSize: 14, fontWeight: 600, color: C.muted }}>{msg}</p>
    </div>
  );

  return (
    <div data-admin-panel="1" className="dark" style={{
      minHeight: "100vh", background: C.bg, color: C.text, display: "flex", flexDirection: "column",
      colorScheme: "dark"
    }}>
      <style>{`
        html, body, main { background: ${C.bg} !important; color: ${C.text} !important; color-scheme: dark; }
        * { box-sizing: border-box; }
        ::-webkit-scrollbar { width: 6px; height: 6px; }
        ::-webkit-scrollbar-track { background: ${C.bg}; }
        ::-webkit-scrollbar-thumb { background: rgba(167,139,250,0.3); border-radius: 4px; }
        @keyframes spin { from{transform:rotate(0deg)} to{transform:rotate(360deg)} }
        @keyframes pulse { 0%,100%{opacity:1;box-shadow:0 0 6px #10b981} 50%{opacity:0.5;box-shadow:0 0 2px #10b981} }
        /* Hide Navbar/Footer/ChatWidget on admin page */
        body.admin-dark > main > *:not([data-admin-panel]) { display: none !important; }
      `}</style>

      {/* ── TOP BAR ── */}
      <header style={{
        position: "sticky", top: 0, zIndex: 50,
        background: C.bg, borderBottom: `1px solid ${C.border}`,
        backdropFilter: "blur(12px)"
      }}>
        <div style={{
          maxWidth: "100%", margin: "0 auto", padding: "0 20px",
          display: "flex", alignItems: "center", justifyContent: "space-between", height: 52
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <img src="/logo.png" alt="Treeo Logo" style={{ height: "34px", objectFit: "contain" }} />
            <span
              style={{
                fontSize: 15,
                fontWeight: 800,
                color: isStaffPortal ? "#a78bfa" : "#00E676",
                letterSpacing: "1.5px",
                textTransform: "uppercase",
              }}
            >
              {isStaffPortal ? "Staff" : "Admin"}
            </span>
            <span
              className="hidden sm:inline-flex"
              style={{
                alignItems: "center",
                gap: 5,
                padding: "3px 9px",
                borderRadius: 99,
                fontSize: 11,
                fontWeight: 700,
                background: isStaffPortal ? "rgba(167,139,250,0.14)" : "rgba(251,191,36,0.14)",
                color: isStaffPortal ? C.violet : C.amber,
                border: isStaffPortal
                  ? "1px solid rgba(167,139,250,0.28)"
                  : "1px solid rgba(251,191,36,0.3)",
              }}
            >
              {!isStaffPortal && <Crown size={11} />}
              <span>
                {isStaffPortal
                  ? `${currentActor?.name || "Աշխատակից"}${currentActor?.staffTitle ? ` • ${currentActor.staffTitle}` : ""}`
                  : `Հիմնական Ադմին${currentActor?.name ? ` • ${currentActor.name}` : ""}`}
              </span>
            </span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <button
              type="button"
              onClick={() => {
                const next = !autoRefreshEnabled;
                setAutoRefreshEnabled(next);
                if (next) {
                  void runLoad({ silent: true });
                }
              }}
              title={
                autoRefreshEnabled
                  ? "Ավտոմատ թարմացումը միացված է (ամեն 15 վրկ) — սեղմեք դադարեցնելու համար"
                  : "Ավտոմատ թարմացումը դադարեցված է — սեղմեք միացնելու համար"
              }
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 7,
                padding: "5px 10px",
                borderRadius: 999,
                border: `1px solid ${autoRefreshEnabled ? "rgba(16,185,129,0.28)" : "rgba(255,255,255,0.1)"
                  }`,
                background: autoRefreshEnabled
                  ? "rgba(16,185,129,0.12)"
                  : "rgba(255,255,255,0.05)",
                color: autoRefreshEnabled ? "#6ee7b7" : C.muted,
                fontSize: 11,
                fontWeight: 700,
                cursor: "pointer",
                whiteSpace: "nowrap",
                transition: "all 0.2s ease",
              }}
            >
              <span
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: "50%",
                  background: autoRefreshEnabled ? "#10b981" : C.faint,
                  animation: autoRefreshEnabled ? "pulse 2s infinite" : "none",
                  flexShrink: 0,
                }}
              />
              <span>{autoRefreshEnabled ? "Live • 15վ" : "Պաուզա"}</span>
              {lastSyncedAt && (
                <span
                  className="hidden sm:inline"
                  style={{
                    color: autoRefreshEnabled ? "rgba(209,250,229,0.72)" : C.faint,
                    fontVariantNumeric: "tabular-nums",
                    fontWeight: 600,
                    paddingLeft: 6,
                    borderLeft: "1px solid rgba(255,255,255,0.12)",
                  }}
                >
                  {lastSyncedAt.toLocaleTimeString("en-GB", {
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                    hour12: false,
                  })}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={load}
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                padding: 7,
                borderRadius: 8,
                background: "rgba(255,255,255,0.06)",
                border: "none",
                color: loadingData || isBgSyncing ? C.emerald : C.muted,
                cursor: "pointer",
              }}
              title="Թարմացնել հիմա"
            >
              <RefreshCw
                size={14}
                style={{
                  animation: loadingData || isBgSyncing ? "spin 1s linear infinite" : "none",
                }}
              />
            </button>
          </div>
        </div>
      </header>

      {/* ── MAIN LAYOUT ── */}
      < div className="flex flex-1" >

        {/* Mobile Overlay */}
        {
          isMobileSidebarOpen && (
            <div
              className="fixed inset-0 bg-black/45 backdrop-blur-[2px] z-50 lg:hidden"
              onClick={() => setIsMobileSidebarOpen(false)}
            />
          )
        }

        {/* ── FLOATING LIQUID-GLASS SIDEBAR (Dashboard Style) ── */}
        <aside
          className={`${dashStyles.glassSidebar} fixed top-[66px] left-3 bottom-3 lg:top-[68px] lg:left-4 lg:bottom-4 flex-col z-[60] transition-all duration-300 flex ${isMobileSidebarOpen ? "translate-x-0" : "-translate-x-[calc(100%+24px)]"
            } lg:translate-x-0 ${isSidebarCollapsed ? "w-64 lg:w-[68px]" : "w-64"}`}
        >
          <div className="px-4 pt-5 pb-2.5 shrink-0">
            <div
              className={`flex items-center transition-all duration-300 ${isSidebarCollapsed ? "justify-between lg:justify-center" : "justify-between px-2"
                }`}
            >
              <div
                className={`overflow-hidden transition-all duration-300 ${isSidebarCollapsed
                  ? "max-w-[120px] opacity-100 lg:max-w-0 lg:opacity-0"
                  : "max-w-[140px] flex-1 opacity-100"
                  }`}
              >
                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider whitespace-nowrap m-0">
                  {isStaffPortal ? "Staff Panel" : "Admin Panel"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
                className={`hidden lg:inline-flex ${dashStyles.sidebarIconBtn}`}
                title={isSidebarCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
              >
                {isSidebarCollapsed ? (
                  <PanelLeftOpen className="h-3.5 w-3.5 text-emerald-500" />
                ) : (
                  <PanelLeftClose className="h-3.5 w-3.5 text-emerald-500" />
                )}
              </button>
            </div>
          </div>

          {/* Scrollable Content */}
          <div
            className={`flex flex-col flex-1 px-3 pb-3 gap-1 [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-thumb]:bg-white/15 [&::-webkit-scrollbar-thumb]:rounded-full ${isSidebarCollapsed ? "overflow-visible" : "overflow-y-auto"
              }`}
          >
            {tabs.map(tabBtn)}
          </div>

          {/* Footer Sign Out */}
          <div className="p-3 border-t border-white/[0.08]">
            <button
              type="button"
              onClick={onLogout}
              className={`group relative flex items-center py-2 cursor-pointer border-0 ${dashStyles.sidebarNavLink} hover:!text-red-400 hover:!bg-red-500/10 ${isSidebarCollapsed
                ? "w-full px-3 lg:px-0 lg:w-10 lg:h-10 lg:mx-auto lg:justify-center"
                : "w-full px-3.5"
                }`}
            >
              <LogOut className="h-4 w-4 shrink-0" />
              <div
                className={`overflow-hidden transition-all duration-300 whitespace-nowrap ${isSidebarCollapsed
                  ? "max-w-[200px] opacity-100 lg:max-w-0 lg:opacity-0 lg:ml-0 ml-3 text-left"
                  : "max-w-[200px] opacity-100 ml-2.5 text-left"
                  }`}
              >
                Ելք
              </div>
              {isSidebarCollapsed && (
                <div
                  className={`hidden lg:block absolute left-full top-1/2 -translate-y-1/2 ml-3 px-3 py-1.5 ${dashStyles.sidebarGlassPopover} text-slate-100 text-xs font-semibold opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all whitespace-nowrap z-50`}
                >
                  Ելք
                </div>
              )}
            </button>
          </div>
        </aside>

        {/* ── CONTENT ── */}
        <div
          className={`flex-1 min-w-0 flex flex-col transition-all duration-300 ${isSidebarCollapsed ? "lg:ml-[84px]" : "lg:ml-[272px]"
            }`}
        >
          <main style={{
            flex: 1, width: "100%", padding: "24px 28px 64px",
            minHeight: "calc(100vh - 52px)", minWidth: 0
          }}>

            {/* OVERVIEW (Owner Admin Only) */}
            {tab === "overview" && !isStaffPortal && (
              <AdminOverviewPanel
                businesses={businesses}
                authHeaders={authHeaders}
                onJumpToTab={(nextTab, opts) => {
                  if (opts?.bizSubTab) setBizSubTab(opts.bizSubTab);
                  setTab(nextTab);
                }}
                onApproveBusiness={(id) => approveBiz(id)}
                onDeleteBooking={(id) => deleteBook(id)}
                onReloadAll={load}
                onNotify={(message, type) => showAlert({ message, type: type || "success" })}
                autoRefreshEnabled={autoRefreshEnabled}
                refreshSignal={refreshSignal}
              />
            )}

            {/* STAFF & AUDIT LOG (Owner Admin Only) */}
            {tab === "staff" && !isStaffPortal && (
              <AdminStaffAuditPanel
                authHeaders={authHeaders}
                refreshSignal={refreshSignal}
                onNotify={(message, type) => showAlert({ message, type: type || "success" })}
              />
            )}

            {/* BUSINESSES */}
            {tab === "businesses" && (
              <div>
                <div style={{
                  display: "flex", alignItems: "center", justifyContent: "space-between",
                  flexWrap: "wrap", gap: 12, marginBottom: 20
                }}>
                  <div>
                    <h2 style={{ fontSize: 18, fontWeight: 800, color: C.text, margin: 0 }}>Բիզնեսներ</h2>
                    <p style={{ fontSize: 12, color: C.muted, marginTop: 4 }}>Վերանայեք, հաստատեք և կառավարեք գրանցված բիզնեսները:</p>
                  </div>
                  <div style={{
                    display: "flex", background: "rgba(255,255,255,0.05)",
                    borderRadius: 10, padding: 4, gap: 2
                  }}>
                    {(["all", "verified", "pending"] as const).map(m => (
                      <button key={m} onClick={() => setBizSubTab(m)}
                        style={{
                          padding: "5px 14px", borderRadius: 7, border: "none",
                          cursor: "pointer", fontSize: 12, fontWeight: 700,
                          textTransform: "capitalize",
                          background: bizSubTab === m ? "rgba(255,255,255,0.1)" : "transparent",
                          color: bizSubTab === m ? C.text : C.muted,
                          transition: "all 0.15s",
                          display: "flex", alignItems: "center", gap: 6
                        }}>
                        {m}
                        {m === "pending" && (stats?.pendingBusinesses || 0) > 0 && (
                          <span style={{
                            display: "inline-block", width: 6, height: 6,
                            borderRadius: "50%", background: C.red,
                            boxShadow: `0 0 4px ${C.red}`
                          }}></span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
                {filteredBiz.length === 0 ? emptyState(Building2, "Բիզնեսներ չեն գտնվել") : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                    {filteredBiz.map(b => (
                      <div key={b._id} style={{
                        background: C.card, borderRadius: 16, padding: 20,
                        border: `1px solid ${C.border}`, display: "flex",
                        justifyContent: "space-between", alignItems: "center",
                        flexWrap: "wrap", gap: 16
                      }}>
                        <div onClick={() => setSelectedBusiness(b)} style={{ cursor: "pointer", flex: 1 }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                            <span style={{ fontWeight: 700, fontSize: 14, color: C.text }}>{b.name}</span>
                            <span style={{
                              fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 99,
                              background: b.verified ? C.greenDim : C.amberDim,
                              color: b.verified ? C.green : C.amber
                            }}>
                              {b.verified ? "Հաստատված" : b.onboardingStatus === "awaiting_email" ? "Սպասում է Email-ին" : "Սպասում է"}
                            </span>
                            <span style={{
                              fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 99,
                              background: b.phoneVerified ? C.greenDim : "rgba(148,163,184,0.16)",
                              color: b.phoneVerified ? C.green : C.muted
                            }}>
                              {b.phoneVerified ? "Phone ✓" : "Phone ⏳"}
                            </span>
                            <span style={{
                              fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 99,
                              background: b.emailVerified ? C.greenDim : "rgba(148,163,184,0.16)",
                              color: b.emailVerified ? C.green : C.muted
                            }}>
                              {b.emailVerified ? "Email ✓" : "Email ⏳"}
                            </span>
                            {b.phoneMatchStatus === "matched" && (
                              <span style={{
                                fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 99,
                                background: C.greenDim, color: C.green
                              }}>
                                ✓ Համընկնում է քարտեզի համարին
                              </span>
                            )}
                            {b.phoneMatchStatus === "mismatch" && (
                              <span style={{
                                fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 99,
                                background: C.amberDim, color: C.amber
                              }}>
                                ⚠ Համարը տարբերվում է քարտեզից ({b.officialMapPhone})
                              </span>
                            )}
                            {b.linkedExternalPlace && (
                              <span style={{
                                fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 99,
                                background: "rgba(125,211,252,0.16)", color: C.sky, display: "inline-flex", alignItems: "center", gap: 4
                              }}>
                                <MapPin size={10} /> Կապված՝ {b.linkedExternalPlace.name}
                              </span>
                            )}
                            {(b.locations?.length || 0) > 0 && (
                              <span style={{
                                fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 99,
                                background: "rgba(167,139,250,0.16)", color: C.violet
                              }}>
                                {b.locations?.length} մասնաճյուղ
                              </span>
                            )}
                            {(b.pendingBranchLinksCount || 0) > 0 && (
                              <span style={{
                                fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 99,
                                background: C.amberDim, color: C.amber
                              }}>
                                {b.pendingBranchLinksCount} սպասող մասնաճյուղի կապում
                              </span>
                            )}
                            {(b.ownerActivatedAt ||
                              b.approvedByRole === "admin" ||
                              b.featuredSlider?.grantedByRole === "admin" ||
                              b.premiumSlider?.grantedByRole === "admin" ||
                              b.menuShowcase?.grantedByRole === "admin" ||
                              b.discoverBoost?.grantedByRole === "admin" ||
                              b.promotions?.some(
                                (p: any) => p?.active && p?.grantedByAdmin && p?.grantedByRole !== "staff"
                              )) && (
                                <span
                                  style={{
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: 4,
                                    fontSize: 10,
                                    fontWeight: 800,
                                    padding: "2px 9px",
                                    borderRadius: 99,
                                    background: "rgba(251,191,36,0.16)",
                                    color: C.amber,
                                    border: "1px solid rgba(251,191,36,0.36)",
                                  }}
                                  title={b.ownerActivatedByName ? `Ակտիվացրել է՝ ${b.ownerActivatedByName}` : undefined}
                                >
                                  <Crown size={10} />
                                  Հիմնական Ադմինի կողմից ակտիվացված
                                </span>
                              )}
                            {b.approvedByRole === "staff" && b.approvedByName && (
                              <span
                                style={{
                                  fontSize: 10,
                                  fontWeight: 700,
                                  padding: "2px 8px",
                                  borderRadius: 99,
                                  background: C.violetDim,
                                  color: C.violet,
                                }}
                              >
                                Հաստատել է՝ {b.approvedByName}
                              </span>
                            )}
                            {(() => {
                              const badge = resolveFeaturedStatusDisplay(b.featuredSlider, "hy");
                              const isFeat = Boolean(
                                b.featuredSlider?.active &&
                                (!b.featuredSlider.expiresAt || new Date(b.featuredSlider.expiresAt) > new Date())
                              );
                              if (badge) {
                                return (
                                  <span style={{
                                    fontSize: 10, fontWeight: 800, padding: "2px 9px", borderRadius: 99,
                                    background: badge.bgColor, color: "#fff",
                                    boxShadow: `0 2px 6px ${badge.foldColor}66`
                                  }}>
                                    {badge.label}
                                  </span>
                                );
                              }
                              if (isFeat) {
                                return (
                                  <span style={{
                                    fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 99,
                                    background: C.violetDim, color: C.violet
                                  }}>
                                    Առաջարկվող
                                  </span>
                                );
                              }
                              return null;
                            })()}
                          </div>
                          <p style={{ fontSize: 12, color: C.muted, margin: "6px 0 0" }}>
                            {b.category?.name || "No Category"} • {b.city}
                          </p>
                          <div style={{ display: "flex", gap: 16, marginTop: 8, flexWrap: "wrap" }}>
                            <span style={{
                              display: "flex", alignItems: "center", gap: 4,
                              fontSize: 12, color: C.muted
                            }}>
                              <Mail size={13} />{b.email}
                            </span>
                            {b.phone && <span style={{
                              display: "flex", alignItems: "center", gap: 4,
                              fontSize: 12, color: C.muted
                            }}>
                              <Phone size={13} />{b.phone}
                            </span>}
                            <span style={{
                              display: "flex", alignItems: "center", gap: 4,
                              fontSize: 12, color: C.amber
                            }}>
                              <Star size={13} fill={C.amber} />{b.rating.toFixed(1)} ({b.reviewCount})
                            </span>
                          </div>
                        </div>
                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                          {!b.verified && (b.suggestedExternalPlaces?.length || 0) > 0 && (
                            <select
                              value={
                                selectedLinkPlaceMap[b._id] !== undefined
                                  ? selectedLinkPlaceMap[b._id]
                                  : b.suggestedExternalPlaces?.[0]?._id || ""
                              }
                              onChange={(e) =>
                                setSelectedLinkPlaceMap((prev) => ({ ...prev, [b._id]: e.target.value }))
                              }
                              style={{
                                padding: "6px 10px",
                                borderRadius: 8,
                                border: `1px solid ${C.border}`,
                                background: C.surface,
                                color: C.text,
                                fontSize: 11,
                                maxWidth: 210,
                              }}
                            >
                              <option value="">Առանց քարտեզի կապման</option>
                              {b.suggestedExternalPlaces?.map((ep) => (
                                <option key={ep._id} value={ep._id}>
                                  {ep.name} ({ep.address || ep.city || "Map"})
                                </option>
                              ))}
                            </select>
                          )}
                          {!b.verified
                            ? btnSm(
                              (selectedLinkPlaceMap[b._id] ?? b.suggestedExternalPlaces?.[0]?._id)
                                ? "Հաստատել և կապել"
                                : "Հաստատել",
                              () =>
                                approveBiz(
                                  b._id,
                                  selectedLinkPlaceMap[b._id] !== undefined
                                    ? selectedLinkPlaceMap[b._id]
                                    : b.suggestedExternalPlaces?.[0]?._id || ""
                                ),
                              "#16a34a",
                              C.greenDim,
                              <CheckCircle2 size={13} />
                            )
                            : btnSm("Կասեցնել", () => rejectBiz(b._id), "#b45309", C.amberDim, <Ban size={13} />)
                          }
                          {btnSm(
                            b.featuredSlider?.active ? "Կարգավիճակ" : "Առաջարկվող",
                            () => openFeaturedModalForBusiness(b),
                            "#a78bfa",
                            "rgba(139,92,246,0.16)",
                            <Sparkles size={13} />
                          )}
                          {!isStaffPortal && btnSm("Նվիրել Պլան", () => {
                            setGiftingBusiness(b);
                            const hasActive = subscriptions.some(s => s.business?._id === b._id && s.plan !== 'starter' && s.status === 'active' && new Date(s.endDate) > new Date());
                            setGiftActionType(hasActive ? 'extend' : 'overwrite');
                            setGiftError("");
                            setGiftModalOpen(true);
                          }, "#7c3aed", C.violetDim, <Award size={13} />)}
                          {!isStaffPortal && btnSm("Ջնջել", () => deleteBiz(b._id), "#dc2626", C.redDim, <Trash2 size={13} />)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* External Unclaimed Places Manager */}
                <div style={{
                  marginTop: 28,
                  background: C.card,
                  borderRadius: 16,
                  padding: 20,
                  border: `1px solid ${C.border}`
                }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                    <div>
                      <h3 style={{ fontSize: 15, fontWeight: 700, margin: 0, color: C.text, display: "flex", alignItems: "center", gap: 8 }}>
                        <MapPin size={16} color={C.emerald} />
                        Քարտեզի չգրանցված HoReCa վայրերի կառավարում
                      </h3>
                      <p style={{ fontSize: 12, color: C.muted, margin: "4px 0 0" }}>
                        Որոնեք չգրանցված վայրերը, ստուգեք կապված լինելը կամ թաքցրեք փակված/կրկնվող կետերը։
                      </p>
                    </div>
                    {btnSm(
                      showExtManager ? "Փակել" : "Բացել ցանկը",
                      () => {
                        const next = !showExtManager;
                        setShowExtManager(next);
                        if (next && extPlaces.length === 0) fetchExternalPlacesAdmin("", extStatusFilter);
                      },
                      C.sky,
                      "rgba(125,211,252,0.16)",
                      <Search size={13} />
                    )}
                  </div>

                  {showExtManager && (
                    <div style={{ marginTop: 16 }}>
                      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 14 }}>
                        <input
                          type="text"
                          value={extSearch}
                          onChange={(e) => setExtSearch(e.target.value)}
                          placeholder="Որոնել անունով (օր. Lavash)..."
                          style={{
                            flex: 1, minWidth: 200, padding: "8px 12px", borderRadius: 10,
                            border: `1px solid ${C.border}`, background: C.surface, color: C.text, fontSize: 12
                          }}
                        />
                        <select
                          value={extStatusFilter}
                          onChange={(e) => {
                            const val = e.target.value as any;
                            setExtStatusFilter(val);
                            fetchExternalPlacesAdmin(extSearch, val);
                          }}
                          style={{
                            padding: "8px 12px", borderRadius: 10,
                            border: `1px solid ${C.border}`, background: C.surface, color: C.text, fontSize: 12
                          }}
                        >
                          <option value="unclaimed">Չգրանցված (Unclaimed)</option>
                          <option value="claimed">Կապված (Claimed)</option>
                          <option value="hidden">Թաքցված (Hidden)</option>
                          <option value="all">Բոլորը</option>
                        </select>
                        {btnSm("Որոնել", () => fetchExternalPlacesAdmin(extSearch, extStatusFilter), C.emerald, "rgba(110,231,183,0.16)", <Search size={13} />)}
                      </div>

                      {extLoading ? (
                        <p style={{ fontSize: 12, color: C.muted }}>Բեռնվում է...</p>
                      ) : extPlaces.length === 0 ? (
                        <p style={{ fontSize: 12, color: C.muted }}>Վայրեր չեն գտնվել:</p>
                      ) : (
                        <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 340, overflowY: "auto" }}>
                          {extPlaces.map((ep) => (
                            <div key={ep._id} style={{
                              display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12,
                              padding: "10px 14px", borderRadius: 10, border: `1px solid ${C.border}`, background: C.surface
                            }}>
                              <div style={{ minWidth: 0 }}>
                                <p style={{ margin: 0, fontSize: 13, fontWeight: 700, color: C.text }}>{ep.name}</p>
                                <p style={{ margin: "2px 0 0", fontSize: 11, color: C.muted }}>
                                  {ep.city || "Armenia"} {ep.address ? `• ${ep.address}` : ""} {ep.phone ? `• ${ep.phone}` : ""} • [{ep.status}]
                                </p>
                              </div>
                              <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                                {ep.status === "hidden"
                                  ? btnSm("Վերականգնել", () => toggleExternalPlaceStatus(ep._id, "unclaimed"), C.green, C.greenDim, <Eye size={12} />)
                                  : ep.status === "unclaimed"
                                    ? btnSm("Թաքցնել", () => toggleExternalPlaceStatus(ep._id, "hidden"), C.amber, C.amberDim, <EyeOff size={12} />)
                                    : null}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* BOOKINGS */}
            {tab === "bookings" && (() => {
              const totalGmv = bookings.reduce((s, b) => s + (b.status === "cancelled" || b.paymentStatus === "refunded" ? 0 : Number(b.totalPrice || 0)), 0);
              const earnedComm = bookings.reduce((s, b) => s + Number(b.commissionEarned || 0), 0);
              const expectedComm = bookings.reduce((s, b) => s + Number(b.commissionExpected || 0), 0);
              return (
                <div>
                  {sectionHead(
                    isStaffPortal ? "Ամրագրումներ" : "Ամրագրումներ և Միջնորդավճարներ",
                    isStaffPortal
                      ? "Դիտեք և հետևեք հաճախորդների ամրագրումներին։"
                      : "Դիտեք ամրագրումները, պատվերների ծավալը և Ձեր միջնորդավճարներից ստացվող եկամուտը:"
                  )}

                  {!isStaffPortal && (
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 12, marginBottom: 18 }}>
                      <StatCard label="Ամրագրումների Ծավալ (GMV)" value={`֏${Math.round(totalGmv).toLocaleString()}`} sub={`${bookings.length} ամրագրում`} color={C.sky} />
                      <StatCard label="Ստացված Միջնորդավճար" value={`֏${Math.round(earnedComm).toLocaleString()}`} sub="Ավարտված և կանխավճարից" color={C.emerald} />
                      <StatCard label="Սպասվող Միջնորդավճար" value={`֏${Math.round(expectedComm).toLocaleString()}`} sub={`Ընդ. հաշվարկված՝ ֏${Math.round(earnedComm + expectedComm).toLocaleString()}`} color={C.amber} />
                    </div>
                  )}

                  {bookings.length === 0 ? emptyState(CalendarDays, "Ամրագրումներ չկան") : (
                    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                      {bookings.map(bk => {
                        const rate = typeof bk.commissionRate === "number" ? bk.commissionRate : 7;
                        const earned = Number(bk.commissionEarned || 0);
                        const expected = Number(bk.commissionExpected || 0);
                        return (
                          <div key={bk._id} style={{
                            background: C.card, borderRadius: 16, padding: 20,
                            border: `1px solid ${C.border}`, display: "flex",
                            justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap"
                          }}>
                            <div>
                              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                                <span style={{ fontWeight: 700, fontSize: 14, color: C.text }}>{bk.serviceName}</span>
                                {Number(bk.totalPrice || 0) > 0 && (
                                  <span style={{
                                    fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 99,
                                    background: "rgba(125,211,252,0.14)", color: C.sky
                                  }}>
                                    Պատվեր՝ ֏{Number(bk.totalPrice || 0).toLocaleString()}
                                  </span>
                                )}
                                {Number(bk.paidAmount || 0) > 0 && (
                                  <span style={{
                                    fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 99,
                                    background: C.greenDim, color: C.green
                                  }}>
                                    Վճարված՝ ֏{Number(bk.paidAmount || 0).toLocaleString()}
                                  </span>
                                )}
                              </div>
                              <p style={{ fontSize: 12, color: C.muted, margin: "4px 0 0" }}>
                                {bk.business?.name || "Business"} • {bk.customerName} ({bk.customerPhone})
                              </p>
                              <p style={{
                                fontSize: 12, color: C.muted, margin: "4px 0 0",
                                display: "flex", alignItems: "center", gap: 4
                              }}>
                                <CalendarDays size={12} /> {new Date(bk.date).toLocaleDateString()} @ {bk.timeSlot}
                              </p>
                            </div>
                            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                              {!isStaffPortal && (
                                <div style={{
                                  textAlign: "right", padding: "6px 12px", borderRadius: 10,
                                  background: earned > 0 ? "rgba(52,211,153,0.13)" : "rgba(255,255,255,0.04)",
                                  border: `1px solid ${earned > 0 ? "rgba(52,211,153,0.3)" : C.border}`
                                }}>
                                  <div style={{ fontSize: 10, fontWeight: 700, color: C.muted }}>
                                    Միջնորդավճար ({rate}%)
                                  </div>
                                  <div style={{ fontSize: 13, fontWeight: 800, color: earned > 0 ? C.emerald : expected > 0 ? C.amber : C.muted }}>
                                    {earned > 0
                                      ? `֏${earned.toLocaleString()}`
                                      : expected > 0
                                        ? `֏${expected.toLocaleString()} սպ.`
                                        : "֏0"}
                                  </div>
                                  {earned > 0 && expected > 0 && (
                                    <div style={{ fontSize: 10, color: C.amber }}>
                                      +֏{expected.toLocaleString()} սպ.
                                    </div>
                                  )}
                                </div>
                              )}
                              <span style={{
                                fontSize: 10, fontWeight: 800, padding: "3px 10px",
                                borderRadius: 99, textTransform: "uppercase",
                                background: (bk.status === "confirmed" || bk.status === "completed") ? C.greenDim
                                  : bk.status === "cancelled" ? C.redDim : C.amberDim,
                                color: (bk.status === "confirmed" || bk.status === "completed") ? C.green
                                  : bk.status === "cancelled" ? C.red : C.amber
                              }}>
                                {bk.status}
                              </span>
                              {!isStaffPortal && iconBtn(() => deleteBook(bk._id), <Trash2 size={14} />, C.red, C.redDim, "Ջնջել ամրագրումը")}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })()}

            {tab === "subscriptions" && !isStaffPortal && (
              <div>
                <div style={{
                  display: "flex", justifyContent: "space-between", alignItems: "center",
                  flexWrap: "wrap", gap: 12, marginBottom: 16
                }}>
                  <div>
                    <h2 style={{ fontSize: 18, fontWeight: 800, color: C.text, margin: 0 }}>Բաժանորդագրություններ և Միջնորդավճարի Տոկոսներ</h2>
                    <p style={{ fontSize: 12, color: C.muted, marginTop: 4 }}>Հետևեք ակտիվ պլաններին, վճարումներին, միջնորդավճարներին և նվերներին:</p>
                  </div>
                  <div style={{
                    display: "flex", background: "rgba(255,255,255,0.05)",
                    borderRadius: 10, padding: 4, gap: 2
                  }}>
                    <button onClick={() => setPlanSubTab("subscriptions")}
                      style={{
                        padding: "5px 14px", borderRadius: 7, border: "none",
                        cursor: "pointer", fontSize: 12, fontWeight: 700,
                        background: planSubTab === "subscriptions" ? "rgba(255,255,255,0.1)" : "transparent",
                        color: planSubTab === "subscriptions" ? C.text : C.muted,
                        transition: "all 0.15s"
                      }}>
                      Active Subscriptions
                    </button>
                    <button onClick={() => setPlanSubTab("gifts")}
                      style={{
                        padding: "5px 14px", borderRadius: 7, border: "none",
                        cursor: "pointer", fontSize: 12, fontWeight: 700,
                        background: planSubTab === "gifts" ? "rgba(255,255,255,0.1)" : "transparent",
                        color: planSubTab === "gifts" ? C.text : C.muted,
                        transition: "all 0.15s"
                      }}>
                      Gift History ({gifts.length})
                    </button>
                  </div>
                </div>

                {stats && (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12, marginBottom: 18 }}>
                    <StatCard label="Միջնորդավճարների Եկամուտ" value={`֏${Math.round(stats.totalCommissions ?? 0).toLocaleString()}`} sub={`Սպասվող՝ +֏${Math.round(stats.expectedCommissions ?? 0).toLocaleString()}`} color={C.amber} />
                    <StatCard label="Գովազդների Եկամուտ" value={`֏${Math.round(stats.totalAdRevenue ?? 0).toLocaleString()}`} sub="Վճարովի առաջխաղացումներ" color={C.violet} />
                  </div>
                )}

                {planSubTab === "subscriptions" ? (
                  subscriptions.length === 0 ? emptyState(Gem, "Ակտիվ բաժանորդագրություններ չկան") : (
                    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                      {subscriptions.map(s => {
                        const fallbackRate = s.plan === "premium" ? 0 : s.plan === "standard" ? 2 : 7;
                        const rate = typeof s.commissionRate === "number" ? s.commissionRate : fallbackRate;
                        const priceVal = Number(s.price || 0);
                        return (
                          <div key={s._id} style={{
                            background: C.card, borderRadius: 16, padding: 20,
                            border: `1px solid ${C.border}`, display: "flex",
                            justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap"
                          }}>
                            <div>
                              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                                <span style={{ fontWeight: 700, fontSize: 14, color: C.text, textTransform: "capitalize" }}>
                                  {s.plan} Plan
                                </span>
                                <span style={{
                                  fontSize: 11, fontWeight: 800, padding: "2px 8px", borderRadius: 99,
                                  background: rate > 0 ? C.amberDim : "rgba(255,255,255,0.06)",
                                  color: rate > 0 ? C.amber : C.muted
                                }}>
                                  Միջնորդավճար՝ {rate}%
                                </span>
                                <span style={{
                                  fontSize: 11, fontWeight: 800, padding: "2px 8px", borderRadius: 99,
                                  background: s.isGifted ? C.violetDim : C.greenDim,
                                  color: s.isGifted ? C.violet : C.green
                                }}>
                                  {s.isGifted ? "Նվեր (0 ֏)" : priceVal > 0 ? `֏${priceVal.toLocaleString()}` : "Անվճար"}
                                </span>
                              </div>
                              <p style={{ fontSize: 12, color: C.muted, margin: "4px 0 0" }}>
                                Business: {s.business?.name || "—"} ({s.business?.email})
                              </p>
                              <p style={{
                                fontSize: 12, color: C.muted, margin: "4px 0 0",
                                display: "flex", alignItems: "center", gap: 4
                              }}>
                                <CalendarDays size={12} />
                                {new Date(s.startDate).toLocaleDateString()} → {new Date(s.endDate).toLocaleDateString()}
                              </p>
                            </div>
                            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                              <span style={{
                                fontSize: 10, fontWeight: 800, padding: "3px 10px", borderRadius: 99,
                                textTransform: "uppercase",
                                background: s.status === "active" ? C.greenDim : C.redDim,
                                color: s.status === "active" ? C.green : C.red
                              }}>
                                {s.status}
                              </span>
                              {iconBtn(() => deleteSub(s._id), <Trash2 size={14} />, C.red, C.redDim, "Չեղարկել բաժ.")}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )
                ) : (
                  gifts.length === 0 ? emptyState(Award, "Նվիրված բաժ. չկան") : (
                    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                      {gifts.map(g => (
                        <div key={g._id} style={{
                          background: C.card, borderRadius: 16, padding: 20,
                          border: `1px solid ${C.border}`, display: "flex",
                          justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap"
                        }}>
                          <div>
                            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                              <span style={{ fontWeight: 700, fontSize: 14, color: C.text, textTransform: "capitalize" }}>
                                {g.plan} Gift
                              </span>
                              <span style={{
                                fontSize: 9, fontWeight: 800, padding: "2px 8px", borderRadius: 99,
                                background: g.actionType === 'extend' ? C.sky + "22" : g.actionType === 'overwrite' ? C.redDim : C.greenDim,
                                color: g.actionType === 'extend' ? C.sky : g.actionType === 'overwrite' ? C.red : C.green,
                                textTransform: "uppercase"
                              }}>
                                {g.actionType}
                              </span>
                            </div>
                            <p style={{ fontSize: 12, color: C.text, margin: "6px 0 0" }}>
                              Business: <strong style={{ color: C.violet }}>{g.business?.name || "—"}</strong> ({g.business?.email})
                            </p>
                            <p style={{ fontSize: 12, color: C.muted, margin: "4px 0 0" }}>
                              <strong>Reason:</strong> &ldquo;{g.reason}&rdquo;
                            </p>
                            <p style={{ fontSize: 11, color: C.faint, margin: "6px 0 0", display: "flex", alignItems: "center", gap: 4 }}>
                              <CalendarDays size={11} />
                              Validity: {new Date(g.startDate).toLocaleDateString()} → {g.durationUnit === 'permanent' ? 'Lifetime' : new Date(g.endDate).toLocaleDateString()}
                              {g.durationUnit !== 'permanent' && ` (${g.durationValue} ${g.durationUnit})`}
                            </p>
                          </div>
                          <div style={{ textAlign: "right" }}>
                            <p style={{ fontSize: 11, color: C.muted, margin: 0 }}>Gifted by:</p>
                            <p style={{ fontSize: 12, fontWeight: 700, color: C.text, margin: 0 }}>{g.giftedBy?.name || "Ադմին"}</p>
                            <p style={{ fontSize: 11, color: C.faint, margin: 0 }}>{g.giftedBy?.email}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )
                )}
              </div>
            )}

            {/* REPORTS / REVIEWS */}
            {tab === "reviews" && (
              <div>
                {sectionHead("Կարծիքների Կառավարում", "Ստուգեք բողոքված կարծիքները և արձագանքեք բիզնես տերերի բողոքներին:")}
                {reviews.length === 0 ? (
                  <div style={{
                    textAlign: "center", padding: "64px 0", background: C.card,
                    borderRadius: 16, border: `1px solid ${C.border}`
                  }}>
                    <CheckCircle size={40} color={C.green} style={{ marginBottom: 12 }} />
                    <p style={{ fontSize: 14, fontWeight: 600, color: C.muted }}>Queue is clear!</p>
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                    {reviews.map(r => (
                      <div key={r._id} style={{
                        background: C.card, borderRadius: 16, padding: 24,
                        border: `1px solid ${C.border}`
                      }}>
                        <div style={{
                          display: "flex", justifyContent: "space-between",
                          flexWrap: "wrap", gap: 16, marginBottom: 16
                        }}>
                          <div>
                            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                              <span style={{ fontSize: 12, color: C.muted }}>Flagged on:</span>
                              <span style={{ fontWeight: 700, fontSize: 14, color: C.text }}>{r.business?.name}</span>
                              <span style={{
                                fontSize: 11, color: C.red, background: C.redDim,
                                padding: "2px 8px", borderRadius: 99
                              }}>Reported</span>
                            </div>
                            <div style={{
                              display: "flex", alignItems: "center", gap: 8, marginTop: 6,
                              fontSize: 12, color: C.muted
                            }}>
                              <span>Հեղ.՝ <strong style={{ color: C.text }}>{r.author?.name || "Անանուն"}</strong></span>
                              <span>•</span>
                              <span style={{ color: C.amber }}>Rating: {r.rating} ★</span>
                              {r.reportedAt && (
                                <><span>•</span><span>Date: {new Date(r.reportedAt).toLocaleDateString()}</span></>
                              )}
                            </div>
                          </div>
                          {resolvingId !== r._id && (
                            <div style={{ display: "flex", gap: 8 }}>
                              {btnSm("Թողնել", () => { setResolvingId(r._id); setResolveAction("keep"); }, "#16a34a", C.greenDim)}
                              {btnSm("Ջնջել", () => { setResolvingId(r._id); setResolveAction("delete"); }, "#dc2626", C.redDim)}
                            </div>
                          )}
                        </div>

                        <div style={{
                          display: "grid", gridTemplateColumns: "1fr 1fr",
                          gap: 16, marginBottom: resolvingId === r._id ? 20 : 0
                        }}>
                          <div style={{ background: "rgba(255,255,255,0.04)", padding: 14, borderRadius: 10 }}>
                            <span style={{
                              fontSize: 10, fontWeight: 700, color: C.muted,
                              textTransform: "uppercase", letterSpacing: "0.08em", display: "block", marginBottom: 6
                            }}>
                              Review Content
                            </span>
                            <p style={{ fontSize: 13, color: C.text, fontStyle: "italic", margin: 0 }}>
                              &ldquo;{r.comment}&rdquo;
                            </p>
                          </div>
                          <div style={{ background: C.redDim, padding: 14, borderRadius: 10 }}>
                            <span style={{
                              fontSize: 10, fontWeight: 700, color: C.red,
                              textTransform: "uppercase", letterSpacing: "0.08em", display: "block", marginBottom: 6
                            }}>
                              Report Reason
                            </span>
                            <p style={{ fontSize: 13, color: C.text, margin: 0 }}>
                              {r.reportedReason || "Անպատշաճ բովանդակություն"}
                            </p>
                          </div>
                        </div>

                        {resolvingId === r._id && (
                          <form onSubmit={submitResolve}
                            style={{ borderTop: `1px solid ${C.border}`, paddingTop: 20, marginTop: 4 }}>
                            <div style={{ background: "rgba(255,255,255,0.04)", padding: 16, borderRadius: 12 }}>
                              <h4 style={{ fontSize: 13, fontWeight: 700, color: C.text, margin: "0 0 8px" }}>
                                {resolveAction === "delete" ? "Delete Review & Reply" : "Keep Review & Reply"}
                              </h4>
                              <p style={{ fontSize: 12, color: C.muted, margin: "0 0 12px" }}>
                                Provide a message explaining the decision. Notification will be sent to the business owner.
                              </p>
                              <textarea value={adminReply} onChange={e => setAdminReply(e.target.value)}
                                placeholder="Explain your decision…" rows={3} required
                                style={{
                                  width: "100%", background: C.bg, border: `1px solid ${C.border}`,
                                  borderRadius: 8, padding: 12, fontSize: 12, color: C.text,
                                  outline: "none", resize: "vertical", boxSizing: "border-box"
                                }} />
                              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 12 }}>
                                <button type="button"
                                  onClick={() => { setResolvingId(null); setResolveAction(null); }}
                                  style={{
                                    padding: "7px 14px", borderRadius: 8, border: "none",
                                    background: "rgba(255,255,255,0.06)", color: C.muted,
                                    cursor: "pointer", fontSize: 12, fontWeight: 600
                                  }}>
                                  Cancel
                                </button>
                                <button type="submit"
                                  style={{
                                    padding: "7px 14px", borderRadius: 8, border: "none",
                                    background: resolveAction === "delete" ? "#dc2626" : "#16a34a",
                                    color: "#fff", cursor: "pointer", fontSize: 12, fontWeight: 700
                                  }}>
                                  Submit Resolution
                                </button>
                              </div>
                            </div>
                          </form>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* USERS (Owner Admin Only) */}
            {tab === "users" && !isStaffPortal && (
              <div>
                <div style={{
                  display: "flex", justifyContent: "space-between", alignItems: "center",
                  flexWrap: "wrap", gap: 16, marginBottom: 18
                }}>
                  {sectionHead(
                    "Users & Accounts",
                    `Գործընկերներ, աշխատակիցներ և լիարժեք գրանցված հաճախորդներ (${filteredUsers.length} ցուցադրված)`
                  )}
                </div>

                {/* Summary Breakdown KPI Strip (Partners / Staff / Fully Registered Customers / All Accounts) */}
                <div style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
                  gap: 12,
                  marginBottom: 18,
                }}>
                  {[
                    {
                      key: "business_owner" as UserRoleFilterKey,
                      title: "Գործընկերներ",
                      value: userBreakdown.partnersTotal,
                      sub: `${userBreakdown.partnersVerified} հաստատված • ${Math.max(0, userBreakdown.partnersTotal - userBreakdown.partnersVerified)} սպասող`,
                      accent: C.sky,
                      Icon: Briefcase,
                    },
                    {
                      key: "staff" as UserRoleFilterKey,
                      title: "Աշխատակիցներ",
                      value: userBreakdown.staffTotal,
                      sub: `${userBreakdown.staffActive} ակտիվ • ${Math.max(0, userBreakdown.staffTotal - userBreakdown.staffActive)} կասեցված`,
                      accent: C.emerald,
                      Icon: UserCog,
                    },
                    {
                      key: "verified_customers" as UserRoleFilterKey,
                      title: "Լիարժեք Գրանցված Հաճախորդներ",
                      value: userBreakdown.customersFullyRegistered,
                      sub: `ընդհանուր ${userBreakdown.customersTotal} հաճախորդից${userBreakdown.customersUnverified > 0 ? ` • ${userBreakdown.customersUnverified} չհաստ.` : ""}`,
                      accent: C.green,
                      Icon: CheckCircle2,
                    },
                    {
                      key: "all" as UserRoleFilterKey,
                      title: "Ընդհանուր Հաշիվներ",
                      value: userBreakdown.all,
                      sub: `${userBreakdown.adminsTotal} ադմին${userBreakdown.inactiveAccounts > 0 ? ` • ${userBreakdown.inactiveAccounts} սառեցված` : ""}`,
                      accent: C.violet,
                      Icon: Users,
                    },
                  ].map((card) => {
                    const selected = userRoleFilter === card.key;
                    const CardIcon = card.Icon;
                    return (
                      <button
                        key={card.key}
                        type="button"
                        onClick={() => setUserRoleFilter(card.key)}
                        style={{
                          textAlign: "left",
                          background: selected ? "rgba(255,255,255,0.06)" : C.card,
                          borderRadius: 16,
                          padding: "16px 18px",
                          border: selected ? `1px solid ${card.accent}` : `1px solid ${C.border}`,
                          cursor: "pointer",
                          transition: "all 0.16s ease",
                          display: "flex",
                          flexDirection: "column",
                          gap: 8,
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                          <span style={{ fontSize: 11, fontWeight: 800, color: card.accent, textTransform: "uppercase", letterSpacing: "0.04em" }}>
                            {card.title}
                          </span>
                          <CardIcon size={15} color={card.accent} />
                        </div>
                        <div style={{ fontSize: 26, fontWeight: 900, color: C.text, lineHeight: 1.1 }}>
                          {card.value.toLocaleString()}
                        </div>
                        <div style={{ fontSize: 11, color: C.muted }}>
                          {card.sub}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Role filter subtabs + Search Bar */}
                <div style={{
                  display: "flex", justifyContent: "space-between", alignItems: "center",
                  flexWrap: "wrap", gap: 12, marginBottom: 18
                }}>
                  <div style={{
                    display: "flex", background: "rgba(255,255,255,0.05)",
                    borderRadius: 10, padding: 4, gap: 3, alignItems: "center", flexWrap: "wrap"
                  }}>
                    {[
                      { key: "all" as UserRoleFilterKey, label: "Բոլորը", count: userBreakdown.all },
                      { key: "business_owner" as UserRoleFilterKey, label: "Գործընկերներ", count: userBreakdown.partnersTotal },
                      { key: "staff" as UserRoleFilterKey, label: "Աշխատակիցներ", count: userBreakdown.staffTotal },
                      { key: "verified_customers" as UserRoleFilterKey, label: "Լիարժեք Հաճախորդներ", count: userBreakdown.customersFullyRegistered },
                      ...(userBreakdown.customersUnverified > 0
                        ? [{ key: "unverified_customers" as UserRoleFilterKey, label: "Չհաստատված", count: userBreakdown.customersUnverified }]
                        : []),
                      { key: "admin" as UserRoleFilterKey, label: "Ադմին", count: userBreakdown.adminsTotal },
                    ].map(f => (
                      <button
                        key={f.key}
                        type="button"
                        onClick={() => setUserRoleFilter(f.key)}
                        style={{
                          padding: "6px 12px", borderRadius: 8, border: "none",
                          cursor: "pointer", fontSize: 12, fontWeight: 700,
                          background: userRoleFilter === f.key ? "rgba(167,139,250,0.22)" : "transparent",
                          color: userRoleFilter === f.key ? C.violet : C.muted,
                          transition: "all 0.15s", display: "flex", alignItems: "center", gap: 6
                        }}
                      >
                        {f.label}
                        <span style={{
                          fontSize: 10, fontWeight: 800, padding: "2px 6px", borderRadius: 99,
                          background: userRoleFilter === f.key ? C.violet : "rgba(255,255,255,0.08)",
                          color: userRoleFilter === f.key ? "#1e1e2e" : C.muted
                        }}>
                          {f.count}
                        </span>
                      </button>
                    ))}
                  </div>

                  {/* Search Bar */}
                  <div style={{ position: "relative", minWidth: 260, flex: "1 1 280px", maxWidth: 380 }}>
                    <input
                      type="text"
                      value={userSearchQuery}
                      onChange={e => setUserSearchQuery(e.target.value)}
                      placeholder="Փնտրել անունով, էլ. փոստով կամ @username..."
                      style={{
                        width: "100%", background: C.card, border: `1px solid ${C.border}`,
                        borderRadius: 12, padding: "9px 32px 9px 36px", fontSize: 13,
                        color: C.text, outline: "none", boxSizing: "border-box"
                      }}
                    />
                    <UserCircle2 size={16} color={C.muted} style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)" }} />
                    {userSearchQuery && (
                      <button
                        type="button"
                        onClick={() => setUserSearchQuery("")}
                        style={{
                          position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)",
                          background: "none", border: "none", color: C.muted, cursor: "pointer", padding: 0
                        }}
                      >
                        <X size={15} />
                      </button>
                    )}
                  </div>
                </div>

                {allUsers.length === 0 ? emptyState(Users, "Գրանցված օգտ. չկան") : filteredUsers.length === 0 ? (
                  emptyState(Users, "Ոչ մի օգտ. չի համապատասխանում")
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                    {filteredUsers.map(u => {
                      const isAdmin = u.role === "admin";
                      const isPartner = u.role === "business_owner";
                      const isStaff = u.role === "staff";
                      const Icon = isAdmin ? Crown : isPartner ? Briefcase : isStaff ? UserCog : UserCircle2;
                      const badgeColor = isAdmin ? C.violet : isPartner ? C.sky : isStaff ? C.emerald : C.muted;
                      const badgeDim = isAdmin
                        ? C.violetDim
                        : isPartner
                          ? "rgba(56,189,248,0.12)"
                          : isStaff
                            ? "rgba(16,185,129,0.14)"
                            : "rgba(255,255,255,0.06)";
                      const roleLabel = isAdmin
                        ? "Ադմին"
                        : isPartner
                          ? "Գործընկեր"
                          : isStaff
                            ? (u.staffTitle ? `Աշխատակից · ${u.staffTitle}` : "Աշխատակից")
                            : "Հաճախորդ";
                      return (
                        <div key={u._id} style={{
                          background: C.card, borderRadius: 16, padding: 18,
                          border: `1px solid ${C.border}`, display: "flex",
                          justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap"
                        }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                            <div style={{
                              width: 38, height: 38, borderRadius: 10,
                              background: "rgba(255,255,255,0.06)", display: "flex",
                              alignItems: "center", justifyContent: "center", flexShrink: 0
                            }}>
                              <Icon size={16} color={badgeColor} />
                            </div>
                            <div>
                              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                                <span style={{ fontWeight: 700, fontSize: 14, color: C.text }}>{u.name}</span>
                                {u.username && <span style={{ fontSize: 12, color: C.muted }}>@{u.username}</span>}
                                {u.role === "user" && (
                                  <span style={{
                                    fontSize: 10,
                                    fontWeight: 700,
                                    padding: "2px 7px",
                                    borderRadius: 99,
                                    background: u.verified ? C.greenDim : C.amberDim,
                                    color: u.verified ? C.green : C.amber,
                                  }}>
                                    {u.verified ? "Լիարժեք գրանցված" : "Չհաստատված"}
                                  </span>
                                )}
                                {isStaff && u.staffAccessEnabled === false && (
                                  <span style={{
                                    fontSize: 10,
                                    fontWeight: 700,
                                    padding: "2px 7px",
                                    borderRadius: 99,
                                    background: C.redDim,
                                    color: C.red,
                                  }}>
                                    Կասեցված
                                  </span>
                                )}
                              </div>
                              <p style={{ fontSize: 12, color: C.muted, margin: "3px 0 0" }}>
                                {u.email} • Միացել է {new Date(u.createdAt).toLocaleDateString()}
                              </p>
                            </div>
                          </div>
                          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                            <span style={{
                              fontSize: 11, fontWeight: 700, padding: "4px 10px",
                              borderRadius: 99, background: "rgba(16,185,129,0.12)", color: "#10b981",
                              border: "1px solid rgba(16,185,129,0.3)", display: "flex", alignItems: "center", gap: 5
                            }}>
                              <Coins size={13} color="#10b981" />
                              {(u.treeoCoins || 0).toLocaleString()} Coins
                            </span>
                            <button
                              type="button"
                              onClick={() => openCoinModal(u)}
                              title="Լրացնել Treeo Մետաղադրամ"
                              style={{
                                background: "rgba(16,185,129,0.2)", border: "1px solid rgba(16,185,129,0.4)",
                                color: "#6ee7b7", borderRadius: 10, padding: "5px 12px", fontSize: 11,
                                fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", gap: 5,
                                transition: "all 0.15s"
                              }}
                            >
                              <Coins size={13} />
                              + Coins
                            </button>
                            <span style={{
                              fontSize: 10, fontWeight: 800, padding: "3px 10px",
                              borderRadius: 99, background: badgeDim, color: badgeColor,
                              textTransform: "uppercase"
                            }}>
                              {roleLabel}
                            </span>
                            {!isAdmin && iconBtn(() => deleteUserById(u._id), <Trash2 size={14} />, C.red, C.redDim, "Ջնջել օգտ.")}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* MESSAGES */}
            {tab === "messages" && (() => {
              const verifiedCustomerList = allUsers.filter((u) =>
                matchesUserFilter(u, "verified_customers")
              );
              const verifiedWithPhonesCount = verifiedCustomerList.filter((u) =>
                Boolean(u.phone?.trim())
              ).length;
              const allWithPhonesCount = allUsers.filter((u) => Boolean(u.phone?.trim())).length;
              const selectedUserObjs = allUsers.filter((u) => selectedMsgUsers.includes(u._id));
              const selectedPhonesCount = selectedUserObjs.filter((u) =>
                Boolean(u.phone?.trim())
              ).length;

              const activeRecipientCount =
                msgAudience === "verified_customers"
                  ? verifiedCustomerList.length
                  : msgAudience === "all"
                    ? allUsers.length
                    : selectedUserObjs.length;
              const activePhoneCount =
                msgAudience === "verified_customers"
                  ? verifiedWithPhonesCount
                  : msgAudience === "all"
                    ? allWithPhonesCount
                    : selectedPhonesCount;

              const displayedMsgUsers = allUsers.filter((u) => {
                if (msgUserFilter === "verified_customers" && !matchesUserFilter(u, "verified_customers")) {
                  return false;
                }
                if (msgUserFilter === "with_phone" && !u.phone?.trim()) {
                  return false;
                }
                if (msgSearchQuery.trim()) {
                  const q = msgSearchQuery.trim().toLowerCase();
                  return (
                    u.name?.toLowerCase().includes(q) ||
                    u.email?.toLowerCase().includes(q) ||
                    u.phone?.toLowerCase().includes(q) ||
                    u.username?.toLowerCase().includes(q)
                  );
                }
                return true;
              });

              const smsPreviewText = msgTitle.trim() || msgContent.trim()
                ? `Treeo՝ ${msgTitle.trim()}${msgTitle.trim() && msgContent.trim() ? " — " : ""}${msgContent.trim()}`
                : "Treeo՝ Նոր առաջարկներ կայքում — Ամրագրեք սեղան կամ միջոցառման փաթեթ և կուտակեք Treeo Coin-ներ։";

              return (
              <div style={{ animation: "fadeIn 0.3s ease" }}>
                {/* Header & Campaign Form */}
                <form onSubmit={handleSendMsg} style={{
                  background: C.card,
                  borderRadius: 20, padding: 24, marginBottom: 24,
                  border: `1px solid ${C.border}`,
                  display: "flex", flexDirection: "column", gap: 18
                }}>
                  <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", flexWrap: "wrap", gap: 16 }}>
                    <div>
                      <h2 style={{ fontSize: 20, fontWeight: 800, color: C.text, margin: 0, display: "flex", alignItems: "center", gap: 10 }}>
                        <MessageSquare size={20} color={C.emerald} />
                        Հաճախորդների SMS և Ծանուցումների Կենտրոն (Treeo)
                      </h2>
                      <p style={{ fontSize: 12.5, color: C.muted, marginTop: 6, maxWidth: 620, lineHeight: 1.55 }}>
                        Ուղարկեք նորությունների և հատուկ առաջարկների մասին նամակներ **Treeo** ընկերության կողմից՝ միաժամանակ հաճախորդների հեռախոսահամարներին (SMS) և անձնական հաշիվներին։
                      </p>
                    </div>

                    <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 8 }}>
                      <button
                        type="submit"
                        disabled={
                          sendingMsg ||
                          (!msgSendInApp && !msgSendSms && !msgSendEmail) ||
                          (msgAudience === "selected" && selectedMsgUsers.length === 0)
                        }
                        style={{
                          padding: "11px 22px", borderRadius: 12,
                          background:
                            sendingMsg ||
                            (!msgSendInApp && !msgSendSms && !msgSendEmail) ||
                            (msgAudience === "selected" && selectedMsgUsers.length === 0)
                              ? "rgba(255,255,255,0.1)"
                              : "#059669",
                          border: "none",
                          color:
                            sendingMsg ||
                            (!msgSendInApp && !msgSendSms && !msgSendEmail) ||
                            (msgAudience === "selected" && selectedMsgUsers.length === 0)
                              ? C.muted
                              : "#fff",
                          cursor:
                            sendingMsg ||
                            (!msgSendInApp && !msgSendSms && !msgSendEmail) ||
                            (msgAudience === "selected" && selectedMsgUsers.length === 0)
                              ? "not-allowed"
                              : "pointer",
                          fontWeight: 800, fontSize: 13, display: "flex", alignItems: "center", gap: 8,
                        }}
                      >
                        <Send size={15} />
                        {sendingMsg ? "Ուղարկվում է..." : "Ուղարկել Treeo-ի անունից"}
                      </button>

                      <div style={{ fontSize: 11.5, color: C.emerald, fontWeight: 700, display: "flex", alignItems: "center", gap: 6 }}>
                        <CheckCircle2 size={14} />
                        <span>
                          {activeRecipientCount} հաշիվ • {activePhoneCount} հեռախոսահամար
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Audience Selector */}
                  {!isStaffPortal ? (
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 10 }}>
                      {[
                        {
                          key: "verified_customers" as const,
                          title: "Լիարժեք գրանցված հաճախորդներ",
                          desc: `${verifiedCustomerList.length} հաճախորդ • ${verifiedWithPhonesCount} հեռախոսահամար`,
                          accent: C.emerald,
                        },
                        {
                          key: "selected" as const,
                          title: "Ընտրել ցուցակից",
                          desc: `${selectedUserObjs.length} ընտրված (${selectedPhonesCount} համար)`,
                          accent: C.violet,
                        },
                        {
                          key: "all" as const,
                          title: "Բոլոր օգտատերերը",
                          desc: `${allUsers.length} հաշիվ • ${allWithPhonesCount} հեռախոսահամար`,
                          accent: C.sky,
                        },
                      ].map((opt) => {
                        const activeOpt = msgAudience === opt.key;
                        return (
                          <button
                            key={opt.key}
                            type="button"
                            onClick={() => setMsgAudience(opt.key)}
                            style={{
                              textAlign: "left",
                              padding: "12px 14px",
                              borderRadius: 12,
                              background: activeOpt ? "rgba(255,255,255,0.06)" : C.surface,
                              border: activeOpt ? `1px solid ${opt.accent}` : `1px solid ${C.border}`,
                              cursor: "pointer",
                              display: "flex",
                              flexDirection: "column",
                              gap: 4,
                            }}
                          >
                            <span style={{ fontSize: 12.5, fontWeight: 800, color: activeOpt ? opt.accent : C.text }}>
                              {opt.title}
                            </span>
                            <span style={{ fontSize: 11, color: C.muted }}>{opt.desc}</span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                      <button type="button" onClick={() => setMsgAudience("selected")} style={{
                        padding: "8px 14px", borderRadius: 10, cursor: "pointer", fontSize: 12, fontWeight: 700,
                        border: `1px solid ${msgAudience === "selected" ? C.violet : C.border}`,
                        background: msgAudience === "selected" ? "rgba(167,139,250,0.16)" : C.surface,
                        color: msgAudience === "selected" ? C.violet : C.text,
                      }}>
                        Ընտրվածներ ({selectedMsgUsers.length})
                      </button>
                      <button type="button" onClick={() => setMsgAudience("all")} style={{
                        padding: "8px 14px", borderRadius: 10, cursor: "pointer", fontSize: 12, fontWeight: 700,
                        border: `1px solid ${msgAudience === "all" ? C.emerald : C.border}`,
                        background: msgAudience === "all" ? "rgba(16,185,129,0.16)" : C.surface,
                        color: msgAudience === "all" ? C.emerald : C.text,
                      }}>
                        Բոլոր օգտատերերը
                      </button>
                    </div>
                  )}

                  {/* Category + Channels Row */}
                  <div style={{
                    display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between",
                    gap: 12, padding: "12px 14px", borderRadius: 12,
                    background: C.surface, border: `1px solid ${C.border}`
                  }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                      <span style={{ fontSize: 11, fontWeight: 700, color: C.muted, marginRight: 4 }}>Տեսակը՝</span>
                      {[
                        { key: "offer" as const, label: "Առաջարկ" },
                        { key: "news" as const, label: "Նորություն" },
                        { key: "system" as const, label: "Ծանուցում" },
                      ].map((cat) => (
                        <button
                          key={cat.key}
                          type="button"
                          onClick={() => setMsgCategory(cat.key)}
                          style={{
                            padding: "5px 12px", borderRadius: 8, border: "none", cursor: "pointer",
                            fontSize: 12, fontWeight: 700,
                            background: msgCategory === cat.key ? "rgba(16,185,129,0.2)" : "rgba(255,255,255,0.04)",
                            color: msgCategory === cat.key ? C.emerald : C.muted,
                          }}
                        >
                          {cat.label}
                        </button>
                      ))}
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap", fontSize: 12 }}>
                      <label style={{ display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer", color: C.text, fontWeight: 600 }}>
                        <input
                          type="checkbox"
                          checked={msgSendInApp}
                          onChange={(e) => setMsgSendInApp(e.target.checked)}
                          style={{ accentColor: "#10b981" }}
                        />
                        <span>Կայքի հաշիվ (Inbox)</span>
                      </label>
                      <label style={{ display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer", color: C.text, fontWeight: 600 }}>
                        <input
                          type="checkbox"
                          checked={msgSendSms}
                          onChange={(e) => setMsgSendSms(e.target.checked)}
                          style={{ accentColor: "#10b981" }}
                        />
                        <span>SMS հեռախոսահամարին (Treeo)</span>
                      </label>
                      <label style={{ display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer", color: C.muted, fontWeight: 600 }}>
                        <input
                          type="checkbox"
                          checked={msgSendEmail}
                          onChange={(e) => setMsgSendEmail(e.target.checked)}
                          style={{ accentColor: "#10b981" }}
                        />
                        <span>Նաև էլ․ փոստին</span>
                      </label>
                    </div>
                  </div>

                  {msgError && <div style={{ background: C.redDim, color: C.red, padding: "10px 14px", borderRadius: 10, fontSize: 13, border: `1px solid ${C.red}` }}>{msgError}</div>}
                  {msgSuccess && <div style={{ background: C.greenDim, color: C.green, padding: "10px 14px", borderRadius: 10, fontSize: 13, border: `1px solid ${C.green}` }}>{msgSuccess}</div>}

                  <div style={{ display: "grid", gridTemplateColumns: "1fr 2fr", gap: 16 }}>
                    <div>
                      <label style={{ display: "block", fontSize: 12, fontWeight: 700, color: C.muted, marginBottom: 6 }}>Վերնագիր *</label>
                      <input
                        type="text"
                        required
                        value={msgTitle}
                        onChange={e => setMsgTitle(e.target.value)}
                        style={{ width: "100%", background: C.surface, border: `1px solid ${C.border}`, borderRadius: 10, padding: "11px 14px", color: C.text, fontSize: 13.5, boxSizing: "border-box" }}
                        placeholder="օր. Նոր հատուկ առաջարկներ Treeo-ում"
                      />
                    </div>
                    <div>
                      <label style={{ display: "block", fontSize: 12, fontWeight: 700, color: C.muted, marginBottom: 6 }}>Հաղորդագրության տեքստ *</label>
                      <textarea
                        rows={2}
                        required
                        value={msgContent}
                        onChange={e => setMsgContent(e.target.value)}
                        style={{ width: "100%", background: C.surface, border: `1px solid ${C.border}`, borderRadius: 10, padding: "11px 14px", color: C.text, fontSize: 13.5, resize: "vertical", boxSizing: "border-box" }}
                        placeholder="Գրեք նորության կամ առաջարկի մանրամասները..."
                      />
                    </div>
                  </div>

                  {msgSendSms && (
                    <div style={{
                      padding: "10px 14px", borderRadius: 10,
                      background: "rgba(16,185,129,0.08)", border: "1px solid rgba(16,185,129,0.22)",
                      fontSize: 12, color: C.muted, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap"
                    }}>
                      <div>
                        <span style={{ fontWeight: 800, color: C.emerald, marginRight: 8 }}>SMS Նախադիտում:</span>
                        <span style={{ color: C.text }}>{smsPreviewText}</span>
                      </div>
                      <span style={{ fontSize: 11, color: C.muted }}>
                        Կուղարկվի {activePhoneCount} համարին
                      </span>
                    </div>
                  )}
                </form>

                {/* Users Filter Strip for Selection / Inspection */}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, marginBottom: 16 }}>
                  <div style={{ display: "flex", background: "rgba(255,255,255,0.05)", borderRadius: 10, padding: 4, gap: 4, flexWrap: "wrap" }}>
                    {[
                      { key: "verified_customers" as const, label: `Լիարժեք հաճախորդներ (${verifiedCustomerList.length})` },
                      { key: "with_phone" as const, label: `Հեռախոսահամարով (${allWithPhonesCount})` },
                      { key: "all" as const, label: `Բոլորը (${allUsers.length})` },
                    ].map((flt) => (
                      <button
                        key={flt.key}
                        type="button"
                        onClick={() => setMsgUserFilter(flt.key)}
                        style={{
                          padding: "6px 12px", borderRadius: 8, border: "none", cursor: "pointer",
                          fontSize: 12, fontWeight: 700,
                          background: msgUserFilter === flt.key ? "rgba(167,139,250,0.22)" : "transparent",
                          color: msgUserFilter === flt.key ? C.violet : C.muted,
                        }}
                      >
                        {flt.label}
                      </button>
                    ))}
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                    <input
                      type="text"
                      value={msgSearchQuery}
                      onChange={(e) => setMsgSearchQuery(e.target.value)}
                      placeholder="Փնտրել անունով, էլ. փոստով կամ հեռախոսով..."
                      style={{
                        background: C.card, border: `1px solid ${C.border}`, borderRadius: 10,
                        padding: "8px 12px", fontSize: 12.5, color: C.text, outline: "none", minWidth: 240,
                      }}
                    />
                    {msgAudience === "selected" && selectedMsgUsers.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedMsgUsers([])}
                        style={{
                          padding: "7px 12px", borderRadius: 10, background: "none",
                          border: `1px solid ${C.border}`, color: C.muted, fontSize: 11.5, fontWeight: 700, cursor: "pointer",
                        }}
                      >
                        Մաքրել ընտրությունը
                      </button>
                    )}
                  </div>
                </div>

                {/* Users List */}
                {displayedMsgUsers.length === 0 ? emptyState(Users, "Համապատասխան օգտատերեր չկան") : (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(310px, 1fr))", gap: 14 }}>
                    {displayedMsgUsers.map(u => {
                      const isAutoIncluded =
                        msgAudience === "all" ||
                        (msgAudience === "verified_customers" && matchesUserFilter(u, "verified_customers"));
                      const isSelected = isAutoIncluded || selectedMsgUsers.includes(u._id);
                      const Icon = u.role === "admin" ? Crown : u.role === "business_owner" ? Briefcase : u.role === "staff" ? UserCog : UserCircle2;
                      const badgeColor = u.role === "admin" ? C.violet : u.role === "business_owner" ? C.sky : u.role === "staff" ? C.emerald : C.green;
                      const badgeBg = u.role === "admin" ? C.violetDim : u.role === "business_owner" ? "rgba(56,189,248,0.12)" : "rgba(16,185,129,0.14)";

                      return (
                        <div key={u._id}
                          onClick={() => {
                            if (msgAudience !== "selected") {
                              setMsgAudience("selected");
                              setSelectedMsgUsers([u._id]);
                            } else {
                              toggleMsgUser(u._id);
                            }
                          }}
                          style={{
                            background: isSelected ? "rgba(16, 185, 129, 0.08)" : C.surface,
                            borderRadius: 16, padding: "14px 18px",
                            border: `1px solid ${isSelected ? C.emerald : C.border}`, display: "flex",
                            alignItems: "center", gap: 14,
                            cursor: "pointer",
                            transition: "all 0.16s ease",
                          }}>
                          <div style={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
                            {isSelected ? <CheckSquare size={19} color={C.emerald} /> : <Square size={19} color={C.muted} />}
                          </div>

                          <div style={{ flex: 1, display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
                            <div style={{
                              width: 38, height: 38, borderRadius: 10,
                              background: isSelected ? "rgba(16,185,129,0.16)" : "rgba(255,255,255,0.06)",
                              display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
                            }}>
                              <Icon size={17} color={isSelected ? C.emerald : C.muted} />
                            </div>
                            <div style={{ overflow: "hidden", minWidth: 0, flex: 1 }}>
                              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                <span style={{ fontWeight: 700, fontSize: 13.5, color: C.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                                  {u.name}
                                </span>
                              </div>
                              <p style={{ fontSize: 11.5, color: u.phone ? C.emerald : C.muted, margin: "2px 0 0", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", fontWeight: u.phone ? 600 : 400 }}>
                                {u.phone ? `📱 ${u.phone}` : (u.email || (u.username ? `@${u.username}` : "Հեռախոսահամար չկա"))}
                              </p>
                              <div style={{ marginTop: 5, display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                                <span style={{
                                  fontSize: 9.5, fontWeight: 800, padding: "2px 7px",
                                  borderRadius: 99, background: badgeBg, color: badgeColor,
                                  textTransform: "uppercase",
                                }}>
                                  {u.role === "user"
                                    ? (u.verified ? "Լիարժեք հաճախորդ" : "Չհաստատված")
                                    : u.role === "business_owner"
                                      ? "Գործընկեր"
                                      : u.role === "staff"
                                        ? "Աշխատակից"
                                        : "Ադմին"}
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
              );
            })()}

            {/* PROMO CODES */}
            {tab === "promocodes" && (
              <div>
                <div style={{
                  display: "flex", alignItems: "center", justifyContent: "space-between",
                  flexWrap: "wrap", gap: 12, marginBottom: 20
                }}>
                  <div>
                    <h2 style={{ fontSize: 18, fontWeight: 800, color: C.text, margin: 0 }}>Promo Codes</h2>
                    <p style={{ fontSize: 12, color: C.muted, marginTop: 4 }}>Generate and manage promotional discount codes for businesses.</p>
                  </div>
                  <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                    <div style={{
                      display: "flex", background: "rgba(255,255,255,0.05)",
                      borderRadius: 10, padding: 4, gap: 2
                    }}>
                      {(["active", "inactive", "all"] as const).map(m => (
                        <button key={m} onClick={() => setPromoSubTab(m)}
                          style={{
                            padding: "5px 14px", borderRadius: 7, border: "none",
                            cursor: "pointer", fontSize: 12, fontWeight: 700,
                            textTransform: "capitalize",
                            background: promoSubTab === m ? "rgba(255,255,255,0.1)" : "transparent",
                            color: promoSubTab === m ? C.text : C.muted,
                            transition: "all 0.15s"
                          }}>
                          {m}
                        </button>
                      ))}
                    </div>
                    {btnSm("Ստեղծել Պրոմո", () => {
                      setPromoError("");
                      setPromoSuccess("");
                      setCreatePromoModalOpen(true);
                    }, "#16a34a", C.greenDim, <Tag size={13} />)}
                  </div>
                </div>

                {promos.length === 0 ? emptyState(Tag, "Պրոմո կոդեր դեռ ստեղծված չեն") : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                    {promos
                      .filter(p => {
                        if (promoSubTab === "active") return p.isActive;
                        if (promoSubTab === "inactive") return !p.isActive;
                        return true;
                      })
                      .map(p => {
                        const isExpired = p.expiryDate && new Date(p.expiryDate) < new Date();
                        const isLimitReached = p.maxUses && p.usesCount >= p.maxUses;
                        const statusText = !p.isActive ? "Inactive" : isExpired ? "Expired" : isLimitReached ? "Used Up" : "Active";
                        const statusColor = statusText === "Active" ? C.green : statusText === "Inactive" ? C.muted : C.red;
                        const statusBg = statusText === "Active" ? C.greenDim : statusText === "Inactive" ? "rgba(255,255,255,0.06)" : C.redDim;

                        return (
                          <div key={p._id} style={{
                            background: C.card, borderRadius: 16, padding: 20,
                            border: `1px solid ${C.border}`, display: "flex",
                            justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap"
                          }}>
                            <div>
                              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                                <span style={{ fontSize: 16, fontWeight: 900, color: C.text, letterSpacing: "0.5px" }}>
                                  {p.code}
                                </span>
                                <span style={{
                                  fontSize: 10, fontWeight: 800, padding: "2px 8px", borderRadius: 99,
                                  background: statusBg, color: statusColor, textTransform: "uppercase"
                                }}>
                                  {statusText}
                                </span>
                                <span style={{
                                  fontSize: 11, color: C.violet, background: C.violetDim,
                                  padding: "2px 8px", borderRadius: 99, textTransform: "capitalize"
                                }}>
                                  Target: {p.plan} Plan
                                </span>
                              </div>
                              <div style={{ display: "flex", gap: 16, marginTop: 8, flexWrap: "wrap", fontSize: 12 }}>
                                <span style={{ color: C.text }}>
                                  <strong>Benefit: </strong>
                                  {p.discountType === 'free' ? '100% Free' : p.discountType === 'percent' ? `${p.discountValue}% Off` : `֏${p.discountValue.toLocaleString()} Off`}
                                </span>
                                <span style={{ color: C.muted }}>•</span>
                                <span style={{ color: C.text }}>
                                  <strong>Duration: </strong>
                                  {p.durationUnit === 'permanent' ? 'Lifetime' : `${p.durationValue} ${p.durationUnit}`}
                                </span>
                                <span style={{ color: C.muted }}>•</span>
                                <span style={{ color: C.text }}>
                                  <strong>Redemptions: </strong>
                                  {p.usesCount} {p.maxUses ? `/ ${p.maxUses}` : '(Unlimited)'}
                                </span>
                              </div>
                              {(p.startDate || p.expiryDate || (p.restrictedToBusinesses && p.restrictedToBusinesses.length > 0)) && (
                                <div style={{ display: "flex", gap: 12, marginTop: 6, flexWrap: "wrap", fontSize: 11, color: C.faint }}>
                                  {(p.startDate || p.expiryDate) && (
                                    <span>
                                      Validity: {p.startDate ? new Date(p.startDate).toLocaleDateString() : '—'} &rarr; {p.expiryDate ? new Date(p.expiryDate).toLocaleDateString() : '—'}
                                    </span>
                                  )}
                                  {p.restrictedToBusinesses && p.restrictedToBusinesses.length > 0 && (
                                    <span>
                                      • Restricted to: {p.restrictedToBusinesses.map(b => b.name).join(', ')}
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                            <div style={{ display: "flex", gap: 8 }}>
                              {btnSm(p.isActive ? "Անջատել" : "Ակտիվացնել", () => handleTogglePromo(p._id), p.isActive ? "#b45309" : "#16a34a", p.isActive ? C.amberDim : C.greenDim)}
                              {!isStaffPortal && btnSm("Ջնջել", () => handleDeletePromo(p._id), "#dc2626", C.redDim, <Trash2 size={13} />)}
                            </div>
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>
            )}

            {/* LIVE CHAT */}
            {tab === "livechat" && (
              <div style={{ animation: "fadeIn 0.3s ease" }}>
                <AdminLiveChat authHeaders={authHeaders} />
              </div>
            )}

            {/* HERO MEDIA (IMAGES & VIDEOS) */}
            {tab === "heroimages" && (
              <div>
                {sectionHead("Հերո Բաժնի Մեդիա (Նկարներ և Վիդեոներ)", "Կառավարեք գլխավոր էջի ֆոնի նկարներն ու բարձրորակ վիդեոները․ վիդեոները վերբեռնվում են օրիգինալ որակով՝ առանց սեղմման:")}

                {/* ── LIVE PREVIEW PANEL ── */}
                <div style={{
                  background: C.card, borderRadius: 16, border: `1px solid ${C.border}`,
                  marginBottom: 24, overflow: "hidden"
                }}>
                  {/* Header row */}
                  <div style={{
                    padding: "14px 20px", borderBottom: `1px solid ${C.border}`,
                    display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12
                  }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <div style={{
                        width: 8, height: 8, borderRadius: "50%",
                        background: "#10b981",
                        boxShadow: "0 0 6px #10b981",
                        animation: "pulse 2s ease-in-out infinite"
                      }} />
                      <span style={{ fontSize: 13, fontWeight: 700, color: C.text }}>Currently Active on Homepage</span>
                      {liveSlides.length > 0 && (
                        <span style={{
                          fontSize: 11, fontWeight: 700,
                          background: liveSlides[0]?.source === "admin"
                            ? "rgba(124,58,237,0.25)" : liveSlides[0]?.source === "business"
                              ? "rgba(16,185,129,0.18)" : "rgba(255,255,255,0.07)",
                          color: liveSlides[0]?.source === "admin"
                            ? C.violet : liveSlides[0]?.source === "business"
                              ? "#10b981" : C.muted,
                          padding: "3px 9px", borderRadius: 99
                        }}>
                          {liveSlides[0]?.source === "admin" ? "Հատուկ Մեդիա" :
                            liveSlides[0]?.source === "business" ? "Պրեմիում Բիզնեսներ" : "Կանխ. Պատկերներ"}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => { setHeroShowLive(true); fetchLiveSlides(); }}
                      disabled={heroLoadingLive}
                      style={{
                        display: "flex", alignItems: "center", gap: 6,
                        padding: "7px 14px", borderRadius: 8, border: "none",
                        background: "rgba(167,139,250,0.15)", color: C.violet,
                        cursor: heroLoadingLive ? "wait" : "pointer",
                        fontSize: 12, fontWeight: 700
                      }}
                    >
                      {heroLoadingLive
                        ? <><RefreshCw size={13} style={{ animation: "spin 1s linear infinite" }} /> Loading…</>
                        : <><Eye size={13} /> {liveSlides.length > 0 ? "Թարմացնել" : "Ցուցադրել Կենդ. Սլայդ"}</>
                      }
                    </button>
                  </div>

                  {/* Slides grid */}
                  {!heroShowLive && liveSlides.length === 0 ? (
                    <div style={{ padding: "28px 20px", textAlign: "center" }}>
                      <Video size={32} style={{ color: "rgba(200,200,255,0.2)", marginBottom: 10 }} />
                      <p style={{ fontSize: 13, color: C.muted, margin: 0 }}>
                        Սեղմեք <strong style={{ color: C.violet }}>"Ցուցադրել Կենդ. Սլայդ"</strong>՝ գլխավոր էջում ակտիվ կոնտենտը դիտելու համար
                      </p>
                    </div>
                  ) : heroLoadingLive ? (
                    <div style={{ padding: 28, textAlign: "center" }}>
                      <RefreshCw size={24} style={{ color: C.violet, animation: "spin 1s linear infinite" }} />
                    </div>
                  ) : (
                    <div style={{ padding: 16 }}>
                      {/* Horizontal scroll thumbnail strip */}
                      <div style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))",
                        gap: 10
                      }}>
                        {liveSlides.map((slide, idx) => {
                          const slideIsVideo = isHeroVideoUrl(slide.src);
                          return (
                            <div key={idx} style={{
                              borderRadius: 12, overflow: "hidden", position: "relative",
                              background: "rgba(255,255,255,0.04)",
                              border: `1px solid ${C.border}`,
                              cursor: "default"
                            }}>
                              {/* Media Thumbnail */}
                              <div style={{ height: 90, overflow: "hidden", position: "relative", background: "#090d16" }}>
                                {slideIsVideo ? (
                                  <video
                                    src={slide.src}
                                    muted
                                    loop
                                    autoPlay
                                    playsInline
                                    preload="metadata"
                                    style={{ width: "100%", height: "100%", objectFit: "cover" }}
                                  />
                                ) : (
                                  <img
                                    src={slide.src}
                                    alt={slide.alt}
                                    style={{ width: "100%", height: "100%", objectFit: "cover" }}
                                    onError={e => { (e.currentTarget as HTMLImageElement).style.opacity = "0.3"; }}
                                  />
                                )}
                              </div>
                              {/* Label */}
                              <div style={{ padding: "8px 10px" }}>
                                <p style={{
                                  fontSize: 11, fontWeight: 600, color: C.text,
                                  margin: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap"
                                }} title={slide.alt}>
                                  {slide.alt}
                                </p>
                                <p style={{
                                  fontSize: 10, color: C.faint, margin: "2px 0 0",
                                  overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap"
                                }} title={slide.src}>
                                  {formatHeroMediaSource(slide.src)}
                                </p>
                              </div>
                              {/* Badge */}
                              <span style={{
                                position: "absolute", top: 6, left: 6,
                                fontSize: 9, fontWeight: 800,
                                background: slideIsVideo ? "rgba(16,185,129,0.88)" : "rgba(0,0,0,0.65)",
                                color: "#fff",
                                padding: "2px 6px", borderRadius: 99, backdropFilter: "blur(4px)"
                              }}>{slideIsVideo ? `#${idx + 1} VIDEO` : `#${idx + 1}`}</span>
                              {/* Action buttons */}
                              <div style={{
                                position: "absolute", top: 6, right: 6,
                                display: "flex", gap: 4
                              }}>
                                {/* Import into managed list */}
                                {!heroImages.includes(slide.src) && (
                                  <button
                                    type="button"
                                    title="Ավելացնել ցուցակին"
                                    onClick={() => setHeroImages(prev =>
                                      prev.includes(slide.src) ? prev : [...prev, slide.src]
                                    )}
                                    style={{
                                      background: "rgba(124,58,237,0.85)", border: "none",
                                      color: "#fff", borderRadius: 6, padding: "4px 7px",
                                      fontSize: 10, fontWeight: 700, cursor: "pointer",
                                      backdropFilter: "blur(4px)"
                                    }}
                                  >+ </button>
                                )}
                                {heroImages.includes(slide.src) && (
                                  <span style={{
                                    background: "rgba(16,185,129,0.85)", color: "#fff",
                                    borderRadius: 6, padding: "4px 7px",
                                    fontSize: 10, fontWeight: 700, backdropFilter: "blur(4px)"
                                  }}>✓ Added</span>
                                )}
                                {/* Remove from live slideshow */}
                                <button
                                  type="button"
                                  title="Հեռացնել հերո սլայդ"
                                  onClick={() => {
                                    const remaining = liveSlides
                                      .filter((_, i) => i !== idx)
                                      .map(s => s.src);
                                    setHeroImages(remaining);
                                    setLiveSlides(prev => prev.filter((_, i) => i !== idx));
                                  }}
                                  style={{
                                    background: "rgba(239,68,68,0.82)", border: "none",
                                    color: "#fff", borderRadius: 6, padding: "4px 7px",
                                    fontSize: 10, fontWeight: 700, cursor: "pointer",
                                    backdropFilter: "blur(4px)"
                                  }}
                                >✕</button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                      {liveSlides[0]?.source !== "admin" && (
                        <p style={{ fontSize: 11, color: C.faint, marginTop: 12, textAlign: "center" }}>
                          💡 <strong style={{ color: "#ef4444" }}>✕</strong> to remove a slide · <strong style={{ color: C.violet }}>+ </strong> to move it to Custom Media · then press <strong style={{ color: "#10b981" }}>Save</strong>
                        </p>
                      )}
                    </div>
                  )}

                  {/* ── Add video or image: lossless server uploader + URL input (always visible) ── */}
                  <div style={{
                    padding: "14px 16px 16px",
                    borderTop: `1px solid ${C.border}`,
                    background: "rgba(255,255,255,0.015)"
                  }}>
                    {/* Video & Image Quality Specs Guide */}
                    <div style={{
                      borderRadius: 12,
                      padding: "12px 14px",
                      marginBottom: 12,
                      background: "rgba(16,185,129,0.08)",
                      border: "1px solid rgba(16,185,129,0.22)",
                      fontSize: 12,
                      lineHeight: 1.55,
                      color: C.text
                    }}>
                      <div style={{ fontWeight: 700, color: "#10b981", marginBottom: 4, display: "flex", alignItems: "center", gap: 6 }}>
                        <Video size={14} /> Բարձր որակի վիդեոյի և նկարի խորհուրդ տրվող չափերը (Hero)
                      </div>
                      <div style={{ color: C.muted, fontSize: 11.5 }}>
                        • <strong>Լավագույն չափ (Հորիզոնական).</strong> <code style={{ color: "#fff" }}>1920×1080</code> (Full HD 16:9) կամ լայնէկրան <code style={{ color: "#fff" }}>1920×800</code> / <code style={{ color: "#fff" }}>2560×1080</code> (21:9)։ Մի տեղադրեք ուղղահայաց (9:16) հեռախոսային վիդեոներ։<br />
                        • <strong>Կադրավորում.</strong> Hero բանների բարձրությունը 580px է ամբողջ էկրանի լայնությամբ (~2.5:1), ուստի գլխավոր տեսարանը պահեք կադրի կենտրոնում։<br />
                        • <strong>Ֆորմատ և կոդեկ.</strong> <code style={{ color: "#fff" }}>.mp4</code> (H.264 / Fast Start) կամ <code style={{ color: "#fff" }}>.webm</code> (VP9), 24–30 fps, bitrate 6–12 Mbps, 6–15 վայրկյան (մինչև 100 MB, իդեալականը՝ 8–20 MB)։ Վիդեոն պահվում է առանց սեղմման։
                      </div>
                    </div>

                    {/* Primary: device file picker for videos & images */}
                    <label style={{
                      display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                      padding: "12px 0", borderRadius: 10, cursor: heroUploading ? "wait" : "pointer",
                      background: "linear-gradient(135deg,rgba(124,58,237,0.25),rgba(16,185,129,0.18))",
                      border: `1px dashed rgba(167,139,250,0.45)`,
                      color: C.violet, fontWeight: 700, fontSize: 13,
                      transition: "all 0.15s", marginBottom: 8
                    }}>
                      <input
                        type="file"
                        accept="image/*,video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov,.m4v"
                        multiple
                        disabled={heroUploading}
                        style={{ display: "none" }}
                        onChange={async e => {
                          const files = Array.from(e.target.files || []);
                          e.target.value = "";
                          if (files.length === 0) return;

                          setHeroUploadError("");
                          setHeroUploadMsg("");

                          const videoFiles = files.filter(
                            f => f.type.startsWith("video/") || isHeroVideoUrl(f.name)
                          );
                          const imageFiles = files.filter(
                            f => !f.type.startsWith("video/") && !isHeroVideoUrl(f.name)
                          );

                          // Upload videos & any oversized high-res images directly via multer (zero compression loss)
                          if (videoFiles.length > 0) {
                            setHeroUploading(true);
                            setHeroUploadProgress(0);
                            try {
                              const formData = new FormData();
                              for (const vf of videoFiles) {
                                formData.append("media", vf);
                              }
                              const uploadRes = await api.post("/admin/hero-media/upload", formData, {
                                headers: { ...authHeaders() },
                                onUploadProgress: (progressEvt) => {
                                  if (progressEvt.total) {
                                    setHeroUploadProgress(
                                      Math.min(100, Math.round((progressEvt.loaded / progressEvt.total) * 100))
                                    );
                                  }
                                },
                              });
                              if (uploadRes.data?.success && Array.isArray(uploadRes.data.data)) {
                                const newUrls = uploadRes.data.data.map((d: any) => d.url).filter(Boolean);
                                setHeroImages(prev => [...prev, ...newUrls].slice(0, 12));
                                setHeroUploadMsg(
                                  `${newUrls.length} վիդեո վերբեռնվեց օրիգինալ որակով։ Սեղմեք ներքևի Save կոճակը՝ գլխավոր էջում պահպանելու համար։`
                                );
                              }
                            } catch (uploadErr: any) {
                              setHeroUploadError(
                                uploadErr?.response?.data?.message || uploadErr?.message || "Video upload failed"
                              );
                            } finally {
                              setHeroUploading(false);
                              setHeroUploadProgress(0);
                            }
                          }

                          for (const imgFile of imageFiles) {
                            const compressed = await compressImageFile(imgFile);
                            if (compressed) {
                              setHeroImages(prev => [...prev, compressed].slice(0, 12));
                            }
                          }
                        }}
                      />
                      {heroUploading ? (
                        <>
                          <RefreshCw size={15} style={{ animation: "spin 1s linear infinite" }} />
                          Վերբեռնվում է ({heroUploadProgress}%)…
                        </>
                      ) : (
                        <>
                          <Video size={15} />
                          <ImageIcon size={15} />
                          Ընտրել Վիդեո (.mp4/.webm/.mov) կամ Նկար սարքից
                        </>
                      )}
                    </label>

                    {heroUploadMsg && (
                      <p style={{ fontSize: 12, color: "#10b981", fontWeight: 600, margin: "6px 0 8px" }}>
                        ✓ {heroUploadMsg}
                      </p>
                    )}
                    {heroUploadError && (
                      <p style={{ fontSize: 12, color: C.red, fontWeight: 600, margin: "6px 0 8px" }}>
                        ✕ {heroUploadError}
                      </p>
                    )}

                    {/* Secondary: paste image or video URL */}
                    <div style={{ display: "flex", gap: 8 }}>
                      <input
                        type="text"
                        value={heroImgInput}
                        onChange={e => setHeroImgInput(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === "Enter" && heroImgInput.trim()) {
                            setHeroImages(prev => [...prev, heroImgInput.trim()].slice(0, 12));
                            setHeroImgInput("");
                          }
                        }}
                        placeholder="…կամ տեղադրեք նկարի / .mp4 / .webm վիդեոյի URL հղում"
                        style={{
                          flex: 1, background: C.surface, border: `1px solid ${C.border}`,
                          borderRadius: 10, padding: "8px 14px", fontSize: 12, color: C.text, outline: "none"
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (heroImgInput.trim()) {
                            setHeroImages(prev => [...prev, heroImgInput.trim()].slice(0, 12));
                            setHeroImgInput("");
                          }
                        }}
                        style={{
                          display: "flex", alignItems: "center", gap: 5,
                          padding: "8px 14px", borderRadius: 10, border: "none",
                          background: "rgba(167,139,250,0.18)", color: C.violet,
                          cursor: "pointer", fontSize: 12, fontWeight: 700, whiteSpace: "nowrap"
                        }}
                      >
                        <PlusCircle size={13} /> Add URL
                      </button>
                    </div>
                  </div>
                </div>

                {/* ── CUSTOM HERO MEDIA EDITOR ── */}
                <div style={{
                  background: C.card, borderRadius: 16, border: `1px solid ${C.border}`,
                  marginBottom: 24, overflow: "hidden"
                }}>
                  <div style={{
                    padding: "14px 20px", borderBottom: `1px solid ${C.border}`,
                    display: "flex", alignItems: "center", gap: 10
                  }}>
                    <Video size={15} color="#10b981" />
                    <span style={{ fontSize: 13, fontWeight: 700, color: C.text }}>Հերո Սլայդերի Կոնտենտ (Նկար և Վիդեո)</span>
                    {heroImages.length > 0 && (
                      <span style={{
                        fontSize: 11, fontWeight: 700,
                        background: "rgba(124,58,237,0.25)", color: C.violet,
                        padding: "2px 8px", borderRadius: 99
                      }}>{heroImages.length} / 12</span>
                    )}
                    <span style={{ flex: 1 }} />
                    {heroImages.length > 0 && (
                      <button
                        type="button"
                        onClick={() => { if (confirm("Մաքրել բոլոր հերո նկարներն ու վիդեոները")) setHeroImages([]); }}
                        style={{
                          background: "rgba(239,68,68,0.1)", border: "none",
                          color: C.red, borderRadius: 7, padding: "5px 10px",
                          fontSize: 11, fontWeight: 700, cursor: "pointer"
                        }}
                      >Clear All</button>
                    )}
                  </div>

                  <div style={{ padding: 16 }}>
                    {/* Media list */}
                    {heroImages.length === 0 ? (
                      <div style={{
                        textAlign: "center", padding: "28px 16px",
                        borderRadius: 12, border: `1px dashed rgba(255,255,255,0.12)`
                      }}>
                        <Video size={28} style={{ color: "rgba(200,200,255,0.2)", marginBottom: 8 }} />
                        <p style={{ fontSize: 13, color: C.muted, margin: 0 }}>
                          Դեռ նկար կամ վիդեո ավելացված չէ — ընտրեք վերևից կամ տեղադրեք URL
                        </p>
                        <p style={{ fontSize: 11, color: C.faint, marginTop: 4 }}>
                          Երբ ցուցակը դատարկ է, գլխավոր էջը ցուցադրում է Պրեմիում բիզնեսների լուսանկարները
                        </p>
                      </div>
                    ) : (
                      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                        {heroImages.map((url, idx) => {
                          const itemIsVideo = isHeroVideoUrl(url);
                          return (
                            <div key={idx} style={{
                              background: C.surface, borderRadius: 12, padding: "10px 14px",
                              border: `1px solid ${C.border}`, display: "flex", alignItems: "center", gap: 12
                            }}>
                              {/* Index */}
                              <span style={{
                                fontSize: 10, fontWeight: 800,
                                color: itemIsVideo ? "#10b981" : C.muted,
                                background: itemIsVideo ? "rgba(16,185,129,0.14)" : "rgba(255,255,255,0.06)",
                                borderRadius: 5,
                                padding: "2px 7px", flexShrink: 0
                              }}>{itemIsVideo ? `#${idx + 1} VIDEO` : `#${idx + 1}`}</span>

                              {/* Thumbnail */}
                              <div style={{
                                width: 72, height: 42, borderRadius: 7, overflow: "hidden",
                                background: "rgba(255,255,255,0.05)", flexShrink: 0
                              }}>
                                {itemIsVideo ? (
                                  <video
                                    src={url}
                                    muted
                                    loop
                                    autoPlay
                                    playsInline
                                    preload="metadata"
                                    style={{ width: "100%", height: "100%", objectFit: "cover" }}
                                  />
                                ) : (
                                  <img
                                    src={url}
                                    alt={`Slide ${idx + 1}`}
                                    style={{ width: "100%", height: "100%", objectFit: "cover" }}
                                    onError={e => { (e.currentTarget as HTMLImageElement).style.opacity = "0.3"; }}
                                  />
                                )}
                              </div>

                              {/* URL text */}
                              <span style={{
                                fontSize: 12, color: C.muted, flex: 1,
                                overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap"
                              }} title={url}>{formatHeroMediaSource(url)} · {url}</span>

                              {/* Reorder */}
                              <div style={{ display: "flex", gap: 3, flexShrink: 0 }}>
                                <button type="button" disabled={idx === 0}
                                  onClick={() => {
                                    const a = [...heroImages];
                                    [a[idx - 1], a[idx]] = [a[idx], a[idx - 1]];
                                    setHeroImages(a);
                                  }}
                                  style={{
                                    background: "rgba(255,255,255,0.05)", border: "none",
                                    color: idx === 0 ? "rgba(220,220,255,0.15)" : C.muted,
                                    padding: "4px 7px", borderRadius: 6,
                                    cursor: idx === 0 ? "default" : "pointer", fontSize: 11, fontWeight: 800
                                  }}>↑</button>
                                <button type="button" disabled={idx === heroImages.length - 1}
                                  onClick={() => {
                                    const a = [...heroImages];
                                    [a[idx + 1], a[idx]] = [a[idx], a[idx + 1]];
                                    setHeroImages(a);
                                  }}
                                  style={{
                                    background: "rgba(255,255,255,0.05)", border: "none",
                                    color: idx === heroImages.length - 1 ? "rgba(220,220,255,0.15)" : C.muted,
                                    padding: "4px 7px", borderRadius: 6,
                                    cursor: idx === heroImages.length - 1 ? "default" : "pointer", fontSize: 11, fontWeight: 800
                                  }}>↓</button>
                              </div>

                              {/* Delete */}
                              {iconBtn(
                                () => setHeroImages(prev => prev.filter((_, i) => i !== idx)),
                                <Trash2 size={13} />, C.red, C.redDim, "Հեռացնել"
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {/* Save / success */}
                {heroSaveMsg && (
                  <div style={{
                    background: "rgba(16,185,129,0.12)", border: "1px solid rgba(16,185,129,0.3)",
                    borderRadius: 10, padding: "10px 16px", marginBottom: 14,
                    color: "#10b981", fontSize: 13, fontWeight: 600
                  }}>
                    ✓ {heroSaveMsg}
                  </div>
                )}
                <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                  <button
                    type="button"
                    disabled={heroSaving || heroUploading}
                    onClick={async () => {
                      setHeroSaving(true);
                      setHeroSaveMsg("");
                      try {
                        const res = await api.put(
                          "/admin/hero-images",
                          { images: heroImages },
                          { headers: authHeaders() }
                        );
                        if (res.data?.success) {
                          setHeroSaveMsg("Պահպանված է: Թարմացրեք գլխավոր էջը նոր մեդիան տեսնելու համար: / Saved successfully!");
                          setHeroUploadMsg("");
                          setTimeout(() => setHeroSaveMsg(""), 6000);
                          fetchLiveSlides();
                        }
                      } catch (err: any) {
                        console.error("Hero save error:", err);
                        alert(err.response?.data?.message || err.message || "Failed to save hero media");
                      } finally {
                        setHeroSaving(false);
                      }
                    }}
                    style={{
                      display: "flex", alignItems: "center", gap: 8,
                      padding: "12px 28px", borderRadius: 12, border: "none",
                      background: heroSaving || heroUploading ? "rgba(167,139,250,0.15)" : "linear-gradient(135deg,#7c3aed,#4f46e5)",
                      color: "#fff", fontSize: 14, fontWeight: 700,
                      cursor: heroSaving || heroUploading ? "not-allowed" : "pointer",
                      boxShadow: heroSaving || heroUploading ? "none" : "0 4px 20px rgba(124,58,237,0.4)",
                      transition: "all 0.2s"
                    }}
                  >
                    {heroSaving ? <RefreshCw size={15} style={{ animation: "spin 1s linear infinite" }} /> : <Video size={15} />}
                    {heroSaving ? "Saving…" : heroImages.length === 0
                      ? "Save (clears custom — use defaults)"
                      : `Save ${heroImages.length} Slide${heroImages.length !== 1 ? "s" : ""} to Homepage`
                    }
                  </button>
                  {heroImages.length > 0 && (
                    <span style={{ fontSize: 11, color: C.faint }}>
                      These will override premium businesses & defaults
                    </span>
                  )}
                </div>
              </div>
            )}

            {tab === "slider" && (
              <div>
                {sectionHead("Պրեմիում Սլայդեր", "Կառավարեք, թե որ բիզնեսները ցուցադրվեն գլխավոր էջի լոգոների սլայդերում:")}

                <div style={{
                  background: C.card, borderRadius: 16, border: `1px solid ${C.border}`,
                  marginBottom: 24, padding: "20px"
                }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
                    <h3 style={{ margin: 0, fontSize: 16, color: C.text }}>Ակտիվ Բիզնեսներ Սլայդերում</h3>
                    <button
                      type="button"
                      onClick={() => setSliderModalOpen(true)}
                      style={{
                        display: "flex", alignItems: "center", gap: 6,
                        padding: "8px 16px", borderRadius: 8, border: "none",
                        background: "linear-gradient(135deg,#10b981,#059669)", color: "#fff",
                        fontWeight: 700, fontSize: 13, cursor: "pointer"
                      }}
                    ><PlusCircle size={15} /> Ավելացնել Բիզնես Սլայդերում</button>
                  </div>

                  {(() => {
                    const activeSliderBusinesses = businesses
                      .filter(b => b.premiumSlider?.active && (!b.premiumSlider.expiresAt || new Date(b.premiumSlider.expiresAt) > new Date()))
                      .sort((a, b) => (a.premiumSlider?.order || 0) - (b.premiumSlider?.order || 0));

                    if (activeSliderBusinesses.length === 0) {
                      return (
                        <div style={{ textAlign: "center", padding: "30px 16px", borderRadius: 12, border: `1px dashed ${C.border}` }}>
                          <Star size={32} style={{ color: C.muted, opacity: 0.5, marginBottom: 10 }} />
                          <p style={{ margin: 0, color: C.text, fontSize: 14 }}>Այս պահին սլայդերում ակտիվ բիզնեսներ չկան</p>
                        </div>
                      );
                    }

                    return (
                      <div>
                        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                          {activeSliderBusinesses.map((b, idx) => (
                            <div
                              key={b._id}
                              draggable
                              onDragStart={(e) => {
                                e.dataTransfer.effectAllowed = "move";
                                setSliderDraggedId(b._id);
                              }}
                              onDragEnter={(e) => { e.preventDefault(); setSliderDragOverId(b._id); }}
                              onDragOver={(e) => e.preventDefault()}
                              onDragEnd={() => { setSliderDraggedId(null); setSliderDragOverId(null); }}
                              onDrop={(e) => {
                                e.preventDefault();
                                if (!sliderDraggedId || sliderDraggedId === b._id) {
                                  setSliderDraggedId(null); setSliderDragOverId(null);
                                  return;
                                }
                                const draggedIdx = activeSliderBusinesses.findIndex(x => x._id === sliderDraggedId);
                                const dropIdx = activeSliderBusinesses.findIndex(x => x._id === b._id);
                                if (draggedIdx === -1 || dropIdx === -1) return;

                                const newList = [...activeSliderBusinesses];
                                const [draggedItem] = newList.splice(draggedIdx, 1);
                                newList.splice(dropIdx, 0, draggedItem);

                                const updatedList = newList.map((biz, i) => ({
                                  ...biz,
                                  premiumSlider: { ...biz.premiumSlider, active: true, order: i }
                                }));
                                setBusinesses(businesses.map(biz => {
                                  const found = updatedList.find(u => u._id === biz._id);
                                  return found ? found : biz;
                                }));
                                setSliderDraggedId(null);
                                setSliderDragOverId(null);
                              }}
                              style={{
                                background: C.surface, padding: "12px 16px", borderRadius: 10,
                                border: sliderDragOverId === b._id ? `2px dashed ${C.violet}` : `1px solid ${C.border}`,
                                display: "flex", alignItems: "center", gap: 12,
                                opacity: sliderDraggedId === b._id ? 0.5 : 1,
                                transition: "all 0.2s",
                                cursor: "grab"
                              }}>
                              {/* Drag handle */}
                              <div style={{ color: C.muted, display: "flex", alignItems: "center", marginRight: 4 }}>
                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="8" y1="6" x2="21" y2="6"></line><line x1="8" y1="12" x2="21" y2="12"></line><line x1="8" y1="18" x2="21" y2="18"></line><line x1="3" y1="6" x2="3.01" y2="6"></line><line x1="3" y1="12" x2="3.01" y2="12"></line><line x1="3" y1="18" x2="3.01" y2="18"></line></svg>
                              </div>

                              <div style={{ flex: 1 }}>
                                <div style={{ fontWeight: 600, color: C.text, fontSize: 14 }}>{b.name}</div>
                                <div style={{ fontSize: 12, color: C.muted }}>
                                  {b.premiumSlider?.expiresAt ? `Ակտիվ է մինչև ${new Date(b.premiumSlider.expiresAt).toLocaleDateString()}` : "Անժամկետ"}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={async () => {
                                  if (confirm("Հեռացնե՞լ սլայդերից:")) {
                                    try {
                                      const res = await api.put(`/admin/businesses/${b._id}/premium-slider`, { active: false }, { headers: authHeaders() });
                                      if (res.data?.success) {
                                        setBusinesses(businesses.map(biz => biz._id === b._id ? { ...biz, premiumSlider: res.data.data.premiumSlider } : biz));
                                      }
                                    } catch (err: any) { alert(err.message || "Error"); }
                                  }
                                }}
                                style={{
                                  background: "rgba(239,68,68,0.1)", border: "none", color: C.red,
                                  padding: "6px 12px", borderRadius: 6, fontWeight: 600, fontSize: 12, cursor: "pointer"
                                }}
                              >Հեռացնել</button>
                            </div>
                          ))}
                        </div>

                        <div style={{ marginTop: 16, display: "flex", justifyContent: "flex-end" }}>
                          <button
                            type="button"
                            disabled={sliderReordering}
                            onClick={async () => {
                              setSliderReordering(true);
                              try {
                                const orderedIds = activeSliderBusinesses.map(b => b._id);
                                const res = await api.put(`/admin/businesses/premium-slider/reorder`, { orderedIds }, { headers: authHeaders() });
                                if (res.data?.success) {
                                  setSliderToastState("visible");
                                  setTimeout(() => {
                                    setSliderToastState("hiding");
                                    setTimeout(() => setSliderToastState("hidden"), 300);
                                  }, 3000);
                                }
                              } catch (err: any) {
                                alert(err.message || "Error");
                              } finally {
                                setSliderReordering(false);
                              }
                            }}
                            style={{
                              background: "linear-gradient(135deg,#7c3aed,#4f46e5)", color: "#fff",
                              border: "none", padding: "10px 20px", borderRadius: 8, fontWeight: 700, fontSize: 13,
                              cursor: sliderReordering ? "not-allowed" : "pointer", opacity: sliderReordering ? 0.7 : 1
                            }}
                          >
                            {sliderReordering ? "Պահպանվում է..." : "Պահպանել Դիրքերը"}
                          </button>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>
            )}

            {tab === "featuredSlider" && (
              <div>
                {sectionHead("Առաջարկվող Բիզնեսներ", "Կառավարեք, թե որ բիզնեսները ցուցադրվեն գլխավոր էջի «Առաջարկվող Բիզնեսներ» հատվածում:")}

                <div style={{
                  background: C.card, borderRadius: 16, border: `1px solid ${C.border}`,
                  marginBottom: 24, padding: "20px"
                }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
                    <h3 style={{ margin: 0, fontSize: 16, color: C.text }}>Ակտիվ Բիզնեսներ</h3>
                    <button
                      type="button"
                      onClick={() => openFeaturedModalForBusiness()}
                      style={{
                        display: "flex", alignItems: "center", gap: 6,
                        padding: "8px 16px", borderRadius: 8, border: "none",
                        background: "linear-gradient(135deg,#10b981,#059669)", color: "#fff",
                        fontWeight: 700, fontSize: 13, cursor: "pointer"
                      }}
                    ><PlusCircle size={15} /> Ավելացնել Բիզնես</button>
                  </div>

                  {(() => {
                    const activeFeaturedBusinesses = businesses
                      .filter(b => b.featuredSlider?.active && (!b.featuredSlider.expiresAt || new Date(b.featuredSlider.expiresAt) > new Date()))
                      .sort((a, b) => (a.featuredSlider?.order || 0) - (b.featuredSlider?.order || 0));

                    if (activeFeaturedBusinesses.length === 0) {
                      return (
                        <div style={{ textAlign: "center", padding: "30px 16px", borderRadius: 12, border: `1px dashed ${C.border}` }}>
                          <Sparkles size={32} style={{ color: C.muted, opacity: 0.5, marginBottom: 10 }} />
                          <p style={{ margin: 0, color: C.text, fontSize: 14 }}>Այս պահին ակտիվ բիզնեսներ չկան</p>
                        </div>
                      );
                    }

                    return (
                      <div>
                        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                          {activeFeaturedBusinesses.map((b, idx) => (
                            <div
                              key={b._id}
                              draggable
                              onDragStart={(e) => {
                                e.dataTransfer.effectAllowed = "move";
                                setFeaturedDraggedId(b._id);
                              }}
                              onDragEnter={(e) => { e.preventDefault(); setFeaturedDragOverId(b._id); }}
                              onDragOver={(e) => e.preventDefault()}
                              onDragEnd={() => { setFeaturedDraggedId(null); setFeaturedDragOverId(null); }}
                              onDrop={(e) => {
                                e.preventDefault();
                                if (!featuredDraggedId || featuredDraggedId === b._id) {
                                  setFeaturedDraggedId(null); setFeaturedDragOverId(null);
                                  return;
                                }
                                const draggedIdx = activeFeaturedBusinesses.findIndex(x => x._id === featuredDraggedId);
                                const dropIdx = activeFeaturedBusinesses.findIndex(x => x._id === b._id);
                                if (draggedIdx === -1 || dropIdx === -1) return;

                                const newList = [...activeFeaturedBusinesses];
                                const [draggedItem] = newList.splice(draggedIdx, 1);
                                newList.splice(dropIdx, 0, draggedItem);

                                const updatedList = newList.map((biz, i) => ({
                                  ...biz,
                                  featuredSlider: { ...biz.featuredSlider, active: true, order: i }
                                }));
                                setBusinesses(businesses.map(biz => {
                                  const found = updatedList.find(u => u._id === biz._id);
                                  return found ? found : biz;
                                }));
                                setFeaturedDraggedId(null);
                                setFeaturedDragOverId(null);
                              }}
                              style={{
                                background: C.surface, padding: "12px 16px", borderRadius: 10,
                                border: featuredDragOverId === b._id ? `2px dashed ${C.violet}` : `1px solid ${C.border}`,
                                display: "flex", alignItems: "center", gap: 12,
                                opacity: featuredDraggedId === b._id ? 0.5 : 1,
                                transition: "all 0.2s",
                                cursor: "grab"
                              }}>
                              {/* Drag handle */}
                              <div style={{ color: C.muted, display: "flex", alignItems: "center", marginRight: 4 }}>
                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="8" y1="6" x2="21" y2="6"></line><line x1="8" y1="12" x2="21" y2="12"></line><line x1="8" y1="18" x2="21" y2="18"></line><line x1="3" y1="6" x2="3.01" y2="6"></line><line x1="3" y1="12" x2="3.01" y2="12"></line><line x1="3" y1="18" x2="3.01" y2="18"></line></svg>
                              </div>

                              <div style={{ flex: 1, minWidth: 160 }}>
                                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                                  <span style={{ fontWeight: 600, color: C.text, fontSize: 14 }}>{b.name}</span>
                                  {(() => {
                                    const badge = resolveFeaturedStatusDisplay(b.featuredSlider, "hy");
                                    return badge ? (
                                      <span style={{
                                        display: "inline-flex", alignItems: "center", gap: 5,
                                        padding: "2px 10px", borderRadius: 99,
                                        background: badge.bgColor, color: "#fff",
                                        fontSize: 11, fontWeight: 800,
                                        borderLeft: `4px solid ${badge.foldColor}`
                                      }}>
                                        {badge.label}
                                      </span>
                                    ) : (
                                      <span style={{
                                        padding: "2px 8px", borderRadius: 99,
                                        background: "rgba(255,255,255,0.06)", color: C.muted,
                                        fontSize: 11, fontWeight: 600
                                      }}>
                                        Առանց կարգավիճակի
                                      </span>
                                    );
                                  })()}
                                </div>
                                <div style={{ fontSize: 12, color: C.muted, marginTop: 3 }}>
                                  {b.featuredSlider?.expiresAt ? `Ակտիվ է մինչև ${new Date(b.featuredSlider.expiresAt).toLocaleDateString()}` : "Անժամկետ"}
                                </div>
                              </div>

                              {/* Quick inline status selector */}
                              <select
                                aria-label="Ընտրել կարգավիճակ"
                                disabled={featuredUpdatingId === b._id}
                                value={b.featuredSlider?.status || "none"}
                                onChange={async (e) => {
                                  const newKey = e.target.value;
                                  const preset = FEATURED_STATUS_PRESETS.find(p => p.key === newKey);
                                  setFeaturedUpdatingId(b._id);
                                  try {
                                    const res = await api.put(
                                      `/admin/businesses/${b._id}/featured-slider`,
                                      {
                                        active: true,
                                        status: newKey,
                                        statusLabel: preset ? "" : "",
                                        badgeColor: preset ? preset.bgColor : "",
                                        foldColor: preset ? preset.foldColor : "",
                                      },
                                      { headers: authHeaders() }
                                    );
                                    if (res.data?.success) {
                                      setBusinesses(businesses.map(biz => biz._id === b._id ? { ...biz, featuredSlider: res.data.data.featuredSlider } : biz));
                                      triggerFeaturedToast("Կարգավիճակը թարմացված է:");
                                    }
                                  } catch (err: any) { alert(err.message || "Error"); }
                                  finally { setFeaturedUpdatingId(null); }
                                }}
                                style={{
                                  padding: "6px 10px", borderRadius: 8,
                                  background: "rgba(0,0,0,0.25)", color: C.text,
                                  border: `1px solid ${C.border}`, fontSize: 12, fontWeight: 600,
                                  cursor: featuredUpdatingId === b._id ? "wait" : "pointer"
                                }}
                              >
                                <option value="none">Առանց կարգավիճակի</option>
                                {FEATURED_STATUS_PRESETS.map(p => (
                                  <option key={p.key} value={p.key}>{p.adminLabel}</option>
                                ))}
                                {b.featuredSlider?.status === "custom" && (
                                  <option value="custom">{b.featuredSlider.statusLabel || "Անհատական"}</option>
                                )}
                              </select>

                              <button
                                type="button"
                                onClick={() => openFeaturedModalForBusiness(b)}
                                style={{
                                  background: C.violetDim, border: "none", color: C.violet,
                                  padding: "6px 12px", borderRadius: 6, fontWeight: 600, fontSize: 12, cursor: "pointer"
                                }}
                              >Խմբագրել</button>

                              <button
                                type="button"
                                onClick={async () => {
                                  if (confirm("Հեռացնե՞լ:")) {
                                    try {
                                      const res = await api.put(`/admin/businesses/${b._id}/featured-slider`, { active: false }, { headers: authHeaders() });
                                      if (res.data?.success) {
                                        setBusinesses(businesses.map(biz => biz._id === b._id ? { ...biz, featuredSlider: res.data.data.featuredSlider } : biz));
                                        triggerFeaturedToast("Բիզնեսը հեռացված է առաջարկվողներից:");
                                      }
                                    } catch (err: any) { alert(err.message || "Error"); }
                                  }
                                }}
                                style={{
                                  background: "rgba(239,68,68,0.1)", border: "none", color: C.red,
                                  padding: "6px 12px", borderRadius: 6, fontWeight: 600, fontSize: 12, cursor: "pointer"
                                }}
                              >Հեռացնել</button>
                            </div>
                          ))}
                        </div>

                        <div style={{ marginTop: 16, display: "flex", justifyContent: "flex-end" }}>
                          <button
                            type="button"
                            disabled={featuredReordering}
                            onClick={async () => {
                              setFeaturedReordering(true);
                              try {
                                const orderedIds = activeFeaturedBusinesses.map(b => b._id);
                                const res = await api.put(`/admin/businesses/featured-slider/reorder`, { orderedIds }, { headers: authHeaders() });
                                if (res.data?.success) {
                                  triggerFeaturedToast("Դիրքերը պահպանված են!");
                                }
                              } catch (err: any) {
                                alert(err.message || "Error");
                              } finally {
                                setFeaturedReordering(false);
                              }
                            }}
                            style={{
                              background: "linear-gradient(135deg,#7c3aed,#4f46e5)", color: "#fff",
                              border: "none", padding: "10px 20px", borderRadius: 8, fontWeight: 700, fontSize: 13,
                              cursor: featuredReordering ? "not-allowed" : "pointer", opacity: featuredReordering ? 0.7 : 1
                            }}
                          >
                            {featuredReordering ? "Պահպանվում է..." : "Պահպանել Դիրքերը"}
                          </button>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>
            )}

            {tab === "adsmanager" && (
              <AdminAdsControlPanel
                businesses={businesses}
                onBusinessesChange={(next) => setBusinesses(next)}
                authHeaders={authHeaders}
                onReloadBusinesses={load}
              />
            )}

          </main>
        </div>
      </div >


      {/* ── GIFT SUBSCRIPTION MODAL ── */}
      {
        giftModalOpen && giftingBusiness && (
          <div style={{
            position: "fixed", top: 0, left: 0, right: 0, bottom: 0, zIndex: 100,
            background: "rgba(0,0,0,0.75)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20
          }}>
            <div style={{
              background: C.surface, border: `1px solid ${C.border}`, borderRadius: 20,
              width: "100%", maxWidth: 500, overflow: "hidden", boxShadow: "0 24px 64px rgba(0,0,0,0.6)"
            }}>

              {/* Modal Header */}
              <div style={{
                padding: "18px 24px", borderBottom: `1px solid ${C.border}`,
                display: "flex", alignItems: "center", justifyContent: "space-between"
              }}>
                <h3 style={{ fontSize: 16, fontWeight: 800, color: C.text, margin: 0 }}>Gift Subscription Plan</h3>
                <button onClick={() => { setGiftModalOpen(false); setGiftingBusiness(null); }}
                  style={{ background: "none", border: "none", color: C.muted, cursor: "pointer", padding: 4 }}>
                  <X size={18} />
                </button>
              </div>

              {/* Modal Body */}
              <form onSubmit={handleGiftSubscriptionSubmit} style={{ padding: 24, display: "flex", flexDirection: "column", gap: 16 }}>
                <div>
                  <p style={{ fontSize: 13, color: C.muted, margin: "0 0 4px" }}>Gifting subscription plan to:</p>
                  <p style={{ fontSize: 15, fontWeight: 700, color: C.violet, margin: 0 }}>{giftingBusiness.name} ({giftingBusiness.email})</p>
                </div>

                {/* Plan Selection */}
                <div>
                  <label style={{
                    display: "block", fontSize: 11, fontWeight: 700, color: C.muted,
                    textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 6
                  }}>Target Plan</label>
                  <select value={giftPlan} onChange={e => setGiftPlan(e.target.value as any)}
                    style={{
                      width: "100%", background: C.card, border: `1px solid ${C.border}`,
                      borderRadius: 10, padding: 10, fontSize: 13, color: C.text, outline: "none"
                    }}>
                    <option value="starter">Start Plan (Freemium)</option>
                    <option value="standard">Pro Plan (֏20,000 / mo)</option>
                    <option value="premium">Premium Plan (֏50,000 / mo)</option>
                  </select>
                </div>

                {/* Duration selection */}
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                  <div>
                    <label style={{
                      display: "block", fontSize: 11, fontWeight: 700, color: C.muted,
                      textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 6
                    }}>Duration</label>
                    <input type="number" min={1} disabled={giftDurationUnit === 'permanent'}
                      value={giftDurationUnit === 'permanent' ? '' : giftDurationValue}
                      onChange={e => setGiftDurationValue(Math.max(1, parseInt(e.target.value) || 1))}
                      style={{
                        width: "100%", background: C.card, border: `1px solid ${C.border}`,
                        borderRadius: 10, padding: 10, fontSize: 13, color: C.text, outline: "none", boxSizing: "border-box"
                      }} />
                  </div>
                  <div>
                    <label style={{
                      display: "block", fontSize: 11, fontWeight: 700, color: C.muted,
                      textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 6
                    }}>Unit</label>
                    <select value={giftDurationUnit} onChange={e => setGiftDurationUnit(e.target.value as any)}
                      style={{
                        width: "100%", background: C.card, border: `1px solid ${C.border}`,
                        borderRadius: 10, padding: 10, fontSize: 13, color: C.text, outline: "none"
                      }}>
                      <option value="days">Days</option>
                      <option value="months">Months</option>
                      <option value="permanent">Permanent (Lifetime)</option>
                    </select>
                  </div>
                </div>

                {/* Conflict Action Type */}
                {subscriptions.some(s => s.business?._id === giftingBusiness._id && s.plan !== 'starter' && s.status === 'active' && new Date(s.endDate) > new Date()) && (
                  <div style={{ background: C.amberDim, border: "1px solid rgba(252,211,77,0.25)", borderRadius: 12, padding: 14 }}>
                    <div style={{ display: "flex", gap: 8, alignItems: "flex-start", marginBottom: 10 }}>
                      <AlertOctagon size={16} color={C.amber} style={{ flexShrink: 0, marginTop: 1 }} />
                      <p style={{ fontSize: 12, color: C.amber, fontWeight: 600, margin: 0 }}>
                        This business already has an active paid subscription plan. Select action:
                      </p>
                    </div>
                    <div style={{ display: "flex", gap: 16 }}>
                      <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: C.text, cursor: "pointer" }}>
                        <input type="radio" name="conflictAction" value="overwrite"
                          checked={giftActionType === 'overwrite'} onChange={() => setGiftActionType('overwrite')} />
                        Overwrite (Replace current plan)
                      </label>
                      <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: C.text, cursor: "pointer" }}>
                        <input type="radio" name="conflictAction" value="extend"
                          checked={giftActionType === 'extend'} onChange={() => setGiftActionType('extend')} />
                        Extend (Add to end date)
                      </label>
                    </div>
                  </div>
                )}

                {/* Internal Comment */}
                <div>
                  <label style={{
                    display: "block", fontSize: 11, fontWeight: 700, color: C.muted,
                    textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 6
                  }}>Internal Comment / Reason</label>
                  <textarea rows={3} value={giftReason} onChange={e => setGiftReason(e.target.value)} required
                    placeholder="Partnership deal, compensation, etc. (min 5 chars)"
                    style={{
                      width: "100%", background: C.card, border: `1px solid ${C.border}`,
                      borderRadius: 10, padding: 10, fontSize: 12, color: C.text, outline: "none", resize: "none", boxSizing: "border-box"
                    }} />
                </div>

                {giftError && (
                  <div style={{ color: C.red, background: C.redDim, padding: 12, borderRadius: 10, fontSize: 12 }}>
                    {giftError}
                  </div>
                )}

                {/* Actions */}
                <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, borderTop: `1px solid ${C.border}`, paddingTop: 16, marginTop: 4 }}>
                  <button type="button" onClick={() => { setGiftModalOpen(false); setGiftingBusiness(null); }}
                    style={{
                      padding: "10px 16px", borderRadius: 10, background: "rgba(255,255,255,0.06)",
                      border: "none", color: C.text, cursor: "pointer", fontSize: 13, fontWeight: 600
                    }}>
                    Cancel
                  </button>
                  <button type="submit" disabled={giftingInProgress}
                    style={{
                      padding: "10px 18px", borderRadius: 10, background: "linear-gradient(90deg,#7c3aed,#4f46e5)",
                      border: "none", color: "#fff", cursor: giftingInProgress ? "not-allowed" : "pointer",
                      fontSize: 13, fontWeight: 700, opacity: giftingInProgress ? 0.7 : 1
                    }}>
                    {giftingInProgress ? "Նվիրվում..." : "Նվիրել Պլան"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )
      }

      {/* ── CREATE PROMO CODE MODAL ── */}
      {
        createPromoModalOpen && (
          <div style={{
            position: "fixed", top: 0, left: 0, right: 0, bottom: 0, zIndex: 100,
            background: "rgba(0,0,0,0.75)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20
          }}>
            <div style={{
              background: C.surface, border: `1px solid ${C.border}`, borderRadius: 20,
              width: "100%", maxWidth: 540, overflow: "hidden", maxHeight: "90vh", display: "flex", flexDirection: "column",
              boxShadow: "0 24px 64px rgba(0,0,0,0.6)"
            }}>

              {/* Modal Header */}
              <div style={{
                padding: "18px 24px", borderBottom: `1px solid ${C.border}`,
                display: "flex", alignItems: "center", justifyContent: "space-between"
              }}>
                <h3 style={{ fontSize: 16, fontWeight: 800, color: C.text, margin: 0 }}>Create Promo Code</h3>
                <button onClick={() => setCreatePromoModalOpen(false)}
                  style={{ background: "none", border: "none", color: C.muted, cursor: "pointer", padding: 4 }}>
                  <X size={18} />
                </button>
              </div>

              {/* Modal Body */}
              <form onSubmit={handleCreatePromoSubmit} style={{ padding: 24, overflowY: "auto", display: "flex", flexDirection: "column", gap: 14 }}>

                {/* Promo Code Code */}
                <div>
                  <label style={{
                    display: "block", fontSize: 11, fontWeight: 700, color: C.muted,
                    textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 6
                  }}>Promo Code</label>
                  <div style={{ display: "flex", gap: 10 }}>
                    <input type="text" placeholder="SUMMER2026" required value={newPromoCode}
                      onChange={e => setNewPromoCode(e.target.value.toUpperCase())}
                      style={{
                        flex: 1, background: C.card, border: `1px solid ${C.border}`,
                        borderRadius: 10, padding: 10, fontSize: 13, color: C.text, outline: "none"
                      }} />
                    <button type="button" onClick={generatePromoCode}
                      style={{
                        padding: "10px 14px", borderRadius: 10, background: "rgba(255,255,255,0.06)",
                        border: "none", color: C.text, cursor: "pointer", fontSize: 12, fontWeight: 700
                      }}>
                      Generate
                    </button>
                  </div>
                </div>

                {/* Plan Selection */}
                <div>
                  <label style={{
                    display: "block", fontSize: 11, fontWeight: 700, color: C.muted,
                    textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 6
                  }}>Target Plan</label>
                  <select value={newPromoPlan} onChange={e => setNewPromoPlan(e.target.value as any)}
                    style={{
                      width: "100%", background: C.card, border: `1px solid ${C.border}`,
                      borderRadius: 10, padding: 10, fontSize: 13, color: C.text, outline: "none"
                    }}>
                    <option value="starter">Start Plan (Freemium)</option>
                    <option value="standard">Pro Plan</option>
                    <option value="premium">Premium Plan</option>
                  </select>
                </div>

                {/* Discount Type */}
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                  <div>
                    <label style={{
                      display: "block", fontSize: 11, fontWeight: 700, color: C.muted,
                      textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 6
                    }}>Discount Type</label>
                    <select value={newPromoDiscountType} onChange={e => setNewPromoDiscountType(e.target.value as any)}
                      style={{
                        width: "100%", background: C.card, border: `1px solid ${C.border}`,
                        borderRadius: 10, padding: 10, fontSize: 13, color: C.text, outline: "none"
                      }}>
                      <option value="free">100% Free Plan</option>
                      <option value="percent">Percentage Discount (%)</option>
                      <option value="amount">Fixed Amount Discount (AMD)</option>
                    </select>
                  </div>
                  {newPromoDiscountType !== 'free' && (
                    <div>
                      <label style={{
                        display: "block", fontSize: 11, fontWeight: 700, color: C.muted,
                        textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 6
                      }}>Discount Value</label>
                      <input type="number" min={0} required value={newPromoDiscountValue}
                        onChange={e => setNewPromoDiscountValue(Math.max(0, parseInt(e.target.value) || 0))}
                        placeholder={newPromoDiscountType === 'percent' ? "e.g. 20" : "e.g. 5000"}
                        style={{
                          width: "100%", background: C.card, border: `1px solid ${C.border}`,
                          borderRadius: 10, padding: 10, fontSize: 13, color: C.text, outline: "none", boxSizing: "border-box"
                        }} />
                    </div>
                  )}
                </div>

                {/* Gift/Promo Duration */}
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                  <div>
                    <label style={{
                      display: "block", fontSize: 11, fontWeight: 700, color: C.muted,
                      textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 6
                    }}>Validity Duration</label>
                    <input type="number" min={1} disabled={newPromoDurationUnit === 'permanent'}
                      value={newPromoDurationUnit === 'permanent' ? '' : newPromoDurationValue}
                      onChange={e => setNewPromoDurationValue(Math.max(1, parseInt(e.target.value) || 1))}
                      style={{
                        width: "100%", background: C.card, border: `1px solid ${C.border}`,
                        borderRadius: 10, padding: 10, fontSize: 13, color: C.text, outline: "none", boxSizing: "border-box"
                      }} />
                  </div>
                  <div>
                    <label style={{
                      display: "block", fontSize: 11, fontWeight: 700, color: C.muted,
                      textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 6
                    }}>Duration Unit</label>
                    <select value={newPromoDurationUnit} onChange={e => setNewPromoDurationUnit(e.target.value as any)}
                      style={{
                        width: "100%", background: C.card, border: `1px solid ${C.border}`,
                        borderRadius: 10, padding: 10, fontSize: 13, color: C.text, outline: "none"
                      }}>
                      <option value="days">Days</option>
                      <option value="months">Months</option>
                      <option value="permanent">Permanent (Lifetime)</option>
                    </select>
                  </div>
                </div>

                {/* Max Uses */}
                <div>
                  <label style={{
                    display: "block", fontSize: 11, fontWeight: 700, color: C.muted,
                    textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 6
                  }}>Usage Limit (Max Uses)</label>
                  <input type="number" min={1} placeholder="e.g. 10 (Leave blank for unlimited)"
                    value={newPromoMaxUses} onChange={e => setNewPromoMaxUses(e.target.value === '' ? '' : Math.max(1, parseInt(e.target.value) || 1))}
                    style={{
                      width: "100%", background: C.card, border: `1px solid ${C.border}`,
                      borderRadius: 10, padding: 10, fontSize: 13, color: C.text, outline: "none", boxSizing: "border-box"
                    }} />
                </div>

                {/* Dates */}
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                  <div>
                    <label style={{
                      display: "block", fontSize: 11, fontWeight: 700, color: C.muted,
                      textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 6
                    }}>Start Date</label>
                    <input type="date" value={newPromoStartDate} onChange={e => setNewPromoStartDate(e.target.value)}
                      style={{
                        width: "100%", background: C.card, border: `1px solid ${C.border}`,
                        borderRadius: 10, padding: 10, fontSize: 13, color: C.text, outline: "none", boxSizing: "border-box"
                      }} />
                  </div>
                  <div>
                    <label style={{
                      display: "block", fontSize: 11, fontWeight: 700, color: C.muted,
                      textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 6
                    }}>Expiry Date</label>
                    <input type="date" value={newPromoExpiryDate} onChange={e => setNewPromoExpiryDate(e.target.value)}
                      style={{
                        width: "100%", background: C.card, border: `1px solid ${C.border}`,
                        borderRadius: 10, padding: 10, fontSize: 13, color: C.text, outline: "none", boxSizing: "border-box"
                      }} />
                  </div>
                </div>

                {/* Business Restrictions */}
                <div>
                  <label style={{
                    display: "block", fontSize: 11, fontWeight: 700, color: C.muted,
                    textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 6
                  }}>Restrict to Specific Businesses</label>
                  <select multiple value={newPromoRestrictedBusinesses}
                    onChange={e => {
                      const opts = Array.from(e.target.selectedOptions, option => option.value);
                      setNewPromoRestrictedBusinesses(opts);
                    }}
                    style={{
                      width: "100%", background: C.card, border: `1px solid ${C.border}`,
                      borderRadius: 10, padding: 8, fontSize: 12, color: C.text, outline: "none", height: 90
                    }}>
                    {businesses.map(b => (
                      <option key={b._id} value={b._id}>{b.name} ({b.city})</option>
                    ))}
                  </select>
                  <span style={{ fontSize: 10, color: C.faint, marginTop: 4, display: "block" }}>
                    Hold Ctrl (Windows) / Cmd (Mac) to select multiple specific businesses. If none selected, promo is open to all.
                  </span>
                </div>

                {promoError && (
                  <div style={{ color: C.red, background: C.redDim, padding: 12, borderRadius: 10, fontSize: 12 }}>
                    {promoError}
                  </div>
                )}

                {promoSuccess && (
                  <div style={{ color: C.green, background: C.greenDim, padding: 12, borderRadius: 10, fontSize: 12 }}>
                    {promoSuccess}
                  </div>
                )}

                {/* Actions */}
                <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, borderTop: `1px solid ${C.border}`, paddingTop: 16 }}>
                  <button type="button" onClick={() => setCreatePromoModalOpen(false)}
                    style={{
                      padding: "10px 16px", borderRadius: 10, background: "rgba(255,255,255,0.06)",
                      border: "none", color: C.text, cursor: "pointer", fontSize: 13, fontWeight: 600
                    }}>
                    Cancel
                  </button>
                  <button type="submit" disabled={creatingPromo}
                    style={{
                      padding: "10px 18px", borderRadius: 10, background: "linear-gradient(90deg,#7c3aed,#4f46e5)",
                      border: "none", color: "#fff", cursor: creatingPromo ? "not-allowed" : "pointer",
                      fontSize: 13, fontWeight: 700, opacity: creatingPromo ? 0.7 : 1
                    }}>
                    {creatingPromo ? "Ստեղծվում..." : "Ստեղծել"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )
      }

      {/* BUSINESS DETAILS MODAL */}
      {
        selectedBusiness && (
          <div style={{
            position: "fixed", top: 0, left: 0, right: 0, bottom: 0, zIndex: 99999,
            background: "rgba(0,0,0,0.75)", backdropFilter: "blur(4px)",
            display: "flex", alignItems: "center", justifyContent: "center", padding: 20
          }}>
            <div style={{
              background: C.surface, borderRadius: 20, width: "100%", maxWidth: 650,
              maxHeight: "90vh", overflowY: "auto", border: `1px solid ${C.border}`,
              boxShadow: "0 24px 64px rgba(0,0,0,0.5)", position: "relative"
            }}>
              <button onClick={() => setSelectedBusiness(null)}
                style={{
                  position: "absolute", top: 20, right: 20, background: "rgba(255,255,255,0.1)",
                  border: "none", borderRadius: "50%", padding: 6, color: C.text, cursor: "pointer",
                  display: "flex", alignItems: "center", justifyContent: "center", transition: "all 0.2s"
                }}>
                <X size={18} />
              </button>
              <div style={{ padding: "32px 32px 24px", borderBottom: `1px solid ${C.border}` }}>
                <h2 style={{ fontSize: 24, fontWeight: 800, margin: "0 0 8px", color: C.text }}>
                  {selectedBusiness.name}
                </h2>
                <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
                  <span style={{
                    fontSize: 12, fontWeight: 700, padding: "4px 10px", borderRadius: 99,
                    background: selectedBusiness.verified ? C.greenDim : C.amberDim,
                    color: selectedBusiness.verified ? C.green : C.amber, textTransform: "uppercase"
                  }}>
                    {selectedBusiness.verified ? "Հաստատված" : "Սպասում է"}
                  </span>
                  <span style={{ fontSize: 13, color: C.muted }}>
                    {selectedBusiness.category?.name || "Uncategorized"}
                  </span>
                </div>
              </div>

              <div style={{ padding: 32, display: "flex", flexDirection: "column", gap: 24 }}>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24 }}>
                  <div>
                    <h3 style={{ fontSize: 12, textTransform: "uppercase", color: C.faint, marginBottom: 8, fontWeight: 700 }}>Contact Info</h3>
                    <p style={{ margin: "4px 0", fontSize: 14, color: C.text, display: "flex", alignItems: "center", gap: 6 }}><Mail size={14} /> {selectedBusiness.email || "N/A"}</p>
                    <p style={{ margin: "4px 0", fontSize: 14, color: C.text, display: "flex", alignItems: "center", gap: 6 }}><Phone size={14} /> {selectedBusiness.phone || "N/A"}</p>
                    <p style={{ margin: "4px 0", fontSize: 14, color: C.text, display: "flex", alignItems: "center", gap: 6 }}><Flag size={14} /> {selectedBusiness.city || "N/A"}</p>
                  </div>
                  <div>
                    <h3 style={{ fontSize: 12, textTransform: "uppercase", color: C.faint, marginBottom: 8, fontWeight: 700 }}>Owner & Verification</h3>
                    <p style={{ margin: "4px 0", fontSize: 14, color: C.text, display: "flex", alignItems: "center", gap: 6 }}><UserCircle2 size={14} /> {selectedBusiness.owner?.name || "N/A"}</p>
                    <p style={{ margin: "4px 0", fontSize: 14, color: C.text, display: "flex", alignItems: "center", gap: 6 }}><Mail size={14} /> {selectedBusiness.owner?.email || "N/A"}</p>
                    <p style={{ margin: "4px 0", fontSize: 14, color: C.text, display: "flex", alignItems: "center", gap: 6 }}><Briefcase size={14} /> Username: <span style={{ color: C.emerald, fontWeight: 600 }}>{selectedBusiness.owner?.username || "N/A"}</span></p>
                    <p style={{ margin: "4px 0", fontSize: 14, color: C.text, display: "flex", alignItems: "center", gap: 6 }}>
                      <CheckCircle2 size={14} color={selectedBusiness.phoneVerified ? C.green : C.muted} />
                      Phone OTP: <strong style={{ color: selectedBusiness.phoneVerified ? C.green : C.amber }}>{selectedBusiness.phoneVerified ? "Հաստատված" : "Հաստատված չէ"}</strong>
                    </p>
                    <p style={{ margin: "4px 0", fontSize: 14, color: C.text, display: "flex", alignItems: "center", gap: 6 }}>
                      <Mail size={14} color={selectedBusiness.emailVerified ? C.green : C.muted} />
                      Email Link: <strong style={{ color: selectedBusiness.emailVerified ? C.green : C.amber }}>{selectedBusiness.emailVerified ? "Հաստատված" : "Հաստատված չէ"}</strong>
                    </p>
                    <p style={{ margin: "4px 0", fontSize: 14, color: C.text, display: "flex", alignItems: "center", gap: 6 }}><Phone size={14} /> Owner Phone: {selectedBusiness.owner?.phone || "N/A"}</p>
                  </div>
                </div>

                {/* External Place Map Linking Controls */}
                <div style={{ background: C.card, padding: 16, borderRadius: 12, border: `1px solid ${C.border}`, display: "flex", flexDirection: "column", gap: 10 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                    <span style={{ fontSize: 12, fontWeight: 700, color: C.text, display: "flex", alignItems: "center", gap: 6 }}>
                      <Link2 size={14} color={C.emerald} /> Քարտեզի հաստատության կապում (ExternalPlace)
                    </span>
                    {selectedBusiness.phoneMatchStatus === "matched" && (
                      <span style={{ fontSize: 11, color: C.green, fontWeight: 700 }}>✓ Հեռախոսը համընկնում է պաշտոնական տվյալների հետ</span>
                    )}
                    {selectedBusiness.phoneMatchStatus === "mismatch" && (
                      <span style={{ fontSize: 11, color: C.amber, fontWeight: 700 }}>⚠ Քարտեզի հեռախոս՝ {selectedBusiness.officialMapPhone}</span>
                    )}
                  </div>

                  {selectedBusiness.linkedExternalPlace ? (
                    <p style={{ margin: 0, fontSize: 13, color: C.sky }}>
                      Կապված է՝ <strong>{selectedBusiness.linkedExternalPlace.name}</strong> ({selectedBusiness.linkedExternalPlace.address || selectedBusiness.linkedExternalPlace.city})
                    </p>
                  ) : (selectedBusiness.suggestedExternalPlaces?.length || 0) > 0 ? (
                    <select
                      value={
                        selectedLinkPlaceMap[selectedBusiness._id] !== undefined
                          ? selectedLinkPlaceMap[selectedBusiness._id]
                          : selectedBusiness.suggestedExternalPlaces?.[0]?._id || ""
                      }
                      onChange={(e) =>
                        setSelectedLinkPlaceMap((prev) => ({
                          ...prev,
                          [selectedBusiness._id]: e.target.value,
                        }))
                      }
                      style={{
                        padding: "8px 10px",
                        borderRadius: 8,
                        border: `1px solid ${C.border}`,
                        background: C.surface,
                        color: C.text,
                        fontSize: 12,
                      }}
                    >
                      <option value="">Չկապել քարտեզի կետի հետ (նոր կետ)</option>
                      {selectedBusiness.suggestedExternalPlaces?.map((ep) => (
                        <option key={ep._id} value={ep._id}>
                          {ep.name} • {ep.address || ep.city} {ep.phone ? `(${ep.phone})` : ""}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <p style={{ margin: 0, fontSize: 12, color: C.muted }}>
                      Նմանատիպ չգրանցված կետ քարտեզում չի գտնվել (հաստատվելուց կավելանա որպես նոր կանաչ կետ):
                    </p>
                  )}

                  <div style={{ display: "flex", gap: 8, paddingTop: 4 }}>
                    {!selectedBusiness.verified
                      ? btnSm(
                        "Հաստատել և հրապարակել",
                        () =>
                          approveBiz(
                            selectedBusiness._id,
                            selectedLinkPlaceMap[selectedBusiness._id] !== undefined
                              ? selectedLinkPlaceMap[selectedBusiness._id]
                              : selectedBusiness.suggestedExternalPlaces?.[0]?._id || ""
                          ),
                        "#16a34a",
                        C.greenDim,
                        <CheckCircle2 size={14} />
                      )
                      : btnSm("Կասեցնել բիզնեսը", () => rejectBiz(selectedBusiness._id), "#b45309", C.amberDim, <Ban size={14} />)
                    }
                  </div>
                </div>

                {/* Branches & Per-Branch Map Linking */}
                {selectedBusiness.locations && selectedBusiness.locations.length > 0 && (
                  <div style={{ background: C.card, padding: 16, borderRadius: 12, border: `1px solid ${C.border}`, display: "flex", flexDirection: "column", gap: 10 }}>
                    <span style={{ fontSize: 12, fontWeight: 700, color: C.text, display: "flex", alignItems: "center", gap: 6 }}>
                      <MapPin size={14} color={C.emerald} /> Մասնաճյուղեր ({selectedBusiness.locations.length})
                    </span>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      {selectedBusiness.locations.map((loc) => {
                        const defaultCandidateId =
                          loc.requestedExternalPlaceId?._id ||
                          loc.suggestedExternalPlaces?.[0]?._id ||
                          "";
                        const pickedId =
                          branchLinkPlaceMap[loc._id] !== undefined
                            ? branchLinkPlaceMap[loc._id]
                            : defaultCandidateId;

                        return (
                          <div key={loc._id} style={{
                            padding: 10, borderRadius: 10, border: `1px solid ${C.border}`, background: C.surface,
                            display: "flex", flexDirection: "column", gap: 6
                          }}>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                              <div>
                                <strong style={{ fontSize: 12.5, color: C.text }}>{loc.name}</strong>
                                {loc.isPrimary && (
                                  <span style={{ marginLeft: 6, fontSize: 10, color: C.emerald, fontWeight: 700 }}>• Գլխավոր</span>
                                )}
                                <p style={{ margin: "2px 0 0", fontSize: 11, color: C.muted }}>
                                  {loc.city} • {loc.address} {loc.phone ? `• ${loc.phone}` : ""} • ★ {(loc.rating || 0).toFixed(1)} ({loc.reviewCount || 0})
                                </p>
                              </div>
                              {loc.externalPlaceId ? (
                                <span style={{ fontSize: 10.5, color: C.sky, fontWeight: 700 }}>
                                  Կապված՝ {loc.externalPlaceId.name}
                                </span>
                              ) : loc.requestedExternalPlaceId ? (
                                <span style={{ fontSize: 10.5, color: C.amber, fontWeight: 700 }}>
                                  Հայտ՝ {loc.requestedExternalPlaceId.name}
                                </span>
                              ) : null}
                            </div>

                            {!loc.externalPlaceId && (loc.suggestedExternalPlaces?.length || 0) > 0 && (
                              <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                                <select
                                  value={pickedId}
                                  onChange={(e) => setBranchLinkPlaceMap((prev) => ({ ...prev, [loc._id]: e.target.value }))}
                                  style={{
                                    flex: 1, minWidth: 180, padding: "5px 8px", borderRadius: 8,
                                    border: `1px solid ${C.border}`, background: C.card, color: C.text, fontSize: 11
                                  }}
                                >
                                  <option value="">Առանց քարտեզի կապման</option>
                                  {loc.suggestedExternalPlaces?.map((ep) => (
                                    <option key={ep._id} value={ep._id}>
                                      {ep.name} ({ep.address || ep.city})
                                    </option>
                                  ))}
                                </select>
                                {btnSm("Կապել մասնաճյուղը", () => linkBranchPlace(loc._id, pickedId), "#16a34a", C.greenDim, <Link2 size={12} />)}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div>
                  <h3 style={{ fontSize: 12, textTransform: "uppercase", color: C.faint, marginBottom: 8, fontWeight: 700 }}>Additional Data</h3>
                  <div style={{ background: C.card, padding: 16, borderRadius: 12, border: `1px solid ${C.border}`, display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 16 }}>
                    <div>
                      <span style={{ fontSize: 11, color: C.muted, display: "block", marginBottom: 4 }}>RATING</span>
                      <strong style={{ fontSize: 16, color: C.amber }}>{selectedBusiness.rating?.toFixed(1) || 0}</strong> ({selectedBusiness.reviewCount || 0})
                    </div>
                    <div>
                      <span style={{ fontSize: 11, color: C.muted, display: "block", marginBottom: 4 }}>TOTAL VIEWS</span>
                      <strong style={{ fontSize: 16, color: C.text }}>{selectedBusiness.views || 0}</strong>
                    </div>
                    <div>
                      <span style={{ fontSize: 11, color: C.muted, display: "block", marginBottom: 4 }}>CREATED AT</span>
                      <strong style={{ fontSize: 14, color: C.text }}>{new Date(selectedBusiness.createdAt).toLocaleDateString()}</strong>
                    </div>
                  </div>
                </div>

                {selectedBusiness.description && (
                  <div>
                    <h3 style={{ fontSize: 12, textTransform: "uppercase", color: C.faint, marginBottom: 8, fontWeight: 700 }}>Description</h3>
                    <p style={{ fontSize: 14, color: C.muted, lineHeight: 1.5, margin: 0 }}>
                      {selectedBusiness.description}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )
      }

      {/* TOP UP COINS MODAL */}
      {
        coinModalOpen && coinUser && (
          <div style={{
            position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)",
            backdropFilter: "blur(6px)", zIndex: 100, display: "flex",
            alignItems: "center", justifyContent: "center", padding: 20
          }}>
            <div style={{
              background: C.surface, border: `1px solid ${C.border}`,
              borderRadius: 24, width: "100%", maxWidth: 460, padding: 28,
              boxShadow: "0 20px 50px rgba(0,0,0,0.5)"
            }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <div style={{ width: 40, height: 40, borderRadius: 12, background: "rgba(16,185,129,0.15)", color: "#10b981", display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <Coins size={22} />
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: C.text }}>Top Up Treeo Coins</h3>
                    <span style={{ fontSize: 12, color: C.muted }}>Manage user's coin balance</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setCoinModalOpen(false)}
                  style={{ background: "transparent", border: "none", color: C.muted, cursor: "pointer", padding: 4 }}
                >
                  <X size={20} />
                </button>
              </div>

              <div style={{ background: C.card, borderRadius: 14, padding: 14, marginBottom: 20, border: `1px solid ${C.border}`, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div>
                  <strong style={{ fontSize: 14, color: C.text, display: "block" }}>{coinUser.name}</strong>
                  <span style={{ fontSize: 12, color: C.muted }}>{coinUser.email}</span>
                </div>
                <div style={{ textAlign: "right" }}>
                  <span style={{ fontSize: 10, color: C.muted, display: "block", fontWeight: 700, textTransform: "uppercase" }}>Current Balance</span>
                  <strong style={{ fontSize: 16, color: "#10b981", display: "flex", alignItems: "center", gap: 4, justifyContent: "flex-end" }}>
                    <Coins size={16} /> {(coinUser.treeoCoins || 0).toLocaleString()} Coins
                  </strong>
                </div>
              </div>

              {coinSuccessMsg && (
                <div style={{ background: "rgba(16,185,129,0.15)", border: "1px solid rgba(16,185,129,0.4)", color: "#6ee7b7", borderRadius: 12, padding: 12, fontSize: 13, fontWeight: 700, marginBottom: 16, textAlign: "center" }}>
                  ✓ {coinSuccessMsg}
                </div>
              )}

              <form onSubmit={handleCoinSubmit} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 700, color: C.muted, display: "block", marginBottom: 8 }}>ACTION MODE</label>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
                    <button
                      type="button"
                      onClick={() => setCoinAction("add")}
                      style={{
                        padding: "10px 8px", borderRadius: 10, fontSize: 12, fontWeight: 800, cursor: "pointer",
                        background: coinAction === "add" ? "rgba(16,185,129,0.2)" : C.card,
                        color: coinAction === "add" ? "#6ee7b7" : C.text,
                        border: `1px solid ${coinAction === "add" ? "#10b981" : C.border}`
                      }}
                    >
                      + Add Coins
                    </button>
                    <button
                      type="button"
                      onClick={() => setCoinAction("set")}
                      style={{
                        padding: "10px 8px", borderRadius: 10, fontSize: 12, fontWeight: 800, cursor: "pointer",
                        background: coinAction === "set" ? "rgba(167,139,250,0.2)" : C.card,
                        color: coinAction === "set" ? C.violet : C.text,
                        border: `1px solid ${coinAction === "set" ? C.violet : C.border}`
                      }}
                    >
                      = Set Exact
                    </button>
                    <button
                      type="button"
                      onClick={() => setCoinAction("subtract")}
                      style={{
                        padding: "10px 8px", borderRadius: 10, fontSize: 12, fontWeight: 800, cursor: "pointer",
                        background: coinAction === "subtract" ? "rgba(252,165,165,0.2)" : C.card,
                        color: coinAction === "subtract" ? C.red : C.text,
                        border: `1px solid ${coinAction === "subtract" ? C.red : C.border}`
                      }}
                    >
                      - Deduct
                    </button>
                  </div>
                </div>

                <div>
                  <label style={{ fontSize: 12, fontWeight: 700, color: C.muted, display: "block", marginBottom: 8 }}>AMOUNT (COINS)</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={coinAmount}
                    onChange={(e) => setCoinAmount(e.target.value)}
                    style={{
                      width: "100%", background: C.card, border: `1px solid ${C.border}`,
                      borderRadius: 12, padding: "12px 16px", color: C.text, fontSize: 16,
                      fontWeight: 800, outline: "none"
                    }}
                    placeholder="e.g. 500"
                  />
                </div>

                <div>
                  <label style={{ fontSize: 11, fontWeight: 700, color: C.faint, display: "block", marginBottom: 6 }}>QUICK PRESETS</label>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {[100, 500, 1000, 2500, 5000].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setCoinAmount(amt)}
                        style={{
                          padding: "6px 12px", borderRadius: 8, fontSize: 11, fontWeight: 700,
                          background: "rgba(255,255,255,0.05)", border: `1px solid ${C.border}`,
                          color: C.text, cursor: "pointer"
                        }}
                      >
                        +{amt.toLocaleString()}
                      </button>
                    ))}
                  </div>
                </div>

                <div style={{ display: "flex", gap: 12, marginTop: 10 }}>
                  <button
                    type="button"
                    onClick={() => setCoinModalOpen(false)}
                    style={{
                      flex: 1, padding: 12, borderRadius: 12, background: "transparent",
                      border: `1px solid ${C.border}`, color: C.text, fontSize: 13,
                      fontWeight: 700, cursor: "pointer"
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={coinSubmitting}
                    style={{
                      flex: 1, padding: 12, borderRadius: 12, background: "#10b981",
                      border: "none", color: "#fff", fontSize: 13, fontWeight: 800,
                      cursor: "pointer", opacity: coinSubmitting ? 0.6 : 1,
                      display: "flex", alignItems: "center", justifyContent: "center", gap: 6
                    }}
                  >
                    <Coins size={16} />
                    {coinSubmitting ? "Թարմ. է..." : "Պահ. Մետ."}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )
      }

      {/* ── PREMIUM SLIDER MODAL ── */}
      {
        sliderModalOpen && (
          <div style={{
            position: "fixed", top: 0, left: 0, right: 0, bottom: 0, zIndex: 100,
            background: "rgba(0,0,0,0.75)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20
          }}>
            <div style={{
              background: C.surface, border: `1px solid ${C.border}`, borderRadius: 20,
              width: "100%", maxWidth: 500, overflow: "hidden", boxShadow: "0 20px 40px rgba(0,0,0,0.5)"
            }}>
              <div style={{
                display: "flex", justifyContent: "space-between", alignItems: "center",
                padding: "16px 24px", borderBottom: `1px solid ${C.border}`, background: "rgba(0,0,0,0.2)"
              }}>
                <h3 style={{ margin: 0, fontSize: 16, color: C.text, display: "flex", alignItems: "center", gap: 8 }}>
                  <Star size={18} style={{ color: C.violet }} /> Ավելացնել Բիզնես Սլայդերում
                </h3>
                <button onClick={() => setSliderModalOpen(false)} style={{ background: "transparent", border: "none", color: C.muted, cursor: "pointer" }}><X size={18} /></button>
              </div>
              <div style={{ padding: 24 }}>
                <div style={{ marginBottom: 16 }}>
                  <label style={{ fontSize: 12, fontWeight: 700, color: C.faint, display: "block", marginBottom: 6 }}>Փնտրել Բիզնես</label>
                  <input
                    type="text"
                    placeholder="Բիզնեսի անունը..."
                    value={sliderSearchTerm}
                    onChange={e => setSliderSearchTerm(e.target.value)}
                    style={{ width: "100%", padding: 12, borderRadius: 10, background: "rgba(0,0,0,0.2)", border: `1px solid ${C.border}`, color: C.text, outline: "none", fontSize: 13 }}
                  />
                </div>
                <div style={{ maxHeight: 200, overflowY: "auto", marginBottom: 16, background: "rgba(0,0,0,0.1)", borderRadius: 10, border: `1px solid ${C.border}` }}>
                  {businesses.filter(b => (b.name || "").toLowerCase().includes(sliderSearchTerm.toLowerCase())).slice(0, 50).map(b => (
                    <div key={b._id} onClick={() => setSliderSelectedBizId(b._id)} style={{
                      padding: "10px 14px", cursor: "pointer", fontSize: 13, color: C.text,
                      background: sliderSelectedBizId === b._id ? "rgba(124,58,237,0.2)" : "transparent",
                      borderBottom: `1px solid ${C.border}`
                    }}>
                      {b.name}
                    </div>
                  ))}
                  {businesses.filter(b => (b.name || "").toLowerCase().includes(sliderSearchTerm.toLowerCase())).length === 0 && (
                    <div style={{ padding: "20px", textAlign: "center", color: C.muted, fontSize: 13 }}>Ոչինչ չգտնվեց</div>
                  )}
                </div>
                <div style={{ marginBottom: 24 }}>
                  <label style={{ fontSize: 12, fontWeight: 700, color: C.faint, display: "block", marginBottom: 6 }}>Տևողություն (օրեր)</label>
                  <select
                    value={sliderDuration}
                    onChange={e => setSliderDuration(Number(e.target.value))}
                    style={{ width: "100%", padding: 12, borderRadius: 10, background: "rgba(0,0,0,0.2)", border: `1px solid ${C.border}`, color: C.text, outline: "none", fontSize: 13 }}
                  >
                    <option value={7}>7 օր</option>
                    <option value={15}>15 օր</option>
                    <option value={30}>1 ամիս (30 օր)</option>
                    <option value={90}>3 ամիս (90 օր)</option>
                    <option value={180}>6 ամիս (180 օր)</option>
                    <option value={365}>1 տարի (365 օր)</option>
                    <option value={-1}>Անժամկետ</option>
                  </select>
                </div>
                <button
                  type="button"
                  disabled={sliderSaving || !sliderSelectedBizId}
                  onClick={async () => {
                    setSliderSaving(true);
                    try {
                      const res = await api.put(`/admin/businesses/${sliderSelectedBizId}/premium-slider`, { active: true, durationInDays: sliderDuration }, { headers: authHeaders() });
                      if (res.data?.success) {
                        setBusinesses(businesses.map(b => b._id === sliderSelectedBizId ? { ...b, premiumSlider: res.data.data.premiumSlider } : b));
                        setSliderModalOpen(false);
                        setSliderSelectedBizId("");
                      }
                    } catch (err: any) { alert(err.message || "Error"); } finally { setSliderSaving(false); }
                  }}
                  style={{ width: "100%", padding: 14, borderRadius: 10, background: "linear-gradient(135deg,#7c3aed,#4f46e5)", color: "#fff", border: "none", fontWeight: 700, fontSize: 14, cursor: (sliderSaving || !sliderSelectedBizId) ? "not-allowed" : "pointer", opacity: (sliderSaving || !sliderSelectedBizId) ? 0.6 : 1 }}
                >
                  {sliderSaving ? "Ավելացվում է..." : "Հաստատել և Ավելացնել"}
                </button>
              </div>
            </div>
          </div>
        )
      }

      {/* ── PREMIUM SLIDER TOAST ── */}
      {
        sliderToastState !== "hidden" && (
          <div className="fixed bottom-6 left-4 right-4 sm:right-auto sm:left-6 z-[99999] max-w-md" style={{ animation: sliderToastState === "hiding" ? "toast-out 0.3s ease-in forwards" : "toast-in 0.3s ease-out forwards" }}>
            <div className="bg-[hsl(var(--card))]/95 text-[hsl(var(--card-foreground))] backdrop-blur-xl border border-[hsl(var(--border))] rounded-2xl p-4 shadow-[0_12px_35px_rgba(0,0,0,0.12)] dark:shadow-[0_12px_40px_rgba(0,0,0,0.55)] flex items-center justify-between gap-3.5 ring-1 ring-[hsl(var(--border))]/50">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0 text-emerald-600 dark:text-emerald-400 shadow-inner transition-transform duration-300 hover:scale-105">
                  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-check w-5 h-5"><polyline points="20 6 9 17 4 12"></polyline></svg>
                </div>
                <p className="text-xs sm:text-sm font-semibold leading-snug text-[hsl(var(--foreground))]">Դիրքերը պահպանված են!</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button onClick={() => {
                  setSliderToastState("hiding");
                  setTimeout(() => setSliderToastState("hidden"), 300);
                }} aria-label="Close notification" className="p-1.5 text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] rounded-lg hover:bg-[hsl(var(--muted))] transition-colors cursor-pointer">
                  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-x w-4 h-4"><path d="M18 6 6 18"></path><path d="m6 6 12 12"></path></svg>
                </button>
              </div>
            </div>
          </div>
        )
      }

      {/* ── FEATURED SLIDER MODAL ── */}
      {
        featuredModalOpen && (
          <div style={{
            position: "fixed", top: 0, left: 0, right: 0, bottom: 0, zIndex: 100,
            background: "rgba(0,0,0,0.75)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20
          }}>
            <div style={{
              background: C.surface, border: `1px solid ${C.border}`, borderRadius: 20,
              width: "100%", maxWidth: 540, maxHeight: "90vh", overflowY: "auto", boxShadow: "0 20px 40px rgba(0,0,0,0.5)"
            }}>
              <div style={{
                display: "flex", justifyContent: "space-between", alignItems: "center",
                padding: "16px 24px", borderBottom: `1px solid ${C.border}`, background: "rgba(0,0,0,0.2)"
              }}>
                <h3 style={{ margin: 0, fontSize: 16, color: C.text, display: "flex", alignItems: "center", gap: 8 }}>
                  <Sparkles size={18} style={{ color: C.violet }} /> Առաջարկվողի և Կարգավիճակի Կառավարում
                </h3>
                <button onClick={() => setFeaturedModalOpen(false)} style={{ background: "transparent", border: "none", color: C.muted, cursor: "pointer" }}><X size={18} /></button>
              </div>
              <div style={{ padding: 24 }}>
                <div style={{ marginBottom: 14 }}>
                  <label style={{ fontSize: 12, fontWeight: 700, color: C.faint, display: "block", marginBottom: 6 }}>Փնտրել Բիզնես</label>
                  <input
                    type="text"
                    placeholder="Բիզնեսի անունը..."
                    value={featuredSearchTerm}
                    onChange={e => setFeaturedSearchTerm(e.target.value)}
                    style={{ width: "100%", padding: 11, borderRadius: 10, background: "rgba(0,0,0,0.2)", border: `1px solid ${C.border}`, color: C.text, outline: "none", fontSize: 13 }}
                  />
                </div>
                <div style={{ maxHeight: 160, overflowY: "auto", marginBottom: 16, background: "rgba(0,0,0,0.1)", borderRadius: 10, border: `1px solid ${C.border}` }}>
                  {businesses.filter(b => (b.name || "").toLowerCase().includes(featuredSearchTerm.toLowerCase())).slice(0, 50).map(b => {
                    const isActive = Boolean(b.featuredSlider?.active && (!b.featuredSlider.expiresAt || new Date(b.featuredSlider.expiresAt) > new Date()));
                    return (
                      <div key={b._id} onClick={() => setFeaturedSelectedBizId(b._id)} style={{
                        padding: "9px 14px", cursor: "pointer", fontSize: 13, color: C.text,
                        background: featuredSelectedBizId === b._id ? "rgba(124,58,237,0.22)" : "transparent",
                        borderBottom: `1px solid ${C.border}`,
                        display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8
                      }}>
                        <span>{b.name}</span>
                        {isActive && <span style={{ fontSize: 10, fontWeight: 700, color: C.green }}>Ակտիվ</span>}
                      </div>
                    );
                  })}
                  {businesses.filter(b => (b.name || "").toLowerCase().includes(featuredSearchTerm.toLowerCase())).length === 0 && (
                    <div style={{ padding: "20px", textAlign: "center", color: C.muted, fontSize: 13 }}>Ոչինչ չգտնվեց</div>
                  )}
                </div>

                {/* Status Preset Selector */}
                <div style={{ marginBottom: 16 }}>
                  <label style={{ fontSize: 12, fontWeight: 700, color: C.faint, display: "block", marginBottom: 8 }}>Կարգավիճակ և Գունային Տարբերանշան</label>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                    <button
                      type="button"
                      onClick={() => {
                        setFeaturedStatusKey("none");
                        setFeaturedStatusLabel("");
                      }}
                      style={{
                        padding: "6px 12px", borderRadius: 99, fontSize: 12, fontWeight: 700, cursor: "pointer",
                        border: featuredStatusKey === "none" ? `2px solid ${C.violet}` : `1px solid ${C.border}`,
                        background: featuredStatusKey === "none" ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.2)",
                        color: C.text
                      }}
                    >
                      Առանց կարգավիճակի
                    </button>
                    {FEATURED_STATUS_PRESETS.map(p => {
                      const selected = featuredStatusKey === p.key;
                      return (
                        <button
                          key={p.key}
                          type="button"
                          onClick={() => {
                            setFeaturedStatusKey(p.key);
                            setFeaturedBadgeColor(p.bgColor);
                            setFeaturedFoldColor(p.foldColor);
                            setFeaturedStatusLabel("");
                          }}
                          style={{
                            padding: "6px 12px", borderRadius: 99, fontSize: 12, fontWeight: 800, cursor: "pointer",
                            background: p.bgColor, color: "#fff",
                            border: selected ? "2px solid #fff" : "2px solid transparent",
                            boxShadow: selected ? `0 0 0 2px ${p.bgColor}` : "none"
                          }}
                        >
                          {p.adminLabel}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Custom label & color swatches when a status is active */}
                {featuredStatusKey !== "none" && (
                  <div style={{
                    marginBottom: 16, padding: 14, borderRadius: 12,
                    background: "rgba(0,0,0,0.18)", border: `1px solid ${C.border}`
                  }}>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 12, alignItems: "end", marginBottom: 12 }}>
                      <div>
                        <label style={{ fontSize: 11, fontWeight: 700, color: C.faint, display: "block", marginBottom: 5 }}>
                          Անհատական տեքստ (թողնել դատարկ՝ ավտոմատ թարգմանության համար)
                        </label>
                        <input
                          type="text"
                          placeholder={FEATURED_STATUS_PRESETS.find(p => p.key === featuredStatusKey)?.labels.hy || "օր․ VIP"}
                          value={featuredStatusLabel}
                          onChange={e => setFeaturedStatusLabel(e.target.value)}
                          style={{ width: "100%", padding: "9px 12px", borderRadius: 8, background: "rgba(0,0,0,0.25)", border: `1px solid ${C.border}`, color: C.text, outline: "none", fontSize: 13 }}
                        />
                      </div>
                      <div style={{ display: "flex", gap: 6, paddingBottom: 4 }}>
                        {FEATURED_STATUS_PRESETS.map(p => (
                          <button
                            key={p.key}
                            type="button"
                            title={p.adminLabel}
                            onClick={() => {
                              setFeaturedBadgeColor(p.bgColor);
                              setFeaturedFoldColor(p.foldColor);
                            }}
                            style={{
                              width: 24, height: 24, borderRadius: "50%", cursor: "pointer",
                              background: p.bgColor,
                              border: featuredBadgeColor === p.bgColor ? "2px solid #fff" : `1px solid ${C.border}`
                            }}
                          />
                        ))}
                      </div>
                    </div>

                    {/* Live 3D Ribbon Preview matching listing cards */}
                    <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                      <span style={{ fontSize: 11, color: C.muted, fontWeight: 600 }}>Տեսքը քարտի վրա․</span>
                      <div style={{
                        position: "relative", width: 170, height: 48, borderRadius: 10,
                        background: C.card, border: `1px solid ${C.border}`
                      }}>
                        <StatusRibbon
                          topClassName="top-2"
                          label={
                            featuredStatusLabel.trim() ||
                            FEATURED_STATUS_PRESETS.find(p => p.key === featuredStatusKey)?.labels.hy ||
                            "VIP"
                          }
                          bgColor={featuredBadgeColor}
                          foldColor={featuredFoldColor}
                        />
                      </div>
                    </div>
                  </div>
                )}

                <div style={{ marginBottom: 20 }}>
                  <label style={{ fontSize: 12, fontWeight: 700, color: C.faint, display: "block", marginBottom: 6 }}>Տևողություն (օրեր)</label>
                  <select
                    value={featuredDuration}
                    onChange={e => setFeaturedDuration(Number(e.target.value))}
                    style={{ width: "100%", padding: 11, borderRadius: 10, background: "rgba(0,0,0,0.2)", border: `1px solid ${C.border}`, color: C.text, outline: "none", fontSize: 13 }}
                  >
                    <option value={7}>7 օր</option>
                    <option value={15}>15 օր</option>
                    <option value={30}>1 ամիս (30 օր)</option>
                    <option value={90}>3 ամիս (90 օր)</option>
                    <option value={180}>6 ամիս (180 օր)</option>
                    <option value={365}>1 տարի (365 օր)</option>
                    <option value={-1}>Անժամկետ</option>
                  </select>
                </div>
                <button
                  type="button"
                  disabled={featuredSaving || !featuredSelectedBizId}
                  onClick={async () => {
                    setFeaturedSaving(true);
                    try {
                      const res = await api.put(
                        `/admin/businesses/${featuredSelectedBizId}/featured-slider`,
                        {
                          active: true,
                          durationInDays: featuredDuration,
                          status: featuredStatusKey,
                          statusLabel: featuredStatusLabel.trim(),
                          badgeColor: featuredStatusKey === "none" ? "" : featuredBadgeColor,
                          foldColor: featuredStatusKey === "none" ? "" : featuredFoldColor,
                        },
                        { headers: authHeaders() }
                      );
                      if (res.data?.success) {
                        setBusinesses(businesses.map(b => b._id === featuredSelectedBizId ? { ...b, featuredSlider: res.data.data.featuredSlider } : b));
                        setFeaturedModalOpen(false);
                        setFeaturedSelectedBizId("");
                        triggerFeaturedToast("Առաջարկվողի կարգավիճակը պահպանված է:");
                      }
                    } catch (err: any) { alert(err.message || "Error"); } finally { setFeaturedSaving(false); }
                  }}
                  style={{ width: "100%", padding: 14, borderRadius: 10, background: "linear-gradient(135deg,#7c3aed,#4f46e5)", color: "#fff", border: "none", fontWeight: 700, fontSize: 14, cursor: (featuredSaving || !featuredSelectedBizId) ? "not-allowed" : "pointer", opacity: (featuredSaving || !featuredSelectedBizId) ? 0.6 : 1 }}
                >
                  {featuredSaving ? "Պահպանվում է..." : "Հաստատել և Պահպանել"}
                </button>
              </div>
            </div>
          </div>
        )
      }

      {/* ── FEATURED SLIDER TOAST ── */}
      {
        featuredToastState !== "hidden" && (
          <div className="fixed bottom-6 left-4 right-4 sm:right-auto sm:left-6 z-[99999] max-w-md" style={{ animation: featuredToastState === "hiding" ? "toast-out 0.3s ease-in forwards" : "toast-in 0.3s ease-out forwards" }}>
            <div className="bg-[hsl(var(--card))]/95 text-[hsl(var(--card-foreground))] backdrop-blur-xl border border-[hsl(var(--border))] rounded-2xl p-4 shadow-[0_12px_35px_rgba(0,0,0,0.12)] dark:shadow-[0_12px_40px_rgba(0,0,0,0.55)] flex items-center justify-between gap-3.5 ring-1 ring-[hsl(var(--border))]/50">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0 text-emerald-600 dark:text-emerald-400 shadow-inner transition-transform duration-300 hover:scale-105">
                  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-check w-5 h-5"><polyline points="20 6 9 17 4 12"></polyline></svg>
                </div>
                <p className="text-xs sm:text-sm font-semibold leading-snug text-[hsl(var(--foreground))]">{featuredToastMsg}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button onClick={() => {
                  setFeaturedToastState("hiding");
                  setTimeout(() => setFeaturedToastState("hidden"), 300);
                }} aria-label="Close notification" className="p-1.5 text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] rounded-lg hover:bg-[hsl(var(--muted))] transition-colors cursor-pointer">
                  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-x w-4 h-4"><path d="M18 6 6 18"></path><path d="m6 6 12 12"></path></svg>
                </button>
              </div>
            </div>
          </div>
        )
      }

      <style>{`
        @keyframes spin { from { transform: rotate(0deg) } to { transform: rotate(360deg) } }
        @keyframes toast-in { from { transform: translateY(20px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
        @keyframes toast-out { from { transform: translateY(0); opacity: 1; } to { transform: translateY(20px); opacity: 0; } }
      `}</style>
    </div >
  );
}

/* ─────────────── ROOT WORKSPACE ─────────────── */
export default function AdminConsoleWorkspace({
  portalMode = "admin",
}: {
  portalMode?: PortalMode;
}) {
  const { tokenKey, userKey } = getPortalStorageKeys(portalMode);
  const [authed, setAuthed] = useState(false);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let activeMount = true;

    async function verifyPortalSession() {
      const token = getPortalToken(portalMode);
      if (!token) {
        if (activeMount) setChecking(false);
        return;
      }

      try {
        const res = await axios.get(`${API}/auth/me`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!activeMount) return;
        const user = res.data?.user;
        if (isAllowedPortalUser(user, portalMode)) {
          if (res.data?.token) {
            localStorage.setItem(tokenKey, res.data.token);
          }
          localStorage.setItem(userKey, JSON.stringify(user));
          setAuthed(true);
        } else {
          localStorage.removeItem(tokenKey);
          localStorage.removeItem(userKey);
        }
      } catch (err: any) {
        if (!activeMount) return;
        // Never wipe a persistent admin/staff token on network blip, laptop wake-up, or server restart
        if (!err?.response || err.response.status >= 500) {
          try {
            const cachedRaw = localStorage.getItem(userKey);
            const cachedUser = cachedRaw ? JSON.parse(cachedRaw) : null;
            if (isAllowedPortalUser(cachedUser, portalMode)) {
              setAuthed(true);
              return;
            }
          } catch {}
          setAuthed(true);
          return;
        }

        if (isExplicitPortalRevocation(err)) {
          localStorage.removeItem(tokenKey);
          localStorage.removeItem(userKey);
          return;
        }

        const recovered = await recoverPortalSession(portalMode);
        if (!activeMount) return;
        if (recovered === "recovered" || recovered === "transient") {
          setAuthed(true);
        } else {
          localStorage.removeItem(tokenKey);
          localStorage.removeItem(userKey);
        }
      } finally {
        if (activeMount) setChecking(false);
      }
    }

    void verifyPortalSession();
    return () => {
      activeMount = false;
    };
  }, [portalMode, tokenKey, userKey]);

  const handleLogin = () => setAuthed(true);
  const handleLogout = () => {
    localStorage.removeItem(tokenKey);
    localStorage.removeItem(userKey);
    setAuthed(false);
  };

  if (checking) {
    return (
      <div data-admin-panel="1" style={{
        minHeight: "100vh", background: "#141422",
        display: "flex", alignItems: "center", justifyContent: "center"
      }}>
        <svg style={{
          width: 32, height: 32, color: "#10b981",
          animation: "spin 1s linear infinite"
        }} fill="none" viewBox="0 0 24 24">
          <circle style={{ opacity: 0.25 }} cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path style={{ opacity: 0.75 }} fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
        </svg>
        <style>{`@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`}</style>
      </div>
    );
  }

  if (!authed) {
    return (
      <AdminLoginScreen
        apiBase={API}
        tokenKey={tokenKey}
        userKey={userKey}
        onLogin={handleLogin}
        portalMode={portalMode}
      />
    );
  }
  return <AdminDashboard portalMode={portalMode} onLogout={handleLogout} />;
}