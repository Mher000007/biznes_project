"use client";

import React, { useCallback, useEffect, useState } from "react";
import axios from "axios";
import {
  Activity,
  Ban,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  ExternalLink,
  Eye,
  EyeOff,
  History,
  KeyRound,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCog,
  UserPlus,
  Users,
} from "lucide-react";
import { getApiUrl } from "@/lib/utils";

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
};

const CATEGORY_LABELS: Record<string, string> = {
  all: "Բոլոր բաժինները",
  auth: "Մուտքեր և Սեսիաներ",
  ads: "Գովազդներ և Սլայդերներ",
  business: "Բիզնեսներ և Քարտեզ",
  booking: "Ամրագրումներ",
  review: "Կարծիքներ և Բողոքներ",
  promo: "Պրոմո կոդեր",
  notification: "Ծանուցումներ",
  hero: "Հերո Նկարներ/Վիդեո",
  subscription: "Պլաններ / Նվերներ",
  user: "Օգտատերեր և Միավորներ",
  staff: "Աշխատակիցների հսկողություն",
};

interface StaffUser {
  _id: string;
  name: string;
  email: string;
  username?: string;
  phone?: string;
  staffTitle?: string;
  staffAccessEnabled: boolean;
  lastLoginAt?: string;
  lastLoginIp?: string;
  lastLoginUserAgent?: string;
  activeSessionsCount?: number;
  actionsCount?: number;
  lastActionAt?: string;
  createdAt: string;
}

interface AuditEntry {
  _id: string;
  action: string;
  category?: string;
  performedBy?: {
    _id: string;
    name: string;
    email: string;
    role: string;
    staffTitle?: string;
  } | string;
  performedByName?: string;
  performedByEmail?: string;
  performedByRole?: string;
  targetType: string;
  targetName?: string;
  summary?: string;
  ipAddress?: string;
  details?: Record<string, any>;
  createdAt: string;
}

export interface AdminStaffAuditPanelProps {
  authHeaders: () => Record<string, string | undefined>;
  refreshSignal?: number;
  onNotify?: (message: string, type?: "success" | "error") => void;
}

function fmtDateTime(iso?: string | null): string {
  if (!iso) return "Երբեք";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

function generateStrongPassword(): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const digits = "23456789";
  const symbols = "!@#$%&*";
  const pick = (set: string) => set[Math.floor(Math.random() * set.length)];
  const raw = [
    pick(upper),
    pick(upper),
    pick(digits),
    pick(digits),
    pick(symbols),
    pick(lower),
    pick(lower),
    pick(lower),
    pick(digits),
    pick(upper),
  ];
  return raw.sort(() => Math.random() - 0.5).join("");
}

export default function AdminStaffAuditPanel({
  authHeaders,
  refreshSignal,
  onNotify,
}: AdminStaffAuditPanelProps) {
  const API = getApiUrl();
  const [subTab, setSubTab] = useState<"staff" | "audit">("staff");
  const [staffList, setStaffList] = useState<StaffUser[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([]);
  const [auditActors, setAuditActors] = useState<any[]>([]);
  const [auditSummary, setAuditSummary] = useState({
    staffActionsToday: 0,
    adminActionsToday: 0,
    loginsToday: 0,
    totalReturned: 0,
  });
  const [loading, setLoading] = useState(true);
  const [copiedPortalUrl, setCopiedPortalUrl] = useState(false);

  // New staff form
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newName, setNewName] = useState("");
  const [newTitle, setNewTitle] = useState("Մենեջեր");
  const [newEmail, setNewEmail] = useState("");
  const [newUsername, setNewUsername] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showNewPw, setShowNewPw] = useState(false);
  const [creating, setCreating] = useState(false);

  // Edit staff modal/drawer
  const [editingStaff, setEditingStaff] = useState<StaffUser | null>(null);
  const [editName, setEditName] = useState("");
  const [editTitle, setEditTitle] = useState("");
  const [editPassword, setEditPassword] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  // Audit filters
  const [roleFilter, setRoleFilter] = useState<"all" | "staff" | "admin">("all");
  const [performerFilter, setPerformerFilter] = useState<string>("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [auditSearch, setAuditSearch] = useState<string>("");

  const authRef = React.useRef(authHeaders);
  const notifyRef = React.useRef(onNotify);
  const lastSignalRef = React.useRef(refreshSignal);
  authRef.current = authHeaders;
  notifyRef.current = onNotify;

  const fetchData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const h = authRef.current();
      const [staffRes, auditRes] = await Promise.all([
        axios.get(`${API}/admin/staff`, { headers: h }),
        axios.get(`${API}/admin/audit-logs`, {
          headers: h,
          params: {
            role: roleFilter,
            category: categoryFilter,
            performerId: performerFilter || undefined,
            search: auditSearch.trim() || undefined,
            limit: 150,
          },
        }),
      ]);

      if (staffRes.data?.success) {
        setStaffList(staffRes.data.data || []);
      }
      if (auditRes.data?.success && auditRes.data.data) {
        setAuditLogs(auditRes.data.data.logs || []);
        setAuditSummary(
          auditRes.data.data.summary || {
            staffActionsToday: 0,
            adminActionsToday: 0,
            loginsToday: 0,
            totalReturned: 0,
          }
        );
        setAuditActors(auditRes.data.data.actors || []);
      }
    } catch (err: any) {
      if (!silent) {
        notifyRef.current?.(
          err?.response?.data?.message || "Չհաջողվեց բեռնել աշխատակիցների և աուդիտի տվյալները։",
          "error"
        );
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, [API, roleFilter, categoryFilter, performerFilter, auditSearch]);

  useEffect(() => {
    fetchData(false);
  }, [fetchData]);

  useEffect(() => {
    if (refreshSignal === undefined) return;
    if (refreshSignal !== lastSignalRef.current) {
      lastSignalRef.current = refreshSignal;
      fetchData(true);
    }
  }, [refreshSignal, fetchData]);

  const handleCopyStaffPortal = () => {
    if (typeof window === "undefined") return;
    const url = `${window.location.origin}/staff-admin`;
    navigator.clipboard.writeText(url).catch(() => { });
    setCopiedPortalUrl(true);
    setTimeout(() => setCopiedPortalUrl(false), 2000);
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await axios.post(
        `${API}/admin/staff`,
        {
          name: newName.trim(),
          staffTitle: newTitle.trim() || "Մենեջեր",
          email: newEmail.trim(),
          username: newUsername.trim() || undefined,
          password: newPassword,
        },
        { headers: authRef.current() }
      );
      if (res.data?.success) {
        notifyRef.current?.(res.data.message || "Աշխատակիցը գրանցվեց։", "success");
        setNewName("");
        setNewTitle("Մենեջեր");
        setNewEmail("");
        setNewUsername("");
        setNewPassword("");
        setShowCreateForm(false);
        fetchData(true);
      }
    } catch (err: any) {
      notifyRef.current?.(
        err?.response?.data?.message || "Չհաջողվեց գրանցել աշխատակցին։",
        "error"
      );
    } finally {
      setCreating(false);
    }
  };

  const handleToggleAccess = async (staff: StaffUser) => {
    const nextEnabled = !staff.staffAccessEnabled;
    if (
      !nextEnabled &&
      !confirm(
        `Արգելափակե՞լ «${staff.name}»-ի մուտքը և անջատել բոլոր ակտիվ սեսիաները։`
      )
    ) {
      return;
    }
    try {
      await axios.patch(
        `${API}/admin/staff/${staff._id}`,
        { staffAccessEnabled: nextEnabled },
        { headers: authRef.current() }
      );
      notifyRef.current?.(
        nextEnabled
          ? `«${staff.name}»-ի մուտքը վերաբացվեց։`
          : `«${staff.name}»-ի մուտքն արգելափակվեց։`,
        "success"
      );
      fetchData(true);
    } catch (err: any) {
      notifyRef.current?.(
        err?.response?.data?.message || "Չհաջողվեց փոխել մուտքի կարգավիճակը։",
        "error"
      );
    }
  };

  const handleForceLogout = async (staff: StaffUser) => {
    if (!confirm(`Անջատե՞լ «${staff.name}»-ի բոլոր բաց սեսիաները։`)) return;
    try {
      const res = await axios.post(
        `${API}/admin/staff/${staff._id}/force-logout`,
        {},
        { headers: authRef.current() }
      );
      notifyRef.current?.(res.data?.message || "Սեսիաներն անջատված են։", "success");
      fetchData(true);
    } catch (err: any) {
      notifyRef.current?.(
        err?.response?.data?.message || "Սեսիաներն անջատել չհաջողվեց։",
        "error"
      );
    }
  };

  const handleDeleteStaff = async (staff: StaffUser) => {
    if (
      !confirm(
        `Վստա՞հ եք, որ ցանկանում եք ամբողջությամբ հեռացնել աշխատակից «${staff.name}»-ին։ Աուդիտի պատմությունը կպահպանվի։`
      )
    ) {
      return;
    }
    try {
      await axios.delete(`${API}/admin/staff/${staff._id}`, {
        headers: authRef.current(),
      });
      notifyRef.current?.(`«${staff.name}» հաշիվը հեռացված է։`, "success");
      fetchData(true);
    } catch (err: any) {
      notifyRef.current?.(
        err?.response?.data?.message || "Չհաջողվեց հեռացնել աշխատակցին։",
        "error"
      );
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStaff) return;
    setSavingEdit(true);
    try {
      await axios.patch(
        `${API}/admin/staff/${editingStaff._id}`,
        {
          name: editName.trim(),
          staffTitle: editTitle.trim(),
          ...(editPassword.length > 0 ? { password: editPassword } : {}),
        },
        { headers: authRef.current() }
      );
      notifyRef.current?.("Աշխատակցի տվյալները թարմացվեցին։", "success");
      setEditingStaff(null);
      setEditPassword("");
      fetchData(true);
    } catch (err: any) {
      notifyRef.current?.(
        err?.response?.data?.message || "Չհաջողվեց պահպանել փոփոխությունները։",
        "error"
      );
    } finally {
      setSavingEdit(false);
    }
  };

  const activeStaffCount = staffList.filter((s) => s.staffAccessEnabled).length;
  const totalSessions = staffList.reduce((acc, s) => acc + (s.activeSessionsCount || 0), 0);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {/* Header */}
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
          <h2 style={{ fontSize: 19, fontWeight: 900, color: C.text, margin: 0, display: "flex", alignItems: "center", gap: 8 }}>
            <UserCog size={20} color={C.violet} />
            <span>Թիմի Կառավարում, Մուտքի Հսկողություն և Աուդիտ</span>
          </h2>
          <p style={{ fontSize: 12, color: C.muted, margin: "4px 0 0" }}>
            Գրանցեք աշխատակիցներին, վերահսկեք նրանց մուտքը առանձին `/staff-admin` վահանակ և հետևեք յուրաքանչյուր գործողությանը։
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={() => fetchData(false)}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              padding: "8px 12px",
              borderRadius: 10,
              border: `1px solid ${C.border}`,
              background: "rgba(255,255,255,0.05)",
              color: C.text,
              fontSize: 12,
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            <RefreshCw size={13} style={{ animation: loading ? "spin 1s linear infinite" : "none" }} />
            <span>Թարմացնել</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSubTab("staff");
              setShowCreateForm((v) => !v);
            }}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              padding: "9px 14px",
              borderRadius: 10,
              border: "none",
              background: "linear-gradient(135deg, #10b981, #059669)",
              color: "#fff",
              fontSize: 12,
              fontWeight: 800,
              cursor: "pointer",
              boxShadow: "0 6px 18px rgba(16,185,129,0.28)",
            }}
          >
            <UserPlus size={14} />
            <span>Գրանցել Աշխատակից</span>
          </button>
        </div>
      </div>

      {/* Staff Portal Address Banner */}
      <div
        style={{
          background: "linear-gradient(135deg, rgba(139,92,246,0.14), rgba(16,185,129,0.1))",
          border: "1px solid rgba(167,139,250,0.26)",
          borderRadius: 14,
          padding: "12px 16px",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
          <ShieldCheck size={18} color={C.emerald} style={{ flexShrink: 0 }} />
          <div style={{ fontSize: 12, color: C.text, lineHeight: 1.45 }}>
            <strong>Աշխատակիցների առանձին մուտքի հասցեն՝ </strong>
            <code
              style={{
                background: "rgba(0,0,0,0.3)",
                padding: "2px 8px",
                borderRadius: 6,
                color: C.emerald,
                fontWeight: 700,
              }}
            >
              /staff-admin
            </code>
            <span style={{ color: C.muted, marginLeft: 8 }}>
              • Այնտեղից ֆինանսական ակնարկը, եկամուտները, օգտատերերի ջնջումը և աուդիտը լիովին փակ են։
            </span>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button
            type="button"
            onClick={handleCopyStaffPortal}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
              padding: "6px 11px",
              borderRadius: 8,
              border: `1px solid ${C.border}`,
              background: "rgba(0,0,0,0.28)",
              color: copiedPortalUrl ? C.emerald : C.text,
              fontSize: 11,
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            {copiedPortalUrl ? <Check size={12} /> : <Copy size={12} />}
            <span>{copiedPortalUrl ? "Պատճենվեց" : "Պատճենել հղումը"}</span>
          </button>
          <a
            href="/staff-admin"
            target="_blank"
            rel="noreferrer"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
              padding: "6px 11px",
              borderRadius: 8,
              border: `1px solid ${C.border}`,
              background: "rgba(255,255,255,0.06)",
              color: C.violet,
              fontSize: 11,
              fontWeight: 700,
              textDecoration: "none",
            }}
          >
            <span>Բացել</span>
            <ExternalLink size={12} />
          </a>
        </div>
      </div>

      {/* KPI Row */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
          gap: 12,
        }}
      >
        <div style={{ background: C.card, borderRadius: 14, padding: "14px 16px", border: `1px solid ${C.border}` }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: C.muted, textTransform: "uppercase" }}>Աշխատակիցներ</div>
          <div style={{ fontSize: 24, fontWeight: 900, color: C.violet, marginTop: 4 }}>{staffList.length}</div>
          <div style={{ fontSize: 11, color: C.emerald, marginTop: 2 }}>{activeStaffCount} ակտիվ • {staffList.length - activeStaffCount} արգելափակված</div>
        </div>
        <div style={{ background: C.card, borderRadius: 14, padding: "14px 16px", border: `1px solid ${C.border}` }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: C.muted, textTransform: "uppercase" }}>Ակտիվ Սեսիաներ</div>
          <div style={{ fontSize: 24, fontWeight: 900, color: C.emerald, marginTop: 4 }}>{totalSessions}</div>
          <div style={{ fontSize: 11, color: C.faint, marginTop: 2 }}>Աշխատակիցների բաց մուտքեր</div>
        </div>
        <div style={{ background: C.card, borderRadius: 14, padding: "14px 16px", border: `1px solid ${C.border}` }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: C.muted, textTransform: "uppercase" }}>Աշխատակիցներն Այսօր</div>
          <div style={{ fontSize: 24, fontWeight: 900, color: C.sky, marginTop: 4 }}>{auditSummary.staffActionsToday}</div>
          <div style={{ fontSize: 11, color: C.faint, marginTop: 2 }}>Գործողություն կատարած</div>
        </div>
        <div style={{ background: C.card, borderRadius: 14, padding: "14px 16px", border: `1px solid ${C.border}` }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: C.muted, textTransform: "uppercase" }}>Մուտքեր Այսօր</div>
          <div style={{ fontSize: 24, fontWeight: 900, color: C.amber, marginTop: 4 }}>{auditSummary.loginsToday}</div>
          <div style={{ fontSize: 11, color: C.faint, marginTop: 2 }}>Ադմին + Աշխատակիցներ</div>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div
        style={{
          display: "inline-flex",
          background: "rgba(255,255,255,0.05)",
          borderRadius: 12,
          padding: 4,
          gap: 4,
          width: "fit-content",
        }}
      >
        <button
          type="button"
          onClick={() => setSubTab("staff")}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            padding: "8px 16px",
            borderRadius: 9,
            border: "none",
            cursor: "pointer",
            fontSize: 12,
            fontWeight: 700,
            background: subTab === "staff" ? C.violetDim : "transparent",
            color: subTab === "staff" ? C.violet : C.muted,
          }}
        >
          <Users size={14} />
          <span>Աշխատակիցներ ({staffList.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab("audit")}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            padding: "8px 16px",
            borderRadius: 9,
            border: "none",
            cursor: "pointer",
            fontSize: 12,
            fontWeight: 700,
            background: subTab === "audit" ? C.emeraldDim : "transparent",
            color: subTab === "audit" ? C.emerald : C.muted,
          }}
        >
          <History size={14} />
          <span>Ով ինչ է արել (Աուդիտ • {auditLogs.length})</span>
        </button>
      </div>

      {/* STAFF TAB */}
      {subTab === "staff" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {showCreateForm && (
            <form
              onSubmit={handleCreateStaff}
              style={{
                background: C.card,
                border: "1px solid rgba(52,211,153,0.3)",
                borderRadius: 16,
                padding: 20,
                display: "flex",
                flexDirection: "column",
                gap: 14,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: C.text, display: "flex", alignItems: "center", gap: 8 }}>
                  <Plus size={16} color={C.emerald} />
                  <span>Նոր Աշխատակցի Գրանցում</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setShowCreateForm(false)}
                  style={{
                    background: "rgba(255,255,255,0.06)",
                    border: "none",
                    borderRadius: 8,
                    color: C.muted,
                    padding: "5px 10px",
                    fontSize: 11,
                    cursor: "pointer",
                  }}
                >
                  Փակել
                </button>
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
                  gap: 12,
                }}
              >
                <div>
                  <label style={{ display: "block", fontSize: 11, fontWeight: 700, color: C.muted, marginBottom: 5 }}>
                    Անուն Ազգանուն *
                  </label>
                  <input
                    required
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="օր․ Արամ Պետրոսյան"
                    style={{
                      width: "100%",
                      background: C.surface,
                      border: `1px solid ${C.border}`,
                      borderRadius: 10,
                      padding: "9px 12px",
                      color: C.text,
                      fontSize: 13,
                      outline: "none",
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: 11, fontWeight: 700, color: C.muted, marginBottom: 5 }}>
                    Պաշտոն / Բաժին
                  </label>
                  <input
                    type="text"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="օր․ Մենեջեր / Մոդերատոր"
                    style={{
                      width: "100%",
                      background: C.surface,
                      border: `1px solid ${C.border}`,
                      borderRadius: 10,
                      padding: "9px 12px",
                      color: C.text,
                      fontSize: 13,
                      outline: "none",
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: 11, fontWeight: 700, color: C.muted, marginBottom: 5 }}>
                    Էլ. փոստ (Մուտքի համար) *
                  </label>
                  <input
                    required
                    type="email"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="staff@treeo.am"
                    style={{
                      width: "100%",
                      background: C.surface,
                      border: `1px solid ${C.border}`,
                      borderRadius: 10,
                      padding: "9px 12px",
                      color: C.text,
                      fontSize: 13,
                      outline: "none",
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: 11, fontWeight: 700, color: C.muted, marginBottom: 5 }}>
                    Օգտանուն (ոչ պարտադիր)
                  </label>
                  <input
                    type="text"
                    value={newUsername}
                    onChange={(e) => setNewUsername(e.target.value)}
                    placeholder="aram_manager"
                    style={{
                      width: "100%",
                      background: C.surface,
                      border: `1px solid ${C.border}`,
                      borderRadius: 10,
                      padding: "9px 12px",
                      color: C.text,
                      fontSize: 13,
                      outline: "none",
                    }}
                  />
                </div>
                <div>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 5 }}>
                    <label style={{ fontSize: 11, fontWeight: 700, color: C.muted }}>
                      Գաղտնաբառ (առնվ. 8 նիշ) *
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setNewPassword(generateStrongPassword());
                        setShowNewPw(true);
                      }}
                      style={{
                        background: "none",
                        border: "none",
                        color: C.emerald,
                        fontSize: 10,
                        fontWeight: 700,
                        cursor: "pointer",
                        padding: 0,
                      }}
                    >
                      Ստեղծել գաղտնաբառ
                    </button>
                  </div>
                  <div style={{ position: "relative" }}>
                    <input
                      required
                      minLength={8}
                      type={showNewPw ? "text" : "password"}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="••••••••"
                      style={{
                        width: "100%",
                        background: C.surface,
                        border: `1px solid ${C.border}`,
                        borderRadius: 10,
                        padding: "9px 36px 9px 12px",
                        color: C.text,
                        fontSize: 13,
                        outline: "none",
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPw((v) => !v)}
                      style={{
                        position: "absolute",
                        right: 10,
                        top: "50%",
                        transform: "translateY(-50%)",
                        background: "none",
                        border: "none",
                        color: C.muted,
                        cursor: "pointer",
                      }}
                    >
                      {showNewPw ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                  </div>
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
                <button
                  type="submit"
                  disabled={creating}
                  style={{
                    padding: "9px 18px",
                    borderRadius: 10,
                    border: "none",
                    background: "linear-gradient(135deg, #10b981, #059669)",
                    color: "#fff",
                    fontSize: 12,
                    fontWeight: 800,
                    cursor: creating ? "not-allowed" : "pointer",
                    opacity: creating ? 0.6 : 1,
                  }}
                >
                  {creating ? "Գրանցվում է..." : "Հաստատել և Գրանցել"}
                </button>
              </div>
            </form>
          )}

          {staffList.length === 0 ? (
            <div
              style={{
                background: C.card,
                borderRadius: 16,
                border: `1px solid ${C.border}`,
                padding: "48px 20px",
                textAlign: "center",
              }}
            >
              <Users size={34} color={C.faint} style={{ marginBottom: 8 }} />
              <p style={{ margin: 0, fontSize: 14, fontWeight: 700, color: C.text }}>
                Դեռևս գրանցված աշխատակիցներ չկան
              </p>
              <p style={{ margin: "4px 0 14px", fontSize: 12, color: C.muted }}>
                Սեղմեք «Գրանցել Աշխատակից»՝ Ձեր թիմի անդամներին `/staff-admin` վահանակի մուտք տալու համար։
              </p>
            </div>
          ) : (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 10,
                maxHeight: 520,
                overflowY: "auto",
                overscrollBehavior: "contain",
                paddingRight: 2,
              }}
            >
              {staffList.map((s) => (
                <div
                  key={s._id}
                  style={{
                    background: C.card,
                    borderRadius: 14,
                    padding: "16px 18px",
                    border: `1px solid ${s.staffAccessEnabled ? C.border : "rgba(252,165,165,0.35)"}`,
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 14,
                  }}
                >
                  <div style={{ minWidth: 240, flex: 1 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <span style={{ fontSize: 14, fontWeight: 800, color: C.text }}>{s.name}</span>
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
                        {s.staffTitle || "Մենեջեր"}
                      </span>
                      <span
                        style={{
                          fontSize: 10,
                          fontWeight: 800,
                          padding: "2px 8px",
                          borderRadius: 99,
                          background: s.staffAccessEnabled ? C.emeraldDim : C.redDim,
                          color: s.staffAccessEnabled ? C.emerald : C.red,
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 4,
                        }}
                      >
                        {s.staffAccessEnabled ? <CheckCircle2 size={10} /> : <ShieldAlert size={10} />}
                        {s.staffAccessEnabled ? "Ակտիվ մուտք" : "Արգելափակված"}
                      </span>
                      {(s.activeSessionsCount || 0) > 0 && (
                        <span
                          style={{
                            fontSize: 10,
                            fontWeight: 700,
                            padding: "2px 8px",
                            borderRadius: 99,
                            background: C.skyDim,
                            color: C.sky,
                          }}
                        >
                          {s.activeSessionsCount} ակտիվ սեսիա
                        </span>
                      )}
                    </div>

                    <div style={{ fontSize: 12, color: C.muted, marginTop: 5, display: "flex", flexWrap: "wrap", gap: "4px 12px" }}>
                      <span>{s.email}</span>
                      {s.username && <span>@{s.username}</span>}
                      <span>Գործողություններ՝ <strong style={{ color: C.text }}>{s.actionsCount || 0}</strong></span>
                    </div>

                    <div style={{ fontSize: 11, color: C.faint, marginTop: 4 }}>
                      Վերջին մուտքը՝ {fmtDateTime(s.lastLoginAt)}
                      {s.lastLoginIp ? ` • IP: ${s.lastLoginIp}` : ""}
                    </div>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                    <button
                      type="button"
                      onClick={() => {
                        setPerformerFilter(s._id);
                        setRoleFilter("staff");
                        setSubTab("audit");
                      }}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 5,
                        padding: "6px 10px",
                        borderRadius: 8,
                        border: `1px solid ${C.border}`,
                        background: "rgba(255,255,255,0.04)",
                        color: C.sky,
                        fontSize: 11,
                        fontWeight: 700,
                        cursor: "pointer",
                      }}
                    >
                      <Activity size={12} />
                      <span>Գործողությունները</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setEditingStaff(s);
                        setEditName(s.name);
                        setEditTitle(s.staffTitle || "Մենեջեր");
                        setEditPassword("");
                      }}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 5,
                        padding: "6px 10px",
                        borderRadius: 8,
                        border: `1px solid ${C.border}`,
                        background: "rgba(255,255,255,0.04)",
                        color: C.text,
                        fontSize: 11,
                        fontWeight: 700,
                        cursor: "pointer",
                      }}
                    >
                      <KeyRound size={12} />
                      <span>Խմբագրել</span>
                    </button>

                    {(s.activeSessionsCount || 0) > 0 && (
                      <button
                        type="button"
                        onClick={() => handleForceLogout(s)}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 5,
                          padding: "6px 10px",
                          borderRadius: 8,
                          border: "none",
                          background: C.amberDim,
                          color: C.amber,
                          fontSize: 11,
                          fontWeight: 700,
                          cursor: "pointer",
                        }}
                      >
                        <LogOut size={12} />
                        <span>Անջատել մուտքը</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleToggleAccess(s)}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 5,
                        padding: "6px 10px",
                        borderRadius: 8,
                        border: "none",
                        background: s.staffAccessEnabled ? C.redDim : C.emeraldDim,
                        color: s.staffAccessEnabled ? C.red : C.emerald,
                        fontSize: 11,
                        fontWeight: 700,
                        cursor: "pointer",
                      }}
                    >
                      {s.staffAccessEnabled ? <Ban size={12} /> : <CheckCircle2 size={12} />}
                      <span>{s.staffAccessEnabled ? "Արգելափակել" : "Վերաբացել"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeleteStaff(s)}
                      title="Հեռացնել աշխատակցին"
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        padding: 7,
                        borderRadius: 8,
                        border: "none",
                        background: C.redDim,
                        color: C.red,
                        cursor: "pointer",
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* AUDIT TAB */}
      {subTab === "audit" && (
        <div
          style={{
            background: C.card,
            borderRadius: 16,
            padding: 18,
            border: `1px solid ${C.border}`,
            display: "flex",
            flexDirection: "column",
            gap: 14,
          }}
        >
          {/* Filter controls */}
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
            <div style={{ position: "relative", flex: "1 1 220px", minWidth: 200 }}>
              <Search
                size={13}
                color={C.faint}
                style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)" }}
              />
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="Փնտրել բիզնես, աշխատակից կամ գործողություն..."
                style={{
                  width: "100%",
                  background: C.surface,
                  border: `1px solid ${C.border}`,
                  borderRadius: 10,
                  padding: "8px 12px 8px 30px",
                  color: C.text,
                  fontSize: 12,
                  outline: "none",
                }}
              />
            </div>

            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as any)}
              style={{
                background: C.surface,
                border: `1px solid ${C.border}`,
                borderRadius: 10,
                padding: "8px 12px",
                color: C.text,
                fontSize: 12,
                fontWeight: 600,
                outline: "none",
                cursor: "pointer",
              }}
            >
              <option value="all">Բոլոր դերերը</option>
              <option value="staff">Միայն Աշխատակիցներ</option>
              <option value="admin">Միայն Հիմնական Ադմին</option>
            </select>

            <select
              value={performerFilter}
              onChange={(e) => setPerformerFilter(e.target.value)}
              style={{
                background: C.surface,
                border: `1px solid ${C.border}`,
                borderRadius: 10,
                padding: "8px 12px",
                color: C.text,
                fontSize: 12,
                fontWeight: 600,
                outline: "none",
                cursor: "pointer",
                maxWidth: 210,
              }}
            >
              <option value="">Բոլոր օգտատերերը</option>
              {auditActors.map((a) => (
                <option key={a._id} value={a._id}>
                  {a.role === "admin" ? "👑 " : "👤 "}
                  {a.name} {a.staffTitle ? `(${a.staffTitle})` : ""}
                </option>
              ))}
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              style={{
                background: C.surface,
                border: `1px solid ${C.border}`,
                borderRadius: 10,
                padding: "8px 12px",
                color: C.text,
                fontSize: 12,
                fontWeight: 600,
                outline: "none",
                cursor: "pointer",
              }}
            >
              {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          {/* Scrollable audit table */}
          <div style={{ maxHeight: 540, overflowY: "auto", overflowX: "auto", overscrollBehavior: "contain" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
              <thead>
                <tr style={{ color: C.muted, textAlign: "left" }}>
                  {["Ժամանակ", "Ով է արել", "Գործողություն / Իրադարձություն", "Թիրախ", "Մանրամասներ"].map(
                    (hTitle) => (
                      <th
                        key={hTitle}
                        style={{
                          padding: "9px 10px",
                          fontWeight: 700,
                          position: "sticky",
                          top: 0,
                          zIndex: 2,
                          background: C.card,
                          boxShadow: `inset 0 -1px 0 ${C.border}`,
                          whiteSpace: "nowrap",
                        }}
                      >
                        {hTitle}
                      </th>
                    )
                  )}
                </tr>
              </thead>
              <tbody>
                {auditLogs.map((log) => {
                  const pop = typeof log.performedBy === "object" && log.performedBy ? log.performedBy : null;
                  const role = log.performedByRole || pop?.role || "admin";
                  const actorName = log.performedByName || pop?.name || "Ադմին";
                  const staffTitle = log.details?.staffTitle || pop?.staffTitle;
                  const isOwner = role === "admin";

                  return (
                    <tr key={log._id} style={{ borderBottom: `1px solid ${C.border}` }}>
                      <td style={{ padding: "10px", color: C.muted, whiteSpace: "nowrap", fontSize: 11 }}>
                        {fmtDateTime(log.createdAt)}
                      </td>
                      <td style={{ padding: "10px", whiteSpace: "nowrap" }}>
                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 5,
                            padding: "3px 9px",
                            borderRadius: 99,
                            fontSize: 11,
                            fontWeight: 800,
                            background: isOwner ? C.amberDim : C.violetDim,
                            color: isOwner ? C.amber : C.violet,
                            border: isOwner ? "1px solid rgba(252,211,77,0.3)" : "none",
                          }}
                        >
                          {isOwner && <Crown size={11} />}
                          <span>
                            {actorName}
                            {isOwner ? " (Հիմնական Ադմին)" : staffTitle ? ` (${staffTitle})` : " (Աշխատակից)"}
                          </span>
                        </span>
                      </td>
                      <td style={{ padding: "10px", color: C.text, fontWeight: 600, minWidth: 240 }}>
                        {log.summary || log.action}
                      </td>
                      <td style={{ padding: "10px", color: C.emerald, fontWeight: 700, whiteSpace: "nowrap" }}>
                        {log.targetName || log.targetType}
                      </td>
                      <td style={{ padding: "10px", color: C.faint, fontSize: 11 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                          <span
                            style={{
                              padding: "2px 6px",
                              borderRadius: 5,
                              background: "rgba(255,255,255,0.05)",
                              color: C.muted,
                              fontFamily: "monospace",
                              fontSize: 10,
                            }}
                          >
                            {log.action}
                          </span>
                          {log.ipAddress && <span>IP: {log.ipAddress}</span>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {auditLogs.length === 0 && (
                  <tr>
                    <td colSpan={5} style={{ padding: "32px 10px", textAlign: "center", color: C.faint }}>
                      Գործողություններ դեռ չկան կամ ֆիլտրին համապատասխան գրառում չի գտնվել։
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* EDIT STAFF MODAL */}
      {editingStaff && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.68)",
            backdropFilter: "blur(6px)",
            zIndex: 100,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
          onClick={() => setEditingStaff(null)}
        >
          <form
            onSubmit={handleSaveEdit}
            onClick={(e) => e.stopPropagation()}
            style={{
              background: C.surface,
              borderRadius: 16,
              padding: 22,
              width: "100%",
              maxWidth: 420,
              border: `1px solid ${C.border}`,
              display: "flex",
              flexDirection: "column",
              gap: 14,
            }}
          >
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: C.text }}>
              Խմբագրել՝ {editingStaff.name}
            </h3>

            <div>
              <label style={{ display: "block", fontSize: 11, fontWeight: 700, color: C.muted, marginBottom: 5 }}>
                Անուն
              </label>
              <input
                required
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                style={{
                  width: "100%",
                  background: C.bg,
                  border: `1px solid ${C.border}`,
                  borderRadius: 9,
                  padding: "9px 12px",
                  color: C.text,
                  fontSize: 13,
                  outline: "none",
                }}
              />
            </div>

            <div>
              <label style={{ display: "block", fontSize: 11, fontWeight: 700, color: C.muted, marginBottom: 5 }}>
                Պաշտոն
              </label>
              <input
                type="text"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                style={{
                  width: "100%",
                  background: C.bg,
                  border: `1px solid ${C.border}`,
                  borderRadius: 9,
                  padding: "9px 12px",
                  color: C.text,
                  fontSize: 13,
                  outline: "none",
                }}
              />
            </div>

            <div>
              <label style={{ display: "block", fontSize: 11, fontWeight: 700, color: C.muted, marginBottom: 5 }}>
                Նոր գաղտնաբառ (թողեք դատարկ, եթե չեք փոխում)
              </label>
              <input
                type="text"
                minLength={editPassword ? 8 : undefined}
                value={editPassword}
                onChange={(e) => setEditPassword(e.target.value)}
                placeholder="Առնվազն 8 նիշ..."
                style={{
                  width: "100%",
                  background: C.bg,
                  border: `1px solid ${C.border}`,
                  borderRadius: 9,
                  padding: "9px 12px",
                  color: C.text,
                  fontSize: 13,
                  outline: "none",
                }}
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 4 }}>
              <button
                type="button"
                onClick={() => setEditingStaff(null)}
                style={{
                  padding: "8px 14px",
                  borderRadius: 9,
                  border: "none",
                  background: "rgba(255,255,255,0.06)",
                  color: C.muted,
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                Չեղարկել
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                style={{
                  padding: "8px 16px",
                  borderRadius: 9,
                  border: "none",
                  background: "linear-gradient(135deg, #10b981, #059669)",
                  color: "#fff",
                  fontSize: 12,
                  fontWeight: 800,
                  cursor: savingEdit ? "not-allowed" : "pointer",
                }}
              >
                {savingEdit ? "Պահպանվում է..." : "Պահպանել"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

