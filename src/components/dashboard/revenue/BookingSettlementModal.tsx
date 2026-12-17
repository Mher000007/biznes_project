"use client";

import React, { useEffect, useState } from "react";
import { X, Save, Loader2, Receipt, CreditCard, Phone, Calendar } from "lucide-react";
import api from "@/lib/api";
import { useI18n } from "@/i18n";

interface BookingSettlementModalProps {
  open: boolean;
  booking: any | null;
  onClose: () => void;
  onSaved: () => void;
}

export default function BookingSettlementModal({
  open,
  booking,
  onClose,
  onSaved,
}: BookingSettlementModalProps) {
  const { locale } = useI18n();
  const lang = locale === "hy" || locale === "ru" ? locale : "en";

  const [status, setStatus] = useState<string>("confirmed");
  const [paymentStatus, setPaymentStatus] = useState<string>("unpaid");
  const [totalPrice, setTotalPrice] = useState<string>("0");
  const [paidAmount, setPaidAmount] = useState<string>("0");
  const [refundedAmount, setRefundedAmount] = useState<string>("0");
  const [settlementNote, setSettlementNote] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !booking) return;
    setStatus(booking.status || "pending");
    setPaymentStatus(booking.paymentStatus || "unpaid");
    setTotalPrice(String(Number(booking.totalPrice) || 0));
    setPaidAmount(String(Number(booking.paidAmount) || 0));
    setRefundedAmount(String(Number(booking.refundedAmount) || 0));
    setSettlementNote(booking.settlementNote || "");
    setErrorMsg(null);
  }, [open, booking]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, saving, onClose]);

  if (!open || !booking) return null;

  const numericTotal = Math.max(0, Number(totalPrice) || 0);
  const numericPaid = Math.max(0, Number(paidAmount) || 0);
  const remaining = Math.max(0, numericTotal - numericPaid);

  const labels = {
    hy: {
      title: "Ամրագրման վճարում և կարգավիճակ",
      orderStatus: "Ամրագրման կարգավիճակ",
      payStatus: "Վճարման կարգավիճակ",
      totalBill: "Ընդհանուր հաշիվ (֏)",
      collectedNow: "Ստացված գումար (֏)",
      remainingLabel: "Մնացորդ վճարելու՝",
      refundedLabel: "Վերադարձված գումար (֏)",
      noteLabel: "Նշում / Մեկնաբանություն",
      notePlaceholder: "օր․՝ Մնացորդը վճարվել է կանխիկ կամ POS տերմինալով",
      quickFull: "100% Ամբողջությամբ",
      quickHalf: "50% Կանխավճար",
      quickZero: "0% Անվճար",
      cancel: "Չեղարկել",
      save: "Պահպանել փոփոխությունը",
      statuses: {
        pending: "Սպասման մեջ",
        confirmed: "Հաստատված",
        completed: "Ավարտված",
        cancelled: "Չեղարկված",
      },
      payStatuses: {
        unpaid: "Չվճարված",
        deposit_paid: "Կանխավճար (մասնակի)",
        fully_paid: "Ամբողջությամբ վճարված",
        refunded: "Վերադարձված",
      },
    },
    ru: {
      title: "Оплата и статус бронирования",
      orderStatus: "Статус бронирования",
      payStatus: "Статус оплаты",
      totalBill: "Общий счёт (֏)",
      collectedNow: "Полученная сумма (֏)",
      remainingLabel: "Остаток к оплате:",
      refundedLabel: "Сумма возврата (֏)",
      noteLabel: "Заметка по оплате",
      notePlaceholder: "напр. Остаток оплачен наличными на месте",
      quickFull: "100% Полностью",
      quickHalf: "50% Депозит",
      quickZero: "0% Не оплачено",
      cancel: "Отмена",
      save: "Сохранить изменения",
      statuses: {
        pending: "Ожидает",
        confirmed: "Подтверждено",
        completed: "Завершено",
        cancelled: "Отменено",
      },
      payStatuses: {
        unpaid: "Не оплачено",
        deposit_paid: "Депозит (частично)",
        fully_paid: "Полностью оплачено",
        refunded: "Возврат",
      },
    },
    en: {
      title: "Booking Payment & Settlement",
      orderStatus: "Booking Status",
      payStatus: "Payment Status",
      totalBill: "Total Bill (AMD)",
      collectedNow: "Collected Amount (AMD)",
      remainingLabel: "Remaining balance:",
      refundedLabel: "Refunded Amount (AMD)",
      noteLabel: "Settlement Note",
      notePlaceholder: "e.g. Remaining 50% collected at venue",
      quickFull: "100% Paid in Full",
      quickHalf: "50% Deposit",
      quickZero: "0% Unpaid",
      cancel: "Cancel",
      save: "Save Settlement",
      statuses: {
        pending: "Pending",
        confirmed: "Confirmed",
        completed: "Completed",
        cancelled: "Cancelled",
      },
      payStatuses: {
        unpaid: "Unpaid",
        deposit_paid: "Deposit Paid",
        fully_paid: "Fully Paid",
        refunded: "Refunded",
      },
    },
  }[lang];

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    try {
      const res = await api.patch(`/bookings/${booking.id}/settlement`, {
        status,
        paymentStatus,
        totalPrice: numericTotal,
        paidAmount: numericPaid,
        refundedAmount:
          paymentStatus === "refunded" || status === "cancelled"
            ? Math.max(0, Number(refundedAmount) || 0)
            : 0,
        settlementNote: settlementNote.trim(),
      });
      if (res.data?.success) {
        onSaved();
        onClose();
      }
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || "Failed to update settlement");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      onClick={() => !saving && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-lg max-h-[92vh] rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[hsl(var(--border))] bg-[hsl(var(--muted))]/30 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-base font-bold flex items-center gap-2">
              <Receipt className="w-4 h-4 text-emerald-500 shrink-0" />
              <span className="truncate">{labels.title}</span>
            </h3>
            <p className="text-xs text-[hsl(var(--muted-foreground))] truncate mt-0.5">
              {booking.customerName} · {booking.title}
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="p-1.5 rounded-full text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] hover:bg-[hsl(var(--muted))] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-6 overflow-y-auto overscroll-contain space-y-4">
          <div className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))]/50 p-3 flex flex-wrap items-center gap-3 text-xs text-[hsl(var(--muted-foreground))]">
            {booking.customerPhone && (
              <span className="inline-flex items-center gap-1">
                <Phone className="w-3.5 h-3.5 text-emerald-500" />
                {booking.customerPhone}
              </span>
            )}
            <span className="inline-flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-cyan-500" />
              {new Date(booking.date).toLocaleDateString()} {booking.timeSlot ? `· ${booking.timeSlot}` : ""}
            </span>
            {booking.paymentCardLast4 && (
              <span className="inline-flex items-center gap-1">
                <CreditCard className="w-3.5 h-3.5 text-blue-500" />
                •••• {booking.paymentCardLast4}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1.5">{labels.orderStatus}</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3 py-2 text-sm outline-none focus:border-emerald-500"
              >
                <option value="pending">{labels.statuses.pending}</option>
                <option value="confirmed">{labels.statuses.confirmed}</option>
                <option value="completed">{labels.statuses.completed}</option>
                <option value="cancelled">{labels.statuses.cancelled}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold mb-1.5">{labels.payStatus}</label>
              <select
                value={paymentStatus}
                onChange={(e) => {
                  const val = e.target.value;
                  setPaymentStatus(val);
                  if (val === "fully_paid") setPaidAmount(String(numericTotal));
                  else if (val === "unpaid") setPaidAmount("0");
                }}
                className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3 py-2 text-sm outline-none focus:border-emerald-500"
              >
                <option value="unpaid">{labels.payStatuses.unpaid}</option>
                <option value="deposit_paid">{labels.payStatuses.deposit_paid}</option>
                <option value="fully_paid">{labels.payStatuses.fully_paid}</option>
                <option value="refunded">{labels.payStatuses.refunded}</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1.5">{labels.totalBill}</label>
              <input
                type="number"
                min={0}
                step={100}
                value={totalPrice}
                onChange={(e) => setTotalPrice(e.target.value)}
                className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3.5 py-2 text-sm font-semibold tabular-nums outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1.5">{labels.collectedNow}</label>
              <input
                type="number"
                min={0}
                step={100}
                value={paidAmount}
                onChange={(e) => {
                  const next = e.target.value;
                  setPaidAmount(next);
                  const nVal = Number(next) || 0;
                  if (paymentStatus !== "refunded") {
                    if (numericTotal > 0 && nVal >= numericTotal) setPaymentStatus("fully_paid");
                    else if (nVal > 0) setPaymentStatus("deposit_paid");
                    else setPaymentStatus("unpaid");
                  }
                }}
                className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3.5 py-2 text-sm font-semibold tabular-nums outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          {/* Quick Payment Percent Shortcuts */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setPaidAmount(String(numericTotal));
                  setPaymentStatus("fully_paid");
                  setStatus("completed");
                }}
                className="px-2.5 py-1 rounded-lg bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 text-xs font-semibold cursor-pointer hover:bg-emerald-500/20"
              >
                {labels.quickFull}
              </button>
              <button
                type="button"
                onClick={() => {
                  const half = Math.round(numericTotal / 2);
                  setPaidAmount(String(half));
                  setPaymentStatus(half > 0 ? "deposit_paid" : "unpaid");
                }}
                className="px-2.5 py-1 rounded-lg bg-[hsl(var(--muted))] text-xs font-semibold cursor-pointer hover:opacity-80"
              >
                {labels.quickHalf}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPaidAmount("0");
                  setPaymentStatus("unpaid");
                }}
                className="px-2.5 py-1 rounded-lg bg-[hsl(var(--muted))] text-xs font-semibold cursor-pointer hover:opacity-80"
              >
                {labels.quickZero}
              </button>
            </div>
            <span className="text-xs font-semibold tabular-nums text-[hsl(var(--muted-foreground))]">
              {labels.remainingLabel}{" "}
              <strong className="text-[hsl(var(--foreground))]">{remaining.toLocaleString()} ֏</strong>
            </span>
          </div>

          {(paymentStatus === "refunded" || status === "cancelled") && (
            <div>
              <label className="block text-xs font-bold mb-1.5">{labels.refundedLabel}</label>
              <input
                type="number"
                min={0}
                step={100}
                value={refundedAmount}
                onChange={(e) => setRefundedAmount(e.target.value)}
                className="w-full rounded-xl border border-red-500/35 bg-[hsl(var(--background))] px-3.5 py-2 text-sm font-semibold tabular-nums outline-none focus:border-red-500"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-bold mb-1.5">{labels.noteLabel}</label>
            <textarea
              rows={2}
              value={settlementNote}
              onChange={(e) => setSettlementNote(e.target.value)}
              placeholder={labels.notePlaceholder}
              className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3.5 py-2 text-sm outline-none focus:border-emerald-500 resize-none"
            />
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs text-red-600 dark:text-red-400">
              {errorMsg}
            </div>
          )}

          <div className="flex justify-end gap-2.5 pt-2 border-t border-[hsl(var(--border))]">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--muted))] cursor-pointer"
            >
              {labels.cancel}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="btn-primary px-5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>{labels.save}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
