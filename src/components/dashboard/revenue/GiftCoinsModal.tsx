"use client";

import React, { useEffect, useState } from "react";
import { X, Gift, Coins, Send, Loader2, CheckCircle2 } from "lucide-react";
import api from "@/lib/api";
import { useI18n } from "@/i18n";

export interface TopCustomerItem {
  customerKey: string;
  userId: string | null;
  name: string;
  username?: string | null;
  avatar?: string | null;
  phone?: string;
  hasAccount: boolean;
  treeoCoins: number;
  bookingsCount: number;
  inPeriodBookings: number;
  menuOrdersCount: number;
  serviceBookingsCount: number;
  completedCount: number;
  totalSpent: number;
  inPeriodSpent: number;
  lastVisit: string;
  totalGiftedCoins: number;
  giftsCount: number;
}

interface GiftCoinsModalProps {
  open: boolean;
  businessId: string;
  customer: TopCustomerItem | null;
  onClose: () => void;
  onGifted: () => void;
}

const COIN_PRESETS = [25, 50, 100, 250, 500];

export default function GiftCoinsModal({
  open,
  businessId,
  customer,
  onClose,
  onGifted,
}: GiftCoinsModalProps) {
  const { locale } = useI18n();
  const lang = locale === "hy" || locale === "ru" ? locale : "en";

  const [amount, setAmount] = useState<string>("50");
  const [message, setMessage] = useState<string>("");
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !customer) return;
    setAmount("50");
    setMessage(
      lang === "hy"
        ? "Շնորհակալություն մշտական հաճախորդ լինելու համար"
        : lang === "ru"
        ? "Спасибо за ваши частые визиты и заказы!"
        : "Thank you for being a loyal returning guest!"
    );
    setErrorMsg(null);
    setSuccessMsg(null);
  }, [open, customer, lang]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !sending) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, sending, onClose]);

  if (!open || !customer || !businessId) return null;

  const numericAmount = Math.round(Number(amount) || 0);
  const currentBalance = Number(customer.treeoCoins || 0);
  const nextBalance = currentBalance + Math.max(0, numericAmount);

  const labels = {
    hy: {
      title: "Նվեր միավորներ հաճախորդի բալանսին",
      bookingsSummary: (b: number, m: number, s: number) =>
        `${b} ամրագրում/պատվեր (${m} մենյու · ${s} ծառայություն)`,
      currentBalance: "Ընթացիկ բալանս՝",
      amountLabel: "Նվիրվող միավորների քանակը (Coin) *",
      messageLabel: "Շնորհակալական նամակ / մեկնաբանություն",
      messagePlaceholder: "Գրեք կարճ հաղորդագրություն հաճախորդի համար...",
      presetsMessages: [
        "Շնորհակալություն մշտական հաճախորդ լինելու համար",
        "Նվեր միավորներ հաջորդ այցելության համար",
        "Հատուկ բոնուս մեր VIP հաճախորդին",
      ],
      previewLabel: "Նոր բալանսը կդառնա՝",
      cancel: "Չեղարկել",
      sendBtn: "Ուղարկել նվերը",
      successNote: (amt: number, bal: number) =>
        `Հաջողությամբ ուղարկվեց +${amt.toLocaleString()} Coin · Նոր բալանսը՝ ${bal.toLocaleString()} Coin`,
      invalidAmt: "Մուտքագրեք 1-ից 10,000 միավոր",
    },
    ru: {
      title: "Отправить подарочные баллы клиенту",
      bookingsSummary: (b: number, m: number, s: number) =>
        `${b} броней/заказов (${m} меню · ${s} услуг)`,
      currentBalance: "Текущий баланс:",
      amountLabel: "Количество подарочных баллов (Coin) *",
      messageLabel: "Поздравление / комментарий для клиента",
      messagePlaceholder: "Короткое сообщение для клиента...",
      presetsMessages: [
        "Спасибо за ваши частые визиты и заказы!",
        "Подарочные баллы для следующего заказа",
        "Специальный бонус нашему VIP-гостю",
      ],
      previewLabel: "Новый баланс клиента:",
      cancel: "Отмена",
      sendBtn: "Отправить подарок",
      successNote: (amt: number, bal: number) =>
        `Отправлено +${amt.toLocaleString()} Coin · Новый баланс: ${bal.toLocaleString()} Coin`,
      invalidAmt: "Укажите от 1 до 10,000 баллов",
    },
    en: {
      title: "Send Gift Points to Customer Balance",
      bookingsSummary: (b: number, m: number, s: number) =>
        `${b} bookings/orders (${m} menu · ${s} services)`,
      currentBalance: "Current balance:",
      amountLabel: "Gift Points Amount (Coins) *",
      messageLabel: "Gift message / note",
      messagePlaceholder: "Write a short appreciation message...",
      presetsMessages: [
        "Thank you for being a loyal returning guest!",
        "Bonus points for your next visit",
        "VIP loyalty reward from our team",
      ],
      previewLabel: "New customer balance:",
      cancel: "Cancel",
      sendBtn: "Send Gift Points",
      successNote: (amt: number, bal: number) =>
        `Sent +${amt.toLocaleString()} Coins · New balance: ${bal.toLocaleString()} Coins`,
      invalidAmt: "Enter an amount between 1 and 10,000 Coins",
    },
  }[lang];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (numericAmount < 1 || numericAmount > 10000) {
      setErrorMsg(labels.invalidAmt);
      return;
    }

    setSending(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const res = await api.post(`/businesses/${businessId}/customers/gift-coins`, {
        recipientUserId: customer.userId || undefined,
        customerPhone: customer.phone || undefined,
        customerName: customer.name,
        amount: numericAmount,
        message: message.trim(),
      });

      if (res.data?.success) {
        const newBal = Number(res.data.data?.newBalance ?? nextBalance);
        setSuccessMsg(labels.successNote(numericAmount, newBal));
        onGifted();
        setTimeout(() => {
          onClose();
        }, 900);
      }
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || "Failed to send gift coins");
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      onClick={() => !sending && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-lg max-h-[92vh] rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[hsl(var(--border))] bg-[hsl(var(--muted))]/30 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-base font-bold flex items-center gap-2">
              <Gift className="w-4 h-4 text-amber-500 shrink-0" />
              <span className="truncate">{labels.title}</span>
            </h3>
          </div>
          <button
            type="button"
            disabled={sending}
            onClick={onClose}
            className="p-1.5 rounded-full text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] hover:bg-[hsl(var(--muted))] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto overscroll-contain space-y-4">
          {/* Customer card preview */}
          <div className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))]/60 p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {customer.avatar ? (
                <img
                  src={customer.avatar}
                  alt={customer.name}
                  className="w-10 h-10 rounded-full object-cover border border-[hsl(var(--border))] shrink-0"
                />
              ) : (
                <div className="w-10 h-10 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-bold flex items-center justify-center shrink-0">
                  {(customer.name || "C").charAt(0).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <div className="text-sm font-bold truncate flex items-center gap-1.5">
                  <span className="truncate">{customer.name}</span>
                  {customer.username && (
                    <span className="text-[11px] font-medium text-[hsl(var(--muted-foreground))]">
                      @{customer.username}
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-[hsl(var(--muted-foreground))] truncate">
                  {labels.bookingsSummary(
                    customer.bookingsCount,
                    customer.menuOrdersCount,
                    customer.serviceBookingsCount
                  )}
                </div>
              </div>
            </div>

            <div className="text-right shrink-0">
              <div className="text-[10px] text-[hsl(var(--muted-foreground))]">
                {labels.currentBalance}
              </div>
              <div className="text-sm font-bold text-amber-600 dark:text-amber-400 inline-flex items-center gap-1 tabular-nums">
                <Coins className="w-3.5 h-3.5" />
                {currentBalance.toLocaleString()}
              </div>
            </div>
          </div>

          {/* Coin Amount Presets + Input */}
          <div>
            <label className="block text-xs font-bold mb-2">{labels.amountLabel}</label>
            <div className="flex flex-wrap gap-1.5 mb-2.5">
              {COIN_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setAmount(String(preset))}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-bold transition-all cursor-pointer tabular-nums ${
                    numericAmount === preset
                      ? "border-amber-500 bg-amber-500 text-white shadow-sm"
                      : "border-[hsl(var(--border))] bg-[hsl(var(--background))] hover:border-amber-500/50"
                  }`}
                >
                  +{preset} Coin
                </button>
              ))}
            </div>
            <input
              type="number"
              required
              min={1}
              max={10000}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3.5 py-2.5 text-sm font-bold tabular-nums outline-none focus:border-amber-500"
            />
          </div>

          {/* Quick message chips + Textarea */}
          <div>
            <label className="block text-xs font-bold mb-1.5">{labels.messageLabel}</label>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {labels.presetsMessages.map((msg) => (
                <button
                  key={msg}
                  type="button"
                  onClick={() => setMessage(msg)}
                  className="px-2.5 py-1 rounded-lg bg-[hsl(var(--muted))]/70 hover:bg-[hsl(var(--muted))] text-[11px] font-medium text-[hsl(var(--foreground))] transition-colors cursor-pointer text-left"
                >
                  {msg}
                </button>
              ))}
            </div>
            <textarea
              rows={2}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              maxLength={240}
              placeholder={labels.messagePlaceholder}
              className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3.5 py-2 text-sm outline-none focus:border-emerald-500 resize-none"
            />
          </div>

          {/* Live New Balance Preview */}
          <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] px-4 py-2.5 flex items-center justify-between text-xs">
            <span className="font-medium text-[hsl(var(--muted-foreground))]">{labels.previewLabel}</span>
            <span className="font-bold text-emerald-600 dark:text-emerald-400 tabular-nums inline-flex items-center gap-1">
              <Coins className="w-3.5 h-3.5" />
              {nextBalance.toLocaleString()} Coin
            </span>
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs text-red-600 dark:text-red-400">
              {errorMsg}
            </div>
          )}

          {successMsg && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          <div className="flex justify-end gap-2.5 pt-2 border-t border-[hsl(var(--border))]">
            <button
              type="button"
              disabled={sending}
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted))] cursor-pointer"
            >
              {labels.cancel}
            </button>
            <button
              type="submit"
              disabled={sending}
              className="btn-primary px-5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              <span>{labels.sendBtn}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
