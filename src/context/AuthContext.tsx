"use client";

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  ReactNode,
} from "react";
import api from "@/lib/api";
import { User, AccountType } from "@/lib/auth";

interface AuthContextType {
  currentUser: User | null;
  isLoading: boolean;
  register: (input: {
    username?: string;
    displayName: string;
    email: string;
    password: string;
    accountType: AccountType;
    phone?: string;
    phoneCountry?: string;
    phoneVerificationToken?: string;
    contactEmail?: string;
    inviteCode?: string;
    locale?: string;
  }) => Promise<{ success: boolean; user?: User; error?: string }>;
  login: (input: {
    userOrEmail: string;
    password: string;
  }) => Promise<{
    success: boolean;
    user?: User;
    error?: string;
    code?: string;
    autoUnfreezeAt?: string;
    scheduledPurgeAt?: string;
    coinsZeroed?: boolean;
  }>;
  logout: () => Promise<void>;
  logoutAllDevices: () => Promise<void>;
  refreshUser: () => Promise<void>;
  updateUserVerifiedState: (verified: boolean) => void;
  freezeAccount: (input: { password?: string; confirmation?: string }) => Promise<{ success: boolean; autoUnfreezeAt?: string; error?: string }>;
  restoreAccount: (input: { email?: string; password?: string; restoreToken?: string }) => Promise<{ success: boolean; user?: User; error?: string }>;
  deleteAccount: (
    confirmationOrInput:
      | string
      | { confirmation: string; password?: string; acknowledgeCoinLoss?: boolean }
  ) => Promise<{ success: boolean; scheduledPurgeAt?: string; error?: string }>;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // ── Fetch Current User on Mount (using httpOnly cookies) ───────────────────
  const refreshUser = useCallback(async () => {
    try {
      const res = await api.get("/auth/me");
      if (res.data?.success && res.data.user) {
        setCurrentUser(res.data.user);
      } else {
        setCurrentUser(null);
      }
    } catch (e) {
      setCurrentUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  // Listen for global 401 unauthorized events from Axios interceptor
  useEffect(() => {
    const handleUnauthorized = () => {
      setCurrentUser(null);
    };

    if (typeof window !== "undefined") {
      window.addEventListener("armbiz_auth_unauthorized", handleUnauthorized);
      return () => {
        window.removeEventListener("armbiz_auth_unauthorized", handleUnauthorized);
      };
    }
  }, []);

  const updateUserVerifiedState = useCallback((verified: boolean) => {
    setCurrentUser((prev: User | null) => (prev ? { ...prev, verified } : null));
  }, []);

  // ── Register ──────────────────────────────────────────────────────────────
  const register = useCallback(
    async (input: {
      username?: string;
      displayName: string;
      email: string;
      password: string;
      accountType: AccountType;
      phone?: string;
      phoneCountry?: string;
      phoneVerificationToken?: string;
      contactEmail?: string;
      inviteCode?: string;
      locale?: string;
    }) => {
      try {
        const activeLocale =
          input.locale ||
          (typeof window !== "undefined"
            ? localStorage.getItem("armbiz-locale") || localStorage.getItem("ARMBIZ_LOCALE")
            : null) ||
          "hy";
        const res = await api.post("/auth/register", {
          name: input.displayName,
          username: input.username,
          email: input.email,
          password: input.password,
          accountType: input.accountType,
          phone: input.phone,
          phoneCountry: input.phoneCountry,
          phoneVerificationToken: input.phoneVerificationToken,
          contactEmail: input.contactEmail,
          inviteCode: input.inviteCode,
          locale: activeLocale,
        });

        if (res.data?.success) {
          const u = res.data.user;
          const uKey = u.username || u.email || u.id || "";
          if (input.inviteCode && input.inviteCode.trim()) {
            const cleanInvite = input.inviteCode.trim();
            if (uKey) {
              localStorage.setItem(`armbiz_redeemed_code_${uKey}`, cleanInvite);
            }
            u.redeemedInviteCode = cleanInvite;
          }

          setCurrentUser(u);
          return { success: true, user: u };
        }
        return { success: false, error: res.data?.message || "Registration failed" };
      } catch (err: any) {
        const msg =
          err.response?.data?.message ||
          (err.response?.status === 409
            ? "Email or username already exists"
            : "Registration failed");
        return { success: false, error: msg };
      }
    },
    []
  );

  // ── Login ─────────────────────────────────────────────────────────────────
  const login = useCallback(
    async (input: { userOrEmail: string; password: string }) => {
      try {
        const res = await api.post("/auth/login", {
          email: input.userOrEmail,
          password: input.password,
        });

        if (res.data?.success) {
          setCurrentUser(res.data.user);
          return { success: true, user: res.data.user };
        }
        return { success: false, error: res.data?.message || "Login failed" };
      } catch (err: any) {
        const data = err.response?.data || {};
        const msg =
          data.message ||
          (err.response?.status === 401 ? "Invalid email or password" : "Login failed");
        return {
          success: false,
          error: msg,
          code: data.code,
          autoUnfreezeAt: data.autoUnfreezeAt,
          scheduledPurgeAt: data.scheduledPurgeAt,
          coinsZeroed: data.coinsZeroed,
        };
      }
    },
    []
  );

  // ── Logout ────────────────────────────────────────────────────────────────
  const logout = useCallback(async () => {
    try {
      await api.post("/auth/logout");
    } catch (e) {
      // Ignore network errors on logout
    } finally {
      setCurrentUser(null);
    }
  }, []);

  const logoutAllDevices = useCallback(async () => {
    try {
      await api.post("/auth/logout-all");
    } catch {
      // Ignore
    } finally {
      setCurrentUser(null);
    }
  }, []);

  const freezeAccount = useCallback(async (input: { password?: string; confirmation?: string }) => {
    try {
      const res = await api.post("/auth/freeze-account", input);
      if (res.data?.success) {
        setCurrentUser(null);
        return { success: true, autoUnfreezeAt: res.data.autoUnfreezeAt };
      }
      return { success: false, error: res.data?.message || "Failed to freeze account" };
    } catch (err: any) {
      return {
        success: false,
        error: err.response?.data?.message || "Failed to freeze account",
      };
    }
  }, []);

  const restoreAccount = useCallback(async (input: { email?: string; password?: string; restoreToken?: string }) => {
    try {
      const res = await api.post("/auth/restore-account", input);
      if (res.data?.success && res.data.user) {
        setCurrentUser(res.data.user);
        return { success: true, user: res.data.user };
      }
      return { success: false, error: res.data?.message || "Failed to restore account" };
    } catch (err: any) {
      return {
        success: false,
        error: err.response?.data?.message || "Failed to restore account",
      };
    }
  }, []);

  // ── Soft Delete Account ───────────────────────────────────────────────────
  const deleteAccount = useCallback(
    async (
      confirmationOrInput:
        | string
        | { confirmation: string; password?: string; acknowledgeCoinLoss?: boolean }
    ) => {
      try {
        const body =
          typeof confirmationOrInput === "string"
            ? { confirmation: confirmationOrInput, acknowledgeCoinLoss: true }
            : { acknowledgeCoinLoss: true, ...confirmationOrInput };
        const res = await api.delete("/auth/account", { data: body });
        if (res.data?.success) {
          setCurrentUser(null);
          return { success: true, scheduledPurgeAt: res.data.scheduledPurgeAt };
        }
        return { success: false, error: res.data?.message || "Failed to delete account" };
      } catch (err: any) {
        return {
          success: false,
          error: err.response?.data?.message || "Failed to delete account",
        };
      }
    },
    []
  );

  const value = useMemo(
    () => ({
      currentUser,
      isLoading,
      register,
      login,
      logout,
      logoutAllDevices,
      refreshUser,
      updateUserVerifiedState,
      freezeAccount,
      restoreAccount,
      deleteAccount,
    }),
    [
      currentUser,
      isLoading,
      register,
      login,
      logout,
      logoutAllDevices,
      refreshUser,
      updateUserVerifiedState,
      freezeAccount,
      restoreAccount,
      deleteAccount,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return context;
}
