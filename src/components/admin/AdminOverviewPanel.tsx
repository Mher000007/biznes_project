"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import {
  Building2,
  CalendarDays,
  ChevronDown,
  Coins,
  CreditCard,
  Download,
  ExternalLink,
  Flag,
  RefreshCw,
  Search,
  Trash2,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet,
  XCircle,
} from "lucide-react";
import { getApiUrl } from "@/lib/utils";
import { downloadAdminExcelReport } from "@/lib/adminExcelReport";

const C = {
  bg: "#1e1e2e",
  surface: "#252538",
  card: "#2a2a42",
  cardDeep: "#222236",
  border: "rgba(255,255,255,0.09)",
  text: "#e8e8f8",
  muted: "rgba(220,220,255,0.58)",
  faint: "rgba(200,200,255,0.34)",
  violet: "#c4b5fd",
  violetDim: "rgba(167,139,250,0.18)",
  green: "#86efac",
  greenDim: "rgba(134,239,172,0.15)",
  emerald: "#34d399",
  emeraldDim: "rgba(52,211,153,0.16)",
  amber: "#fcd34d",
  amberDim: "rgba(252,211,77,0.15)",
  red: "#fca5a5",
  redDim: "rgba(252,165,165,0.15)",
  sky: "#7dd3fc",
  skyDim: "rgba(125,211,252,0.15)",
  pink: "#f9a8d4",
};

type PeriodKey = "1d" | "7d" | "14d" | "1m" | "3m" | "6m" | "1y" | "all" | "custom";
type MovementFilterKind =
  | "all"
  | "subscription"
  | "ad"
  | "booking"
  | "coin_gift"
  | "promo_redemption"
  | "business_signup";
type ServiceFilterCat = "all" | "commission" | "ad";

const PERIOD_OPTIONS: Array<{ key: PeriodKey; label: string }> = [
  { key: "1d", label: "Այսօր" },
  { key: "7d", label: "7 օր" },
  { key: "14d", label: "14 օր" },
  { key: "1m", label: "30 օր" },
  { key: "3m", label: "3 ամիս" },
  { key: "6m", label: "6 ամիս" },
  { key: "1y", label: "1 տարի" },
  { key: "all", label: "Ամբողջը" },
  { key: "custom", label: "Ամսաթվեր" },
];

export interface AdminOverviewPanelProps {
  businesses: Array<{ _id: string; name: string; slug: string; verified?: boolean }>;
  authHeaders: () => Record<string, string | undefined>;
  onJumpToTab: (
    tab: "businesses" | "bookings" | "subscriptions" | "reviews" | "users" | "adsmanager",
    options?: { bizSubTab?: "pending" | "verified" | "all" }
  ) => void;
  onApproveBusiness: (businessId: string) => Promise<void> | void;
  onDeleteBooking: (bookingId: string) => Promise<void> | void;
  onReloadAll: () => void;
  onNotify?: (message: string, type?: "success" | "error") => void;
  autoRefreshEnabled?: boolean;
  refreshSignal?: number;
}

function fmtAmd(v: number | undefined | null): string {
  return `֏${Math.round(Number(v || 0)).toLocaleString("en-US")}`;
}

function fmtNum(v: number | undefined | null): string {
  return Math.round(Number(v || 0)).toLocaleString("en-US");
}

function fmtDateShort(iso: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "—";
  return `${d.toISOString().slice(0, 10)} ${d.toISOString().slice(11, 16)}`;
}

function GrowthPill({ value }: { value: number | null | undefined }) {
  if (value === null || value === undefined) {
    return (
      <span
        style={{
          fontSize: 11,
          fontWeight: 700,
          color: C.faint,
          padding: "2px 8px",
          borderRadius: 99,
          background: "rgba(255,255,255,0.05)",
        }}
      >
        —
      </span>
    );
  }
  const positive = value >= 0;
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
        fontSize: 11,
        fontWeight: 800,
        padding: "2px 8px",
        borderRadius: 99,
        background: positive ? C.emeraldDim : C.redDim,
        color: positive ? C.emerald : C.red,
      }}
    >
      {positive ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
      {positive ? `+${value}%` : `${value}%`}
    </span>
  );
}

function CategoryBadge({ category }: { category: string }) {
  const cfg =
    category === "subscription"
      ? { label: "Բաժանորդ.", color: C.sky, bg: C.skyDim }
      : category === "commission"
      ? { label: "Միջնորդավճար", color: C.amber, bg: C.amberDim }
      : { label: "Գովազդ", color: C.violet, bg: C.violetDim };
  return (
    <span
      style={{
        fontSize: 10,
        fontWeight: 800,
        padding: "2px 8px",
        borderRadius: 99,
        background: cfg.bg,
        color: cfg.color,
        letterSpacing: "0.02em",
      }}
    >
      {cfg.label}
    </span>
  );
}

function StatusBadge({ status }: { status: string }) {
  const isOk = ["completed", "active", "verified", "fully_paid"].includes(status);
  const isWarn = ["confirmed", "pending", "deposit_paid"].includes(status);
  const isBad = ["cancelled", "refunded"].includes(status);
  const labelMap: Record<string, string> = {
    completed: "Ավարտված",
    active: "Ակտիվ",
    verified: "Հաստատված",
    fully_paid: "Վճարված",
    confirmed: "Հաստատված է",
    pending: "Սպասման մեջ",
    deposit_paid: "Կանխավճար",
    cancelled: "Չեղարկված",
    refunded: "Վերադարձված",
    expired: "Ժամկետանց",
  };
  return (
    <span
      style={{
        fontSize: 10,
        fontWeight: 800,
        padding: "3px 8px",
        borderRadius: 99,
        background: isOk
          ? C.greenDim
          : isWarn
          ? C.amberDim
          : isBad
          ? C.redDim
          : "rgba(255,255,255,0.08)",
        color: isOk ? C.green : isWarn ? C.amber : isBad ? C.red : C.muted,
        whiteSpace: "nowrap",
      }}
    >
      {labelMap[status] || status || "—"}
    </span>
  );
}

function KindBadge({ kind }: { kind: string }) {
  const map: Record<string, { label: string; color: string; bg: string }> = {
    subscription: { label: "Պլան", color: C.sky, bg: C.skyDim },
    ad: { label: "Գովազդ", color: C.violet, bg: C.violetDim },
    booking: { label: "Ամրագրում", color: C.emerald, bg: C.emeraldDim },
    coin_gift: { label: "Coin Նվեր", color: C.amber, bg: C.amberDim },
    promo_redemption: { label: "Պրոմո կոդ", color: C.pink, bg: "rgba(249,168,212,0.16)" },
    business_signup: { label: "Նոր բիզնես", color: C.green, bg: C.greenDim },
  };
  const item = map[kind] || { label: kind, color: C.muted, bg: "rgba(255,255,255,0.07)" };
  return (
    <span
      style={{
        fontSize: 10,
        fontWeight: 800,
        padding: "3px 8px",
        borderRadius: 99,
        background: item.bg,
        color: item.color,
        whiteSpace: "nowrap",
      }}
    >
      {item.label}
    </span>
  );
}

/**
 * Executive Admin Overview Panel displaying full platform money flow,
 * site-owner earnings by individual service, business controls, and Excel export.
 */
export default function AdminOverviewPanel({
  businesses,
  authHeaders,
  onJumpToTab,
  onApproveBusiness,
  onDeleteBooking,
  onReloadAll,
  onNotify,
  autoRefreshEnabled = true,
  refreshSignal,
}: AdminOverviewPanelProps) {
  const apiUrl = getApiUrl();
  const [period, setPeriod] = useState<PeriodKey>("1m");
  const [customStart, setCustomStart] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().slice(0, 10);
  });
  const [customEnd, setCustomEnd] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [businessFilter, setBusinessFilter] = useState<string>("all");

  const [overview, setOverview] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [chartMode, setChartMode] = useState<"revenue" | "gmv">("revenue");
  const [serviceCatFilter, setServiceCatFilter] = useState<ServiceFilterCat>("all");
  const [selectedServiceKey, setSelectedServiceKey] = useState<string | null>(null);
  const [movementKind, setMovementKind] = useState<MovementFilterKind>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [bizSearch, setBizSearch] = useState<string>("");
  const [isBizPanelOpen, setIsBizPanelOpen] = useState<boolean>(true);
  const [ledgerPage, setLedgerPage] = useState<number>(1);
  const [exporting, setExporting] = useState<boolean>(false);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);

  const authHeadersRef = useRef(authHeaders);
  const onNotifyRef = useRef(onNotify);
  const activeFetchCountRef = useRef(0);
  const requestSeqRef = useRef(0);
  const lastRefreshSignalRef = useRef(refreshSignal);
  authHeadersRef.current = authHeaders;
  onNotifyRef.current = onNotify;

  const fetchOverview = useCallback(async (opts?: { silent?: boolean }) => {
    const silent = Boolean(opts?.silent);
    if (silent && activeFetchCountRef.current > 0) return;
    const reqSeq = ++requestSeqRef.current;
    activeFetchCountRef.current += 1;
    if (!silent) {
      setLoading(true);
    }
    try {
      const params: Record<string, string> = {
        period,
        businessId: businessFilter,
      };
      if (period === "custom") {
        params.startDate = customStart;
        params.endDate = customEnd;
      }
      const res = await axios.get(`${apiUrl}/admin/platform-overview`, {
        params,
        headers: authHeadersRef.current(),
      });
      if (res.data?.success && reqSeq === requestSeqRef.current) {
        setOverview(res.data.data);
      }
    } catch (err: any) {
      if (!silent) {
        onNotifyRef.current?.(
          err?.response?.data?.message || "Չհաջողվեց բեռնել հարթակի ֆինանսական ակնարկը",
          "error"
        );
      }
    } finally {
      activeFetchCountRef.current = Math.max(0, activeFetchCountRef.current - 1);
      if (!silent) {
        setLoading(false);
      }
    }
  }, [apiUrl, period, customStart, customEnd, businessFilter]);

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  // Sync silent overview updates when the parent admin dashboard triggers a refresh cycle.
  useEffect(() => {
    if (refreshSignal === undefined) return;
    if (refreshSignal !== lastRefreshSignalRef.current) {
      lastRefreshSignalRef.current = refreshSignal;
      fetchOverview({ silent: true });
    }
  }, [refreshSignal, fetchOverview]);

  // Standalone fallback auto-refresh if rendered without a parent refreshSignal coordinator.
  useEffect(() => {
    if (refreshSignal !== undefined || !autoRefreshEnabled) return;
    const runIfVisible = () => {
      if (typeof document !== "undefined" && document.hidden) return;
      fetchOverview({ silent: true });
    };
    const intervalId = window.setInterval(runIfVisible, 15000);
    const onVisibility = () => {
      if (!document.hidden) fetchOverview({ silent: true });
    };
    window.addEventListener("focus", runIfVisible);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", runIfVisible);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [refreshSignal, autoRefreshEnabled, fetchOverview]);

  useEffect(() => {
    setLedgerPage(1);
  }, [movementKind, selectedServiceKey, searchQuery, period, businessFilter]);

  const activePeriodLabel = useMemo(() => {
    const found = PERIOD_OPTIONS.find((p) => p.key === period);
    return found ? found.label : period;
  }, [period]);

  const businessFilterLabel = useMemo(() => {
    if (businessFilter === "all") return "Բոլոր բիզնեսները";
    return businesses.find((b) => b._id === businessFilter)?.name || "Ընտրված բիզնես";
  }, [businessFilter, businesses]);

  const handleExportExcel = () => {
    if (!overview) return;
    setExporting(true);
    try {
      const filename = downloadAdminExcelReport({
        overview,
        periodLabel: activePeriodLabel,
        businessFilterLabel,
      });
      onNotify?.(`Excel հաշվետվությունը ներբեռնվեց՝ ${filename}`, "success");
    } catch {
      onNotify?.("Չհաջողվեց ստեղծել Excel ֆայլը", "error");
    } finally {
      setExporting(false);
    }
  };

  const handleRevokePromoFromOverview = async (
    movementId: string,
    businessId: string,
    section: string,
    promoId?: string
  ) => {
    if (!confirm("Վստա՞հ եք, որ ցանկանում եք դադարեցնել այս գովազդային տեղադրումը:")) return;
    setBusyActionId(movementId);
    try {
      await axios.delete(`${apiUrl}/admin/ads/revoke`, {
        headers: authHeaders(),
        data: { businessId, section, promoId },
      });
      onNotify?.("Գովազդային տեղադրումը դադարեցվեց", "success");
      await fetchOverview();
      onReloadAll();
    } catch (err: any) {
      onNotify?.(err?.response?.data?.message || "Չհաջողվեց դադարեցնել գովազդը", "error");
    } finally {
      setBusyActionId(null);
    }
  };

  const handleApproveFromOverview = async (actionId: string, bizId: string) => {
    setBusyActionId(actionId);
    try {
      await onApproveBusiness(bizId);
      await fetchOverview();
    } finally {
      setBusyActionId(null);
    }
  };

  const handleDeleteBookingFromOverview = async (actionId: string, bookingId: string) => {
    setBusyActionId(actionId);
    try {
      await onDeleteBooking(bookingId);
      await fetchOverview();
    } finally {
      setBusyActionId(null);
    }
  };

  const adminRev = overview?.adminRevenue || {};
  const moneyFlow = overview?.siteMoneyFlow || {};
  const eco = overview?.ecosystemActivity || {};
  const snap = overview?.snapshot || {};
  const services: any[] = overview?.servicesBreakdown || [];
  const timeseries: any[] = overview?.timeseries || [];
  const byBusiness: any[] = overview?.byBusiness || [];
  const allMovements: any[] = overview?.movements || [];

  const filteredServices = useMemo(() => {
    const nonPackage = services.filter((s) => s.category !== "subscription" || Number(s.realizedRevenue || 0) > 0);
    if (serviceCatFilter === "all") return nonPackage;
    return nonPackage.filter((s) => s.category === serviceCatFilter);
  }, [services, serviceCatFilter]);

  const filteredBusinesses = useMemo(() => {
    const q = bizSearch.trim().toLowerCase();
    if (!q) return byBusiness;
    return byBusiness.filter(
      (b) =>
        String(b.name || "").toLowerCase().includes(q) ||
        String(b.city || "").toLowerCase().includes(q) ||
        String(b.plan || "").toLowerCase().includes(q)
    );
  }, [byBusiness, bizSearch]);

  const filteredMovements = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allMovements.filter((m) => {
      if (movementKind !== "all" && m.kind !== movementKind) return false;
      if (selectedServiceKey && m.serviceKey !== selectedServiceKey) return false;
      if (q) {
        const haystack = [
          m.businessName,
          m.serviceLabel,
          m.actorName,
          m.status,
          m.meta?.customerPhone,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [allMovements, movementKind, selectedServiceKey, searchQuery]);

  const pageSize = 20;
  const totalPages = Math.max(1, Math.ceil(filteredMovements.length / pageSize));
  const pagedMovements = filteredMovements.slice(
    (ledgerPage - 1) * pageSize,
    ledgerPage * pageSize
  );

  const selectedServiceLabel = useMemo(() => {
    if (!selectedServiceKey) return null;
    return services.find((s) => s.key === selectedServiceKey)?.label || selectedServiceKey;
  }, [selectedServiceKey, services]);

  const controlSelectStyle: React.CSSProperties = {
    background: C.surface,
    color: C.text,
    border: `1px solid ${C.border}`,
    borderRadius: 10,
    padding: "8px 12px",
    fontSize: 12,
    fontWeight: 600,
    outline: "none",
    cursor: "pointer",
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {/* ── TOP HEADER & RANGE FILTER BAR ── */}
      <div
        style={{
          background: C.surface,
          borderRadius: 16,
          padding: "18px 20px",
          border: `1px solid ${C.border}`,
          display: "flex",
          flexDirection: "column",
          gap: 14,
        }}
      >
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <div>
            <h2 style={{ fontSize: 19, fontWeight: 800, color: C.text, margin: 0 }}>
              Հարթակի Ակնարկ, Եկամուտներ և Ամբողջական Շարժ
            </h2>
            <p style={{ fontSize: 12, color: C.muted, margin: "4px 0 0" }}>
              Կայքի սեփականատիրոջ եկամուտները ըստ յուրաքանչյուր ծառայության, բոլոր գործարքների շարժը և ուղղակի վերահսկումը
            </p>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
            <select
              value={businessFilter}
              onChange={(e) => setBusinessFilter(e.target.value)}
              style={controlSelectStyle}
              title="Ֆիլտրել ըստ բիզնեսի"
            >
              <option value="all">Բոլոր բիզնեսները ({businesses.length})</option>
              {businesses.map((b) => (
                <option key={b._id} value={b._id}>
                  {b.name} {!b.verified ? "(Սպասող)" : ""}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => fetchOverview()}
              disabled={loading}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "8px 12px",
                borderRadius: 10,
                background: "rgba(255,255,255,0.06)",
                border: `1px solid ${C.border}`,
                color: C.text,
                fontSize: 12,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              <RefreshCw
                size={14}
                style={{
                  transform: loading ? "rotate(180deg)" : "none",
                  transition: "transform 0.35s ease",
                }}
              />
              Թարմացնել
            </button>

            <button
              type="button"
              onClick={handleExportExcel}
              disabled={!overview || exporting}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 7,
                padding: "9px 15px",
                borderRadius: 10,
                background: "linear-gradient(135deg, #10b981, #059669)",
                border: "none",
                color: "#fff",
                fontSize: 12,
                fontWeight: 800,
                cursor: !overview || exporting ? "not-allowed" : "pointer",
                opacity: !overview || exporting ? 0.65 : 1,
                boxShadow: "0 4px 16px rgba(16,185,129,0.28)",
              }}
            >
              <Download size={14} />
              <span>{exporting ? "Ստեղծվում է..." : "Ներբեռնել Excel (.xlsx)"}</span>
            </button>
          </div>
        </div>

        {/* Period chips + Custom Date Inputs */}
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
          }}
        >
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {PERIOD_OPTIONS.map((opt) => {
              const active = period === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setPeriod(opt.key)}
                  style={{
                    padding: "6px 12px",
                    borderRadius: 9,
                    border: active
                      ? "1px solid rgba(16,185,129,0.6)"
                      : `1px solid ${C.border}`,
                    background: active ? "rgba(16,185,129,0.22)" : C.cardDeep,
                    color: active ? C.emerald : C.muted,
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: "pointer",
                    transition: "all 0.15s ease",
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {period === "custom" && (
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                style={controlSelectStyle}
              />
              <span style={{ color: C.muted, fontSize: 12 }}>—</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                style={controlSelectStyle}
              />
            </div>
          )}
        </div>
      </div>

      {loading && !overview ? (
        <div
          style={{
            background: C.card,
            borderRadius: 16,
            padding: "64px 20px",
            border: `1px solid ${C.border}`,
            textAlign: "center",
            color: C.muted,
            fontSize: 13,
            fontWeight: 600,
          }}
        >
          Բեռնվում է հարթակի ֆինանսական և շարժի վերլուծությունը...
        </div>
      ) : (
        <>
          {/* ── 1. SITE OWNER EARNINGS CARDS ── */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
              gap: 14,
            }}
          >
            {/* Total Site Revenue */}
            <div
              style={{
                background: "linear-gradient(145deg, rgba(16,185,129,0.16), rgba(42,42,66,0.95))",
                borderRadius: 16,
                padding: "18px 20px",
                border: "1px solid rgba(52,211,153,0.32)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  marginBottom: 8,
                }}
              >
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 800,
                    color: C.emerald,
                    textTransform: "uppercase",
                    letterSpacing: "0.06em",
                  }}
                >
                  Իմ Ընդհանուր Եկամուտը ({activePeriodLabel})
                </span>
                <GrowthPill value={adminRev.growthPct} />
              </div>
              <div style={{ fontSize: 28, fontWeight: 900, color: "#fff", lineHeight: 1.1 }}>
                {fmtAmd(adminRev.totalRealized)}
              </div>
              <div style={{ fontSize: 11, color: C.muted, marginTop: 8, display: "flex", gap: 8, flexWrap: "wrap" }}>
                <span>Միջնորդավճար՝ <strong style={{ color: C.amber }}>{fmtAmd(adminRev.commissionsRealized)}</strong></span>
                <span>•</span>
                <span>Գովազդ՝ <strong style={{ color: C.violet }}>{fmtAmd(adminRev.adPlacementsRevenue)}</strong></span>
              </div>
              <div style={{ fontSize: 10, color: C.faint, marginTop: 4 }}>
                Նախորդ միջ.՝ {fmtAmd(adminRev.previousTotalRealized || 0)} • +սպասվող միջն.՝ {fmtAmd(adminRev.commissionsExpectedPipeline)}
              </div>
            </div>

            {/* Booking Commissions Revenue */}
            <div
              style={{
                background: "linear-gradient(145deg, rgba(252,211,77,0.10), rgba(42,42,66,0.96))",
                borderRadius: 16,
                padding: "18px 20px",
                border: "1px solid rgba(252,211,77,0.30)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  marginBottom: 8,
                }}
              >
                <span style={{ fontSize: 11, fontWeight: 800, color: C.amber, textTransform: "uppercase" }}>
                  Ամրագրումների Միջնորդավճար
                </span>
                <GrowthPill value={adminRev.commissionsGrowthPct} />
              </div>
              <div style={{ fontSize: 24, fontWeight: 900, color: C.text }}>
                {fmtAmd(adminRev.commissionsRealized)}
              </div>
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 6,
                  marginTop: 7,
                  fontSize: 10,
                  color: C.muted,
                }}
              >
                <span
                  style={{
                    padding: "2px 7px",
                    borderRadius: 6,
                    background: "rgba(255,255,255,0.06)",
                  }}
                >
                  Ավարտված՝ {fmtAmd(adminRev.commissionsFromCompleted || 0)}
                </span>
                <span
                  style={{
                    padding: "2px 7px",
                    borderRadius: 6,
                    background: C.emeraldDim,
                    color: C.emerald,
                  }}
                >
                  Կանխավճարից՝ {fmtAmd(adminRev.commissionsFromDeposits || 0)}
                </span>
                <span
                  style={{
                    padding: "2px 7px",
                    borderRadius: 6,
                    background: C.amberDim,
                    color: C.amber,
                  }}
                >
                  Սպասվող՝ +{fmtAmd(adminRev.commissionsExpectedPipeline || 0)}
                </span>
              </div>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  marginTop: 8,
                  gap: 8,
                }}
              >
                <span style={{ fontSize: 11, color: C.muted }}>
                  Ընդ. հաշվարկված՝ <strong style={{ color: C.text }}>{fmtAmd(adminRev.commissionsTotalProjected || 0)}</strong>
                  {period !== "all" &&
                    Number(adminRev.allTimeCommissionsTotal || 0) >
                      Number(adminRev.commissionsTotalProjected || 0) && (
                      <>
                        {" "}•{" "}
                        <button
                          type="button"
                          onClick={() => setPeriod("all")}
                          style={{
                            background: "none",
                            border: "none",
                            padding: 0,
                            color: C.amber,
                            fontSize: 11,
                            fontWeight: 700,
                            cursor: "pointer",
                            textDecoration: "underline",
                          }}
                        >
                          Ամբողջը՝ {fmtAmd(adminRev.allTimeCommissionsTotal)}
                        </button>
                      </>
                    )}
                </span>
                <button
                  type="button"
                  onClick={() => onJumpToTab("bookings")}
                  style={{
                    background: "none",
                    border: "none",
                    color: C.amber,
                    fontSize: 11,
                    fontWeight: 700,
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                  }}
                >
                  Բացել →
                </button>
              </div>
            </div>

            {/* Ad Placements Revenue */}
            <div
              style={{
                background: C.card,
                borderRadius: 16,
                padding: "18px 20px",
                border: `1px solid ${C.border}`,
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  marginBottom: 8,
                }}
              >
                <span style={{ fontSize: 11, fontWeight: 800, color: C.violet, textTransform: "uppercase" }}>
                  Գովազդային Ծառայություններից
                </span>
                <GrowthPill value={adminRev.adPlacementsGrowthPct} />
              </div>
              <div style={{ fontSize: 24, fontWeight: 900, color: C.text }}>
                {fmtAmd(adminRev.adPlacementsRevenue)}
              </div>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  marginTop: 10,
                }}
              >
                <span style={{ fontSize: 11, color: C.muted }}>
                  {fmtNum(adminRev.paidAdsCount)} գնում • {fmtNum(adminRev.adminGrantedAdsCount)} անվճար/ադմին
                </span>
                <button
                  type="button"
                  onClick={() => onJumpToTab("adsmanager")}
                  style={{
                    background: "none",
                    border: "none",
                    color: C.violet,
                    fontSize: 11,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  Գովազդ →
                </button>
              </div>
            </div>
          </div>

          {/* ── 2. WEBSITE GMV & OPERATIONAL ECOSYSTEM PULSE ── */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(175px, 1fr))",
              gap: 12,
            }}
          >
            <div
              style={{
                background: C.surface,
                borderRadius: 14,
                padding: "14px 16px",
                border: `1px solid ${C.border}`,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 6, color: C.muted, fontSize: 11, fontWeight: 700 }}>
                <Wallet size={13} color={C.emerald} />
                <span>Կայքի Շրջանառություն (GMV)</span>
              </div>
              <div style={{ fontSize: 18, fontWeight: 800, color: C.text, marginTop: 6 }}>
                {fmtAmd(moneyFlow.totalBookingGmv)}
              </div>
              <div style={{ fontSize: 11, color: C.faint, marginTop: 3 }}>
                Ավարտված՝ {fmtAmd(moneyFlow.realizedBookingGmv)}
              </div>
            </div>

            <div
              style={{
                background: C.surface,
                borderRadius: 14,
                padding: "14px 16px",
                border: `1px solid ${C.border}`,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 6, color: C.muted, fontSize: 11, fontWeight: 700 }}>
                <CreditCard size={13} color={C.sky} />
                <span>Օնլայն Կանխավճարներ</span>
              </div>
              <div style={{ fontSize: 18, fontWeight: 800, color: C.text, marginTop: 6 }}>
                {fmtAmd(moneyFlow.onlineCollectedDeposits)}
              </div>
              <div style={{ fontSize: 11, color: C.faint, marginTop: 3 }}>
                Սպասվող՝ {fmtAmd(moneyFlow.pendingBookingBalance)}
              </div>
            </div>

            <div
              style={{
                background: C.surface,
                borderRadius: 14,
                padding: "14px 16px",
                border: `1px solid ${C.border}`,
                cursor: "pointer",
              }}
              onClick={() => onJumpToTab("bookings")}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 6, color: C.muted, fontSize: 11, fontWeight: 700 }}>
                <CalendarDays size={13} color={C.amber} />
                <span>Ամրագրումներ ({activePeriodLabel})</span>
              </div>
              <div style={{ fontSize: 18, fontWeight: 800, color: C.text, marginTop: 6 }}>
                {fmtNum(eco.totalBookingsInRange)}
              </div>
              <div style={{ fontSize: 11, color: C.faint, marginTop: 3 }}>
                {fmtNum(eco.completedBookingsInRange)} ավարտ. • {fmtNum(eco.cancelledBookingsInRange)} չեղ.
              </div>
            </div>

            <div
              style={{
                background: C.surface,
                borderRadius: 14,
                padding: "14px 16px",
                border: `1px solid ${C.border}`,
                cursor: "pointer",
              }}
              onClick={() =>
                onJumpToTab("businesses", {
                  bizSubTab: snap.pendingBusinesses > 0 ? "pending" : "all",
                })
              }
            >
              <div style={{ display: "flex", alignItems: "center", gap: 6, color: C.muted, fontSize: 11, fontWeight: 700 }}>
                <Building2 size={13} color={C.violet} />
                <span>Բիզնեսներ</span>
              </div>
              <div style={{ fontSize: 18, fontWeight: 800, color: C.text, marginTop: 6 }}>
                {fmtNum(snap.totalBusinesses)}
                {snap.pendingBusinesses > 0 && (
                  <span style={{ fontSize: 11, color: C.amber, marginLeft: 8 }}>
                    ({snap.pendingBusinesses} սպասող)
                  </span>
                )}
              </div>
              <div style={{ fontSize: 11, color: C.faint, marginTop: 3 }}>
                {fmtNum(snap.verifiedBusinesses)} հաստատված • +{fmtNum(eco.newBusinessesInRange)} նոր
              </div>
            </div>

            <div
              style={{
                background: C.surface,
                borderRadius: 14,
                padding: "14px 16px",
                border: `1px solid ${C.border}`,
                cursor: "pointer",
              }}
              onClick={() => onJumpToTab("users")}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 6, color: C.muted, fontSize: 11, fontWeight: 700 }}>
                <Users size={13} color={C.pink} />
                <span>Օգտատերեր և Դիտում</span>
              </div>
              <div style={{ fontSize: 18, fontWeight: 800, color: C.text, marginTop: 6 }}>
                {fmtNum(snap.totalUsers)}
              </div>
              <div style={{ fontSize: 11, color: C.faint, marginTop: 3 }}>
                +{fmtNum(eco.newUsersInRange)} նոր • {fmtNum(eco.pageVisitsInRange)} դիտում
              </div>
            </div>

            <div
              style={{
                background: C.surface,
                borderRadius: 14,
                padding: "14px 16px",
                border: `1px solid ${C.border}`,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 6, color: C.muted, fontSize: 11, fontWeight: 700 }}>
                <Coins size={13} color={C.amber} />
                <span>Coin Նվերներ և Ակտիվ.</span>
              </div>
              <div style={{ fontSize: 18, fontWeight: 800, color: C.text, marginTop: 6 }}>
                {fmtNum(eco.totalCoinsGiftedInRange)} Coin
              </div>
              <div style={{ fontSize: 11, color: C.faint, marginTop: 3 }}>
                {fmtNum(eco.coinGiftsCountInRange)} նվեր • {fmtNum(eco.promoRedemptionsInRange)} պրոմո
              </div>
            </div>

            <div
              style={{
                background: C.surface,
                borderRadius: 14,
                padding: "14px 16px",
                border: `1px solid ${C.border}`,
                cursor: "pointer",
              }}
              onClick={() => onJumpToTab("reviews")}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 6, color: C.muted, fontSize: 11, fontWeight: 700 }}>
                <Flag size={13} color={snap.flaggedReviews > 0 ? C.red : C.emerald} />
                <span>Կարծիքներ և Ակտիվ Գով.</span>
              </div>
              <div style={{ fontSize: 18, fontWeight: 800, color: C.text, marginTop: 6 }}>
                {fmtNum(snap.liveActiveAds)} գովազդ
              </div>
              <div style={{ fontSize: 11, color: snap.flaggedReviews > 0 ? C.red : C.faint, marginTop: 3 }}>
                {fmtNum(snap.flaggedReviews)} բողոքված • {fmtNum(snap.totalReviews)} կարծիք
              </div>
            </div>
          </div>

          {/* ── 3. CHARTS & REVENUE BY SERVICE ── */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))",
              gap: 16,
            }}
          >
            {/* Left: Time-series Analytics Chart */}
            <div
              style={{
                background: C.card,
                borderRadius: 16,
                padding: "18px 20px",
                border: `1px solid ${C.border}`,
                display: "flex",
                flexDirection: "column",
                gap: 14,
              }}
            >
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                }}
              >
                <div>
                  <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: C.text }}>
                    Դրամական Շարժի Դինամիկա
                  </h3>
                  <p style={{ margin: "2px 0 0", fontSize: 11, color: C.muted }}>
                    Հարթակի եկամուտների և շրջանառության ժամանակային փոփոխությունը
                  </p>
                </div>

                <div style={{ display: "flex", gap: 6 }}>
                  <button
                    type="button"
                    onClick={() => setChartMode("revenue")}
                    style={{
                      padding: "6px 10px",
                      borderRadius: 8,
                      fontSize: 11,
                      fontWeight: 700,
                      border: "none",
                      cursor: "pointer",
                      background: chartMode === "revenue" ? C.emeraldDim : "rgba(255,255,255,0.05)",
                      color: chartMode === "revenue" ? C.emerald : C.muted,
                    }}
                  >
                    Կայքի Եկամուտ
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartMode("gmv")}
                    style={{
                      padding: "6px 10px",
                      borderRadius: 8,
                      fontSize: 11,
                      fontWeight: 700,
                      border: "none",
                      cursor: "pointer",
                      background: chartMode === "gmv" ? C.skyDim : "rgba(255,255,255,0.05)",
                      color: chartMode === "gmv" ? C.sky : C.muted,
                    }}
                  >
                    Կայքի Շրջանառություն (GMV)
                  </button>
                </div>
              </div>

              <div style={{ width: "100%", height: 290 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={timeseries} margin={{ top: 8, right: 10, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="admRevSub" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#7dd3fc" stopOpacity={0.4} />
                        <stop offset="95%" stopColor="#7dd3fc" stopOpacity={0.02} />
                      </linearGradient>
                      <linearGradient id="admRevComm" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#fcd34d" stopOpacity={0.4} />
                        <stop offset="95%" stopColor="#fcd34d" stopOpacity={0.02} />
                      </linearGradient>
                      <linearGradient id="admRevAd" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#c4b5fd" stopOpacity={0.45} />
                        <stop offset="95%" stopColor="#c4b5fd" stopOpacity={0.02} />
                      </linearGradient>
                      <linearGradient id="admGmvGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#34d399" stopOpacity={0.4} />
                        <stop offset="95%" stopColor="#34d399" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.07)" />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: C.muted, fontSize: 11 }}
                      axisLine={{ stroke: C.border }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: C.muted, fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      width={64}
                      tickFormatter={(v) =>
                        v >= 1000000
                          ? `${(v / 1000000).toFixed(1)}M`
                          : v >= 1000
                          ? `${Math.round(v / 1000)}k`
                          : `${v}`
                      }
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#181826",
                        borderColor: "rgba(255,255,255,0.14)",
                        borderRadius: 12,
                        color: C.text,
                        fontSize: 12,
                      }}
                      formatter={(val: any, name: any) => [
                        `֏${Number(val || 0).toLocaleString("en-US")}`,
                        String(name),
                      ]}
                    />
                    {chartMode === "revenue" ? (
                      <>
                        <Area
                          type="monotone"
                          dataKey="commissionsRevenue"
                          name="Միջնորդավճար"
                          stackId="1"
                          stroke="#fcd34d"
                          fill="url(#admRevComm)"
                          strokeWidth={2}
                          isAnimationActive={false}
                        />
                        <Area
                          type="monotone"
                          dataKey="adRevenue"
                          name="Գովազդներ"
                          stackId="1"
                          stroke="#c4b5fd"
                          fill="url(#admRevAd)"
                          strokeWidth={2}
                          isAnimationActive={false}
                        />
                      </>
                    ) : (
                      <>
                        <Area
                          type="monotone"
                          dataKey="bookingGmv"
                          name="Ընդ. GMV"
                          stroke="#34d399"
                          fill="url(#admGmvGrad)"
                          strokeWidth={2.2}
                          isAnimationActive={false}
                        />
                        <Area
                          type="monotone"
                          dataKey="collectedDeposits"
                          name="Կանխավճարներ"
                          stroke="#7dd3fc"
                          fill="url(#admRevSub)"
                          strokeWidth={2}
                          isAnimationActive={false}
                        />
                      </>
                    )}
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Right: Service-by-Service Revenue Breakdown */}
            <div
              style={{
                background: C.card,
                borderRadius: 16,
                padding: "18px 20px",
                border: `1px solid ${C.border}`,
                display: "flex",
                flexDirection: "column",
                gap: 12,
              }}
            >
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                }}
              >
                <div>
                  <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: C.text }}>
                    Եկամուտ Ըստ Յուրաքանչյուր Ծառայության
                  </h3>
                  <p style={{ margin: "2px 0 0", fontSize: 11, color: C.muted }}>
                    Սեղմեք ցանկացած ծառայության վրա՝ ստորև մատյանում զտելու համար
                  </p>
                </div>

                <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                  {(
                    [
                      ["all", "Բոլորը"],
                      ["commission", "Միջն."],
                      ["ad", "Գովազդ"],
                    ] as Array<[ServiceFilterCat, string]>
                  ).map(([k, lbl]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setServiceCatFilter(k)}
                      style={{
                        padding: "5px 9px",
                        borderRadius: 8,
                        border: "none",
                        fontSize: 11,
                        fontWeight: 700,
                        cursor: "pointer",
                        background:
                          serviceCatFilter === k
                            ? C.violetDim
                            : "rgba(255,255,255,0.05)",
                        color: serviceCatFilter === k ? C.violet : C.muted,
                      }}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                  maxHeight: 295,
                  overflowY: "auto",
                  paddingRight: 4,
                }}
              >
                {filteredServices.map((srv) => {
                  const isSelected = selectedServiceKey === srv.key;
                  const barColor =
                    srv.category === "subscription"
                      ? C.sky
                      : srv.category === "commission"
                      ? C.amber
                      : C.violet;
                  return (
                    <button
                      key={srv.key}
                      type="button"
                      onClick={() =>
                        setSelectedServiceKey((prev) =>
                          prev === srv.key ? null : srv.key
                        )
                      }
                      style={{
                        textAlign: "left",
                        width: "100%",
                        padding: "10px 12px",
                        borderRadius: 12,
                        background: isSelected ? "rgba(16,185,129,0.12)" : C.cardDeep,
                        border: isSelected
                          ? "1px solid rgba(52,211,153,0.55)"
                          : `1px solid ${C.border}`,
                        cursor: "pointer",
                        transition: "border-color 0.15s ease",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 8,
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                          <CategoryBadge category={srv.category} />
                          <span
                            style={{
                              fontSize: 12,
                              fontWeight: 700,
                              color: C.text,
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {srv.label}
                          </span>
                        </div>
                        <div style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                          <span
                            style={{
                              fontSize: 13,
                              fontWeight: 900,
                              color:
                                srv.realizedRevenue > 0
                                  ? C.emerald
                                  : srv.expectedPipelineRevenue > 0
                                  ? C.amber
                                  : C.muted,
                            }}
                          >
                            {srv.realizedRevenue > 0
                              ? fmtAmd(srv.realizedRevenue)
                              : srv.expectedPipelineRevenue > 0
                              ? `${fmtAmd(srv.expectedPipelineRevenue)} սպ.`
                              : fmtAmd(0)}
                          </span>
                        </div>
                      </div>

                      <div
                        style={{
                          marginTop: 7,
                          height: 5,
                          width: "100%",
                          borderRadius: 99,
                          background: "rgba(255,255,255,0.06)",
                          overflow: "hidden",
                        }}
                      >
                        <div
                          style={{
                            width: `${Math.min(100, Math.max(srv.sharePct, srv.realizedRevenue > 0 ? 4 : 0))}%`,
                            height: "100%",
                            borderRadius: 99,
                            background: barColor,
                          }}
                        />
                      </div>

                      <div
                        style={{
                          marginTop: 6,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          fontSize: 10,
                          color: C.muted,
                        }}
                      >
                        <span>
                          {fmtNum(srv.transactionsCount)} գործարք •{" "}
                          {fmtNum(srv.businessesCount)} բիզնես • {srv.sharePct}%
                          {srv.expectedPipelineRevenue > 0
                            ? ` • +${fmtAmd(srv.expectedPipelineRevenue)} սպասվող`
                            : ""}
                        </span>
                        <GrowthPill value={srv.growthPct} />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* ── 4. TOP CONTRIBUTING BUSINESSES + DIRECT CONTROLS ── */}
          <div
            style={{
              background: C.card,
              borderRadius: 16,
              padding: "18px 20px",
              border: `1px solid ${C.border}`,
              display: "flex",
              flexDirection: "column",
              gap: isBizPanelOpen ? 12 : 0,
            }}
          >
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 10,
              }}
            >
              <button
                type="button"
                onClick={() => setIsBizPanelOpen((prev) => !prev)}
                aria-expanded={isBizPanelOpen}
                style={{
                  background: "none",
                  border: "none",
                  padding: 0,
                  margin: 0,
                  textAlign: "left",
                  cursor: "pointer",
                  flex: "1 1 260px",
                  minWidth: 0,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                  <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: C.text }}>
                    Բիզնեսների Ֆինանսական Ներդրումը և Արագ Կառավարումը
                  </h3>
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 700,
                      padding: "2px 8px",
                      borderRadius: 99,
                      background: "rgba(255,255,255,0.06)",
                      color: C.muted,
                    }}
                  >
                    {fmtNum(filteredBusinesses.length)} բիզնես
                  </span>
                </div>
                <p style={{ margin: "2px 0 0", fontSize: 11, color: C.muted }}>
                  Որ բիզնեսը ինչքան է բերել կայքին (Միջնորդավճար + Գովազդ)
                </p>
              </button>

              <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                {isBizPanelOpen && (
                  <div style={{ position: "relative", minWidth: 220 }}>
                    <Search
                      size={13}
                      color={C.faint}
                      style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)" }}
                    />
                    <input
                      type="text"
                      value={bizSearch}
                      onChange={(e) => setBizSearch(e.target.value)}
                      placeholder="Փնտրել բիզնես կամ քաղաք..."
                      style={{
                        ...controlSelectStyle,
                        width: "100%",
                        paddingLeft: 30,
                      }}
                    />
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setIsBizPanelOpen((prev) => !prev)}
                  aria-expanded={isBizPanelOpen}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    padding: "7px 12px",
                    borderRadius: 10,
                    border: `1px solid ${C.border}`,
                    background: "rgba(255,255,255,0.05)",
                    color: C.text,
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                  }}
                >
                  <span>{isBizPanelOpen ? "Ծածկել" : "Բացել"}</span>
                  <ChevronDown
                    size={14}
                    style={{
                      transform: isBizPanelOpen ? "rotate(180deg)" : "rotate(0deg)",
                      transition: "transform 0.2s ease",
                    }}
                  />
                </button>
              </div>
            </div>

            {isBizPanelOpen && (
              <div
                style={{
                  maxHeight: 420,
                  overflowY: "auto",
                  overflowX: "auto",
                  overscrollBehavior: "contain",
                  paddingRight: 2,
                }}
              >
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                  <thead>
                    <tr style={{ color: C.muted, textAlign: "left" }}>
                      {[
                        { label: "Բիզնես", align: "left" as const },
                        { label: "Միջն. %", align: "left" as const },
                        { label: "Միջնորդավճար", align: "right" as const },
                        { label: "Գովազդ", align: "right" as const },
                        { label: "Կայքի Եկամուտ", align: "right" as const },
                        { label: "Շրջանառ. (GMV)", align: "right" as const },
                        { label: "Վերահսկում", align: "right" as const },
                      ].map((col) => (
                        <th
                          key={col.label}
                          style={{
                            padding: "8px 10px",
                            fontWeight: 700,
                            textAlign: col.align,
                            position: "sticky",
                            top: 0,
                            zIndex: 2,
                            background: C.card,
                            boxShadow: `inset 0 -1px 0 ${C.border}`,
                            whiteSpace: "nowrap",
                          }}
                        >
                          {col.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredBusinesses.map((b) => (
                    <tr
                      key={b.businessId}
                      style={{ borderBottom: `1px solid ${C.border}` }}
                    >
                      <td style={{ padding: "10px" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          <span style={{ fontWeight: 700, color: C.text }}>{b.name}</span>
                          {!b.verified && (
                            <span
                              style={{
                                fontSize: 9,
                                fontWeight: 800,
                                padding: "2px 6px",
                                borderRadius: 99,
                                background: C.amberDim,
                                color: C.amber,
                              }}
                            >
                              Սպասող
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: 10, color: C.faint }}>
                          {b.city || "—"} • {fmtNum(b.bookingsCount)} ամր. • {fmtNum(b.activeAdsCount)} ակտիվ գով.
                        </div>
                      </td>
                      <td style={{ padding: "10px" }}>
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 800,
                            padding: "3px 8px",
                            borderRadius: 99,
                            background: C.amberDim,
                            color: C.amber,
                          }}
                        >
                          {b.commissionRate}%
                        </span>
                      </td>
                      <td style={{ padding: "10px", textAlign: "right", color: C.amber }}>
                        {fmtAmd(b.commissionsEarned)}
                        {b.commissionsExpected > 0 && (
                          <div style={{ fontSize: 10, color: C.faint }}>
                            +{fmtAmd(b.commissionsExpected)} սպ.
                          </div>
                        )}
                      </td>
                      <td style={{ padding: "10px", textAlign: "right", color: C.violet }}>
                        {fmtAmd(b.adsPaid)}
                      </td>
                      <td style={{ padding: "10px", textAlign: "right", fontWeight: 900, color: C.emerald }}>
                        {fmtAmd(b.totalAdminRevenue)}
                        <div style={{ fontSize: 10, color: C.faint, fontWeight: 600 }}>
                          {b.sharePct}%
                        </div>
                      </td>
                      <td style={{ padding: "10px", textAlign: "right", color: C.muted }}>
                        {fmtAmd(b.bookingGmv)}
                      </td>
                      <td style={{ padding: "10px", textAlign: "right" }}>
                        <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                          {!b.verified && (
                            <button
                              type="button"
                              disabled={busyActionId === `apr-${b.businessId}`}
                              onClick={() => handleApproveFromOverview(`apr-${b.businessId}`, b.businessId)}
                              style={{
                                padding: "5px 9px",
                                borderRadius: 7,
                                border: "none",
                                background: C.greenDim,
                                color: C.green,
                                fontSize: 11,
                                fontWeight: 700,
                                cursor: "pointer",
                              }}
                              title="Հաստատել բիզնեսը"
                            >
                              Հաստատել
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setBusinessFilter((prev) =>
                                prev === b.businessId ? "all" : b.businessId
                              )
                            }
                            style={{
                              padding: "5px 9px",
                              borderRadius: 7,
                              border: `1px solid ${C.border}`,
                              background:
                                businessFilter === b.businessId
                                  ? C.emeraldDim
                                  : "rgba(255,255,255,0.04)",
                              color: businessFilter === b.businessId ? C.emerald : C.text,
                              fontSize: 11,
                              fontWeight: 700,
                              cursor: "pointer",
                            }}
                          >
                            {businessFilter === b.businessId ? "Հանել ֆիլտրը" : "Զտել"}
                          </button>
                          {b.slug && (
                            <a
                              href={`/menus/${b.slug}`}
                              target="_blank"
                              rel="noreferrer"
                              style={{
                                padding: 5,
                                borderRadius: 7,
                                color: C.muted,
                                background: "rgba(255,255,255,0.04)",
                                display: "inline-flex",
                              }}
                              title="Բացել կայքում"
                            >
                              <ExternalLink size={12} />
                            </a>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                    {filteredBusinesses.length === 0 && (
                      <tr>
                        <td colSpan={7} style={{ padding: "24px 10px", textAlign: "center", color: C.faint }}>
                          Բիզնեսներ չեն գտնվել
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* ── 5. FULL PLATFORM MOVEMENT LEDGER & CONTROL ── */}
          <div
            style={{
              background: C.card,
              borderRadius: 16,
              padding: "18px 20px",
              border: `1px solid ${C.border}`,
              display: "flex",
              flexDirection: "column",
              gap: 14,
            }}
          >
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 10,
              }}
            >
              <div>
                <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: C.text }}>
                  Կայքի Ամբողջ Շարժի Մատյան ({fmtNum(filteredMovements.length)})
                </h3>
                <p style={{ margin: "2px 0 0", fontSize: 11, color: C.muted }}>
                  Յուրաքանչյուր գովազդ, ամրագրում, Coin նվեր և նոր բիզնես իրական ժամանակում
                </p>
              </div>

              <div style={{ position: "relative", minWidth: 250 }}>
                <Search
                  size={13}
                  color={C.faint}
                  style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)" }}
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Փնտրել բիզնես, հաճախորդ, ծառայություն..."
                  style={{
                    ...controlSelectStyle,
                    width: "100%",
                    paddingLeft: 30,
                  }}
                />
              </div>
            </div>

            {/* Kind Filter Pills + Selected Service Chip */}
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
              {(
                [
                  ["all", "Բոլոր շարժերը"],
                  ["booking", "Ամրագրումներ"],
                  ["ad", "Գովազդներ"],
                  ["coin_gift", "Coin Նվերներ"],
                  ["business_signup", "Նոր բիզնեսներ"],
                ] as Array<[MovementFilterKind, string]>
              ).map(([k, lbl]) => {
                const active = movementKind === k;
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setMovementKind(k)}
                    style={{
                      padding: "6px 11px",
                      borderRadius: 9,
                      border: active
                        ? "1px solid rgba(196,181,253,0.45)"
                        : `1px solid ${C.border}`,
                      background: active ? C.violetDim : C.cardDeep,
                      color: active ? C.violet : C.muted,
                      fontSize: 11,
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    {lbl}
                  </button>
                );
              })}

              {selectedServiceLabel && (
                <button
                  type="button"
                  onClick={() => setSelectedServiceKey(null)}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    padding: "6px 10px",
                    borderRadius: 9,
                    border: "1px solid rgba(52,211,153,0.5)",
                    background: C.emeraldDim,
                    color: C.emerald,
                    fontSize: 11,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  <span>Ծառայություն՝ {selectedServiceLabel}</span>
                  <XCircle size={13} />
                </button>
              )}
            </div>

            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                <thead>
                  <tr style={{ borderBottom: `1px solid ${C.border}`, color: C.muted, textAlign: "left" }}>
                    <th style={{ padding: "8px 10px", fontWeight: 700 }}>Ամսաթիվ</th>
                    <th style={{ padding: "8px 10px", fontWeight: 700 }}>Տեսակ</th>
                    <th style={{ padding: "8px 10px", fontWeight: 700 }}>Բիզնես</th>
                    <th style={{ padding: "8px 10px", fontWeight: 700 }}>Ծառայություն / Գործարք</th>
                    <th style={{ padding: "8px 10px", fontWeight: 700 }}>Կողմ / Հաճախորդ</th>
                    <th style={{ padding: "8px 10px", fontWeight: 700 }}>Կարգավիճակ</th>
                    <th style={{ padding: "8px 10px", fontWeight: 700, textAlign: "right" }}>Ծավալ (GMV)</th>
                    <th style={{ padding: "8px 10px", fontWeight: 700, textAlign: "right" }}>Իմ Եկամուտը</th>
                    <th style={{ padding: "8px 10px", fontWeight: 700, textAlign: "right" }}>Կառավարում</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedMovements.map((m) => (
                    <tr key={m.id} style={{ borderBottom: `1px solid ${C.border}` }}>
                      <td style={{ padding: "9px 10px", color: C.muted, whiteSpace: "nowrap", fontSize: 11 }}>
                        {fmtDateShort(m.date)}
                      </td>
                      <td style={{ padding: "9px 10px" }}>
                        <KindBadge kind={m.kind} />
                      </td>
                      <td style={{ padding: "9px 10px", fontWeight: 700, color: C.text }}>
                        <button
                          type="button"
                          onClick={() =>
                            setBusinessFilter((prev) =>
                              prev === m.businessId ? "all" : m.businessId
                            )
                          }
                          style={{
                            background: "none",
                            border: "none",
                            padding: 0,
                            color: C.text,
                            fontWeight: 700,
                            cursor: "pointer",
                            textAlign: "left",
                          }}
                          title="Զտել ըստ այս բիզնեսի"
                        >
                          {m.businessName}
                        </button>
                      </td>
                      <td style={{ padding: "9px 10px", color: C.text, maxWidth: 260 }}>
                        <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {m.serviceLabel}
                        </div>
                        {m.kind === "ad" && m.meta?.durationDays && (
                          <div style={{ fontSize: 10, color: C.faint }}>
                            {m.meta.durationDays} օր • {m.meta.impressions || 0} դիտում • {m.meta.clicks || 0} սեղմում
                          </div>
                        )}
                      </td>
                      <td style={{ padding: "9px 10px", color: C.muted, fontSize: 11 }}>
                        <div>{m.actorName || "—"}</div>
                        {m.meta?.customerPhone && (
                          <div style={{ fontSize: 10, color: C.faint }}>{m.meta.customerPhone}</div>
                        )}
                      </td>
                      <td style={{ padding: "9px 10px" }}>
                        <StatusBadge status={m.status} />
                      </td>
                      <td style={{ padding: "9px 10px", textAlign: "right", color: C.muted }}>
                        {m.kind === "coin_gift"
                          ? `${fmtNum(m.grossAmount)} Coin`
                          : fmtAmd(m.grossAmount)}
                      </td>
                      <td style={{ padding: "9px 10px", textAlign: "right" }}>
                        <span
                          style={{
                            fontWeight: 900,
                            color: m.adminRevenue > 0 ? C.emerald : C.faint,
                          }}
                        >
                          {fmtAmd(m.adminRevenue)}
                        </span>
                        {m.expectedAdminRevenue > 0 && (
                          <div style={{ fontSize: 10, color: C.amber }}>
                            +{fmtAmd(m.expectedAdminRevenue)} սպ.
                          </div>
                        )}
                        {typeof m.commissionRate === "number" && (
                          <div style={{ fontSize: 10, color: C.faint }}>{m.commissionRate}%</div>
                        )}
                      </td>
                      <td style={{ padding: "9px 10px", textAlign: "right" }}>
                        <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                          {m.kind === "ad" && m.status === "active" && m.meta?.promoType && (
                            <button
                              type="button"
                              disabled={busyActionId === m.id}
                              onClick={() =>
                                handleRevokePromoFromOverview(
                                  m.id,
                                  m.businessId,
                                  m.meta.promoType,
                                  m.meta.promoId
                                )
                              }
                              style={{
                                padding: "4px 8px",
                                borderRadius: 7,
                                border: "none",
                                background: C.redDim,
                                color: C.red,
                                fontSize: 10,
                                fontWeight: 700,
                                cursor: "pointer",
                              }}
                              title="Անջատել գովազդը"
                            >
                              Անջատել
                            </button>
                          )}

                          {m.kind === "booking" && m.meta?.bookingId && (
                            <button
                              type="button"
                              disabled={busyActionId === m.id}
                              onClick={() => handleDeleteBookingFromOverview(m.id, m.meta.bookingId)}
                              style={{
                                padding: 5,
                                borderRadius: 7,
                                border: "none",
                                background: C.redDim,
                                color: C.red,
                                cursor: "pointer",
                                display: "inline-flex",
                              }}
                              title="Ջնջել ամրագրումը"
                            >
                              <Trash2 size={12} />
                            </button>
                          )}

                          {m.kind === "business_signup" && m.status === "pending" && (
                            <button
                              type="button"
                              disabled={busyActionId === m.id}
                              onClick={() => handleApproveFromOverview(m.id, m.businessId)}
                              style={{
                                padding: "4px 8px",
                                borderRadius: 7,
                                border: "none",
                                background: C.greenDim,
                                color: C.green,
                                fontSize: 10,
                                fontWeight: 700,
                                cursor: "pointer",
                              }}
                            >
                              Հաստատել
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() =>
                              onJumpToTab(
                                m.kind === "ad"
                                  ? "adsmanager"
                                  : m.kind === "subscription" || m.kind === "promo_redemption"
                                  ? "subscriptions"
                                  : m.kind === "booking"
                                  ? "bookings"
                                  : "businesses"
                              )
                            }
                            style={{
                              padding: "4px 8px",
                              borderRadius: 7,
                              border: `1px solid ${C.border}`,
                              background: "rgba(255,255,255,0.04)",
                              color: C.muted,
                              fontSize: 10,
                              fontWeight: 700,
                              cursor: "pointer",
                            }}
                          >
                            Բաժին →
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {pagedMovements.length === 0 && (
                    <tr>
                      <td colSpan={9} style={{ padding: "28px 10px", textAlign: "center", color: C.faint }}>
                        Ընտրված ֆիլտրերով շարժ չկա
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  paddingTop: 6,
                }}
              >
                <span style={{ fontSize: 11, color: C.muted }}>
                  Էջ {ledgerPage} / {totalPages} • Ցուցադրված՝ {pagedMovements.length} /{" "}
                  {filteredMovements.length}
                </span>
                <div style={{ display: "flex", gap: 6 }}>
                  <button
                    type="button"
                    disabled={ledgerPage <= 1}
                    onClick={() => setLedgerPage((p) => Math.max(1, p - 1))}
                    style={{
                      ...controlSelectStyle,
                      opacity: ledgerPage <= 1 ? 0.4 : 1,
                    }}
                  >
                    ← Նախորդ
                  </button>
                  <button
                    type="button"
                    disabled={ledgerPage >= totalPages}
                    onClick={() => setLedgerPage((p) => Math.min(totalPages, p + 1))}
                    style={{
                      ...controlSelectStyle,
                      opacity: ledgerPage >= totalPages ? 0.4 : 1,
                    }}
                  >
                    Հաջորդ →
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
