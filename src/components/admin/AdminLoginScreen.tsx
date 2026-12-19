"use client";

import React, { useEffect, useState } from "react";
import axios from "axios";
import {
  AlertOctagon,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  Terminal,
} from "lucide-react";

const ADMIN_CREDS_KEY = "treeo_admin_remember_creds";
const STAFF_CREDS_KEY = "treeo_staff_remember_creds";
const REMEMBER_EMAIL_KEY = "treeo_admin_remember_email";

export interface AdminLoginScreenProps {
  apiBase: string;
  tokenKey: string;
  userKey: string;
  onLogin: (token: string) => void;
  portalMode?: "admin" | "staff";
}

/**
 * Authoritative dark-console authentication screen for `/admin-secure` and `/staff-admin`.
 */
export default function AdminLoginScreen({
  apiBase,
  tokenKey,
  userKey,
  onLogin,
  portalMode = "admin",
}: AdminLoginScreenProps) {
  const isStaffPortal = portalMode === "staff";
  const rememberKey = isStaffPortal ? "treeo_staff_remember_email" : REMEMBER_EMAIL_KEY;
  const credsKey = isStaffPortal ? STAFF_CREDS_KEY : ADMIN_CREDS_KEY;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberCreds, setRememberCreds] = useState(true);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [focusedField, setFocusedField] = useState<"email" | "password" | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const savedCredsRaw = localStorage.getItem(credsKey);
      if (savedCredsRaw) {
        const parsed = JSON.parse(savedCredsRaw);
        if (parsed?.email) setEmail(String(parsed.email));
        if (parsed?.password) setPassword(String(parsed.password));
        setRememberCreds(true);
        return;
      }
      const savedEmail = localStorage.getItem(rememberKey);
      if (savedEmail) {
        setEmail(savedEmail);
      }
    } catch {
      localStorage.removeItem(credsKey);
    }
  }, [credsKey, rememberKey]);

  const handlePasswordKeyState = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (typeof e.getModifierState === "function") {
      setCapsLockOn(e.getModifierState("CapsLock"));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await axios.post(`${apiBase}/auth/login`, {
        email: email.trim(),
        password,
      });
      if (res.data?.success) {
        const user = res.data.user;
        if (isStaffPortal) {
          if (user?.role !== "staff" && user?.role !== "admin") {
            setError("Մուտքը մերժված է — պահանջվում է աշխատակցի հաստատված հաշիվ։");
            setLoading(false);
            return;
          }
        } else if (user?.role !== "admin") {
          setError(
            user?.role === "staff"
              ? "Մուտքը մերժված է — սա միայն հիմնական ադմինի գաղտնի վահանակն է։ Մուտք գործեք /staff-admin էջից։"
              : "Մուտքը մերժված է — պահանջվում են ադմինիստրատորի իրավունքներ։"
          );
          setLoading(false);
          return;
        }
        const trimmedEmail = email.trim();
        if (rememberCreds) {
          localStorage.setItem(
            credsKey,
            JSON.stringify({ email: trimmedEmail, password })
          );
          localStorage.setItem(rememberKey, trimmedEmail);
          try {
            const PasswordCred = (window as any).PasswordCredential;
            if (PasswordCred && navigator.credentials?.store) {
              const cred = new PasswordCred({
                id: trimmedEmail,
                password,
                name: user?.name || trimmedEmail,
              });
              void navigator.credentials.store(cred).catch(() => {});
            }
          } catch {
            // Ignore unsupported Credential Management API errors
          }
        } else {
          localStorage.removeItem(credsKey);
          localStorage.removeItem(rememberKey);
        }
        localStorage.setItem(tokenKey, res.data.token);
        localStorage.setItem(userKey, JSON.stringify(user));
        onLogin(res.data.token);
      } else {
        setError(res.data?.message || "Մուտքը ձախողվեց:");
      }
    } catch (err: any) {
      setError(err?.response?.data?.message || "Սխալ էլ. փոստ կամ գաղտնաբառ:");
    }
    setLoading(false);
  };

  const inputShell = (active: boolean): React.CSSProperties => ({
    position: "relative",
    display: "flex",
    alignItems: "center",
    background: active ? "rgba(16, 185, 129, 0.06)" : "rgba(255, 255, 255, 0.035)",
    border: active
      ? "1px solid rgba(16, 185, 129, 0.6)"
      : "1px solid rgba(255, 255, 255, 0.1)",
    boxShadow: active ? "0 0 0 3px rgba(16, 185, 129, 0.12)" : "none",
    borderRadius: 12,
    transition: "all 0.18s ease",
  });

  const inputBase: React.CSSProperties = {
    width: "100%",
    background: "transparent",
    border: "none",
    outline: "none",
    color: "#f1f5f9",
    fontSize: 14,
    padding: "13px 14px 13px 42px",
    boxSizing: "border-box",
  };

  return (
    <div
      data-admin-panel="1"
      style={{
        position: "relative",
        minHeight: "100vh",
        backgroundColor: "#141422",
        backgroundImage: [
          "radial-gradient(circle at 18% 15%, rgba(16, 185, 129, 0.13), transparent 42%)",
          "radial-gradient(circle at 82% 85%, rgba(124, 58, 237, 0.12), transparent 45%)",
          "radial-gradient(rgba(255, 255, 255, 0.04) 1px, transparent 1px)",
        ].join(", "),
        backgroundSize: "100% 100%, 100% 100%, 24px 24px",
        color: "#e8e8f8",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: "24px 18px",
        overflow: "hidden",
      }}
    >
      {/* Top Bar */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          padding: "16px 24px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
        }}
      >
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            padding: "5px 11px",
            borderRadius: 99,
            background: "rgba(16, 185, 129, 0.1)",
            border: "1px solid rgba(16, 185, 129, 0.28)",
            fontSize: 10,
            fontWeight: 800,
            letterSpacing: "0.08em",
            color: "#34d399",
            textTransform: "uppercase",
          }}
        >
          <span
            style={{
              width: 6,
              height: 6,
              borderRadius: "50%",
              background: "#10b981",
              boxShadow: "0 0 8px #10b981",
            }}
          />
          <span>Պաշտպանված Ադմին Գոտի</span>
        </div>
      </div>

      {/* Console Box */}
      <div style={{ width: "100%", maxWidth: 440, position: "relative", zIndex: 2 }}>
        {/* Brand Emblem */}
        <div style={{ textAlign: "center", marginBottom: 24 }}>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 12,
              padding: "10px 18px",
              borderRadius: 16,
              background: "rgba(37, 37, 56, 0.85)",
              border: "1px solid rgba(255, 255, 255, 0.09)",
              boxShadow: "0 12px 32px rgba(0, 0, 0, 0.35)",
              marginBottom: 14,
            }}
          >
            <img
              src="/logo.png"
              alt="Treeo"
              style={{ height: 38, width: "auto", objectFit: "contain" }}
            />
            <div style={{ width: 1, height: 24, background: "rgba(255,255,255,0.12)" }} />
            <span
              style={{
                fontSize: 15,
                fontWeight: 900,
                color: isStaffPortal ? "#a78bfa" : "#00E676",
                letterSpacing: "2px",
                textTransform: "uppercase",
              }}
            >
              {isStaffPortal ? "Staff Portal" : "Admin Console"}
            </span>
          </div>

          <h1 style={{ fontSize: 22, fontWeight: 800, color: "#f8fafc", margin: 0 }}>
            {isStaffPortal ? "Մուտք Աշխատակիցների Վահանակ" : "Մուտք Ադմինիստրատորի Վահանակ"}
          </h1>
          <p
            style={{
              fontSize: 12,
              color: "rgba(220, 220, 255, 0.56)",
              marginTop: 6,
              lineHeight: 1.5,
            }}
          >
            {isStaffPortal
              ? "Սահմանափակված աշխատակցային մուտք — հաշիվները գրանցվում և վերահսկվում են ադմինի կողմից"
              : "Սահմանափակված մուտք — միայն համակարգի լիազորված ադմինիստրատորների համար"}
          </p>
        </div>

        {/* Auth Card */}
        <div
          style={{
            position: "relative",
            background: "rgba(30, 30, 48, 0.92)",
            backdropFilter: "blur(18px)",
            borderRadius: 20,
            padding: "28px 26px 24px",
            border: "1px solid rgba(255, 255, 255, 0.1)",
            boxShadow:
              "0 28px 70px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.08)",
            overflow: "hidden",
          }}
        >
          {/* Subtle top emerald accent bar */}
          <div
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              height: 3,
              background: "linear-gradient(90deg, #10b981, #34d399, #8b5cf6)",
            }}
          />

          <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {/* Email Field */}
            <div>
              <label
                htmlFor="admin-login-email"
                style={{
                  display: "block",
                  fontSize: 11,
                  fontWeight: 700,
                  color: "rgba(220, 220, 255, 0.72)",
                  letterSpacing: "0.06em",
                  textTransform: "uppercase",
                  marginBottom: 8,
                }}
              >
                {isStaffPortal ? "Աշխատակցի էլ. փոստ" : "Ադմինի էլ. փոստ"}
              </label>
              <div style={inputShell(focusedField === "email")}>
                <Mail
                  size={16}
                  color={focusedField === "email" ? "#34d399" : "rgba(220,220,255,0.4)"}
                  style={{ position: "absolute", left: 14, pointerEvents: "none" }}
                />
                <input
                  id="admin-login-email"
                  name="username"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  onFocus={() => setFocusedField("email")}
                  onBlur={() => setFocusedField(null)}
                  autoComplete="username"
                  placeholder={isStaffPortal ? "staff@treeo.am" : "admin@treeo.am"}
                  required
                  style={inputBase}
                />
              </div>
            </div>

            {/* Password Field */}
            <div>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  marginBottom: 8,
                }}
              >
                <label
                  htmlFor="admin-login-password"
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    color: "rgba(220, 220, 255, 0.72)",
                    letterSpacing: "0.06em",
                    textTransform: "uppercase",
                  }}
                >
                  Գաղտնաբառ
                </label>
                {capsLockOn && (
                  <span
                    style={{
                      fontSize: 10,
                      fontWeight: 700,
                      color: "#fcd34d",
                      background: "rgba(252, 211, 77, 0.14)",
                      padding: "2px 7px",
                      borderRadius: 6,
                    }}
                  >
                    Caps Lock միացված է
                  </span>
                )}
              </div>
              <div style={inputShell(focusedField === "password")}>
                <Lock
                  size={16}
                  color={focusedField === "password" ? "#34d399" : "rgba(220,220,255,0.4)"}
                  style={{ position: "absolute", left: 14, pointerEvents: "none" }}
                />
                <input
                  id="admin-login-password"
                  name="password"
                  type={showPw ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyDown={handlePasswordKeyState}
                  onKeyUp={handlePasswordKeyState}
                  onFocus={() => setFocusedField("password")}
                  onBlur={() => {
                    setFocusedField(null);
                    setCapsLockOn(false);
                  }}
                  autoComplete="current-password"
                  placeholder="••••••••••••"
                  required
                  style={{ ...inputBase, paddingRight: 44 }}
                />
                <button
                  type="button"
                  onClick={() => setShowPw((prev) => !prev)}
                  aria-label={showPw ? "Թաքցնել գաղտնաբառը" : "Ցուցադրել գաղտնաբառը"}
                  style={{
                    position: "absolute",
                    right: 12,
                    top: "50%",
                    transform: "translateY(-50%)",
                    background: "none",
                    border: "none",
                    color: "rgba(220, 220, 255, 0.48)",
                    cursor: "pointer",
                    padding: 4,
                    display: "flex",
                    alignItems: "center",
                  }}
                >
                  {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {/* Remember Username & Password */}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <label
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  cursor: "pointer",
                  fontSize: 12,
                  color: "rgba(220, 220, 255, 0.65)",
                  userSelect: "none",
                }}
              >
                <input
                  type="checkbox"
                  checked={rememberCreds}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setRememberCreds(checked);
                    if (!checked && typeof window !== "undefined") {
                      localStorage.removeItem(credsKey);
                      localStorage.removeItem(rememberKey);
                    }
                  }}
                  style={{
                    accentColor: "#10b981",
                    width: 15,
                    height: 15,
                    borderRadius: 4,
                    cursor: "pointer",
                  }}
                />
                <span>Հիշել մուտքանունը և գաղտնաբառը</span>
              </label>
            </div>

            {error && (
              <div
                style={{
                  background: "rgba(252, 165, 165, 0.12)",
                  border: "1px solid rgba(248, 113, 113, 0.3)",
                  borderRadius: 12,
                  padding: "11px 14px",
                  display: "flex",
                  alignItems: "center",
                  gap: 9,
                }}
              >
                <AlertOctagon size={16} color="#fca5a5" style={{ flexShrink: 0 }} />
                <p style={{ fontSize: 12.5, color: "#fca5a5", margin: 0, lineHeight: 1.4 }}>{error}</p>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
                padding: "13px 16px",
                borderRadius: 12,
                fontWeight: 800,
                fontSize: 14,
                color: "#fff",
                border: "none",
                cursor: loading ? "not-allowed" : "pointer",
                background: "linear-gradient(135deg, #10b981, #059669)",
                boxShadow: "0 8px 24px rgba(16, 185, 129, 0.3)",
                opacity: loading ? 0.65 : 1,
                transition: "opacity 0.2s, transform 0.15s",
                marginTop: 2,
              }}
            >
              <ShieldCheck size={17} />
              <span>
                {loading
                  ? "Նույնականացում..."
                  : isStaffPortal
                    ? "Մուտք գործել Աշխատակիցների վահանակ"
                    : "Մուտք գործել Ադմին վահանակ"}
              </span>
            </button>
          </form>

          {/* Security Footer Meta */}
          <div
            style={{
              marginTop: 20,
              paddingTop: 14,
              borderTop: "1px solid rgba(255, 255, 255, 0.08)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              fontSize: 11,
              color: "rgba(220, 220, 255, 0.42)",
            }}
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
              <Terminal size={12} color="#34d399" />
              <span>JWT Անվտանգ Սեսիա</span>
            </span>
            <span>{isStaffPortal ? "Միայն Role: Staff" : "Միայն Role: Admin"}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
