"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import api from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useI18n } from "@/i18n";
import { Bell, Check, Info } from "lucide-react";

interface Notification {
  _id: string;
  title: string;
  message: string;
  category?: "news" | "offer" | "system";
  senderLabel?: string;
  readBy: string[];
  createdAt: string;
}

export default function NotificationsDropdown() {
  const { currentUser } = useAuth();
  const { locale } = useI18n();
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const userId = String((currentUser as any)?.id || (currentUser as any)?._id || "");
  const isBusinessUser =
    currentUser?.role === "business_owner" || currentUser?.accountType === "business";

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const loadNotifications = useCallback(async () => {
    if (!userId) return;
    try {
      const res = await api.get("/notifications");
      if (res.data?.success && Array.isArray(res.data.data)) {
        setNotifications(res.data.data);
      }
    } catch {
      // Ignore silent polling errors
    }
  }, [userId]);

  useEffect(() => {
    if (!userId) {
      setNotifications([]);
      return;
    }
    void loadNotifications();
    const interval = setInterval(() => void loadNotifications(), 60000);
    return () => clearInterval(interval);
  }, [userId, loadNotifications]);

  const markAsRead = async (id: string) => {
    if (!userId) return;
    try {
      await api.put(`/notifications/${id}/read`, {});
      setNotifications((prev) =>
        prev.map((n) =>
          n._id === id
            ? { ...n, readBy: n.readBy.includes(userId) ? n.readBy : [...n.readBy, userId] }
            : n
        )
      );
    } catch {
      // Non-fatal
    }
  };

  if (!userId) return null;

  const unreadCount = notifications.filter((n) => !n.readBy?.includes(userId)).length;

  const getCategoryTag = (cat?: string) => {
    if (cat === "offer") {
      return locale === "hy" ? "Առաջարկ" : locale === "ru" ? "Предложение" : "Offer";
    }
    if (cat === "news") {
      return locale === "hy" ? "Նորություն" : locale === "ru" ? "Новость" : "News";
    }
    return null;
  };

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) void loadNotifications();
        }}
        aria-label={locale === "hy" ? "Ծանուցումներ" : "Notifications"}
        className="relative p-2 rounded-full border border-[hsl(var(--border))] bg-[hsl(var(--card))]/80 hover:bg-[hsl(var(--muted))] transition-colors cursor-pointer flex items-center justify-center"
      >
        <Bell size={16} className="text-[hsl(var(--foreground))]" strokeWidth={1.6} />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 bg-emerald-600 text-white text-[10px] font-bold px-1.5 py-[1px] rounded-full min-w-[17px] text-center tabular-nums shadow-sm">
            {unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 max-h-[420px] flex flex-col bg-[hsl(var(--card))] border border-[hsl(var(--border))] rounded-2xl shadow-xl z-50 overflow-hidden">
          <div className="px-4 py-3 border-b border-[hsl(var(--border))] flex items-center justify-between bg-[hsl(var(--muted))]/30">
            <h3 className="font-bold text-xs sm:text-sm text-[hsl(var(--foreground))]">
              {locale === "hy" ? "Ծանուցումներ" : locale === "ru" ? "Уведомления" : "Notifications"}
            </h3>
            {unreadCount > 0 && (
              <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                {unreadCount} {locale === "hy" ? "նոր" : locale === "ru" ? "новых" : "new"}
              </span>
            )}
          </div>

          <div className="divide-y divide-[hsl(var(--border))] overflow-y-auto flex-1">
            {notifications.length === 0 ? (
              <div className="p-8 text-center text-[hsl(var(--muted-foreground))] flex flex-col items-center gap-2">
                <Bell size={22} className="opacity-30" />
                <p className="text-xs">
                  {locale === "hy"
                    ? "Դեռ ծանուցումներ չկան"
                    : locale === "ru"
                      ? "Пока нет уведомлений"
                      : "No notifications yet"}
                </p>
              </div>
            ) : (
              notifications.slice(0, 15).map((n) => {
                const isUnread = !n.readBy?.includes(userId);
                const catTag = getCategoryTag(n.category);
                return (
                  <div
                    key={n._id}
                    onClick={() => isUnread && void markAsRead(n._id)}
                    className={`p-3.5 transition-colors cursor-pointer ${
                      isUnread
                        ? "bg-emerald-500/[0.06] hover:bg-emerald-500/10"
                        : "hover:bg-[hsl(var(--muted))]/40"
                    }`}
                  >
                    <div className="flex gap-3 items-start">
                      <div
                        className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                          isUnread
                            ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                            : "bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))]"
                        }`}
                      >
                        {isUnread ? <Info size={13} /> : <Check size={13} />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap mb-1">
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/12 text-emerald-700 dark:text-emerald-300">
                            {n.senderLabel || "Treeo"}
                          </span>
                          {catTag && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))]">
                              {catTag}
                            </span>
                          )}
                          <span className="text-[10px] text-[hsl(var(--muted-foreground))] ml-auto tabular-nums">
                            {new Date(n.createdAt).toLocaleDateString()}
                          </span>
                        </div>
                        <h4
                          className={`text-xs sm:text-sm leading-snug ${
                            isUnread
                              ? "font-bold text-[hsl(var(--foreground))]"
                              : "font-medium text-[hsl(var(--foreground))]/80"
                          }`}
                        >
                          {n.title}
                        </h4>
                        <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1 leading-relaxed line-clamp-3">
                          {n.message}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="px-4 py-2.5 border-t border-[hsl(var(--border))] bg-[hsl(var(--muted))]/20 text-center">
            <Link
              href={isBusinessUser ? "/dashboard/inquiries" : "/profile?tab=notifications"}
              onClick={() => setOpen(false)}
              className="text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline"
            >
              {locale === "hy"
                ? "Տեսնել բոլոր ծանուցումները"
                : locale === "ru"
                  ? "Смотреть все уведомления"
                  : "View all notifications"}
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
