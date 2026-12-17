"use client";

import React, { useEffect, useState } from "react";
import { X, Plus, Loader2, ArrowDownLeft, ArrowUpRight, RotateCcw } from "lucide-react";
import api from "@/lib/api";
import { useI18n } from "@/i18n";

interface AddRevenueEntryModalProps {
  open: boolean;
  businessId: string;
  locations: Array<{ id: string; name: string; address?: string }>;
  onClose: () => void;
  onCreated: () => void;
}

export default function AddRevenueEntryModal({
  open,
  businessId,
  locations,
  onClose,
  onCreated,
}: AddRevenueEntryModalProps) {
  const { locale } = useI18n();
  const lang = locale === "hy" || locale === "ru" ? locale : "en";

  const [type, setType] = useState<"income" | "expense" | "refund">("income");
  const [category, setCategory] = useState<string>("site_walk_in");
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [locationId, setLocationId] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setType("income");
    setCategory("site_walk_in");
    setTitle("");
    setAmount("");
    setDate(new Date().toISOString().slice(0, 10));
    setLocationId("");
    setNotes("");
    setErrorMsg(null);
  }, [open]);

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

  if (!open || !businessId) return null;

  const labels = {
    hy: {
      modalTitle: "Ավելացնել ֆինանսական գործարք",
      typeIncome: "Մուտք (+)",
      typeExpense: "Ծախս (-)",
      typeRefund: "Վերադարձ (-)",
      titleLabel: "Նկարագրություն / Վերնագիր *",
      titlePlaceholder: "օր․՝ Կայքից պատվեր / Լրացուցիչ հաշիվ տեղում",
      amountLabel: "Գումար (֏) *",
      dateLabel: "Ամսաթիվ",
      categoryLabel: "Կատեգորիա",
      branchLabel: "Մասնաճյուղ (ոչ պարտադիր)",
      allBranches: "Հիմնական / Ընդհանուր",
      notesLabel: "Մանրամասն նշում",
      notesPlaceholder: "Հաճախորդի անունը, կտրոնի համարը կամ մեկնաբանություն...",
      cancel: "Չեղարկել",
      save: "Ավելացնել մատյանում",
      categories: {
        site_walk_in: "Հաճախորդ կայքից (տեղում վճարում)",
        banquet_extra: "Լրացուցիչ պատվեր / Բանկետ",
        booking_settlement: "Ամրագրման մնացորդի փակում",
        ad_spend_external: "Գովազդային / Առաջխաղացման ծախս",
        customer_refund: "Հաճախորդին վերադարձ",
        other: "Այլ գործարք",
      },
    },
    ru: {
      modalTitle: "Добавить финансовую операцию",
      typeIncome: "Доход (+)",
      typeExpense: "Расход (-)",
      typeRefund: "Возврат (-)",
      titleLabel: "Название операции *",
      titlePlaceholder: "напр. Заказ с сайта / Доплата на месте",
      amountLabel: "Сумма (֏) *",
      dateLabel: "Дата",
      categoryLabel: "Категория",
      branchLabel: "Филиал (необязательно)",
      allBranches: "Основной / Общий",
      notesLabel: "Комментарий",
      notesPlaceholder: "Имя клиента или заметка...",
      cancel: "Отмена",
      save: "Добавить в журнал",
      categories: {
        site_walk_in: "Клиент с сайта (оплата на месте)",
        banquet_extra: "Доп. заказ / Банкет",
        booking_settlement: "Погашение остатка брони",
        ad_spend_external: "Расход на продвижение",
        customer_refund: "Возврат клиенту",
        other: "Другое",
      },
    },
    en: {
      modalTitle: "Add Ledger Entry",
      typeIncome: "Income (+)",
      typeExpense: "Expense (-)",
      typeRefund: "Refund (-)",
      titleLabel: "Entry Title *",
      titlePlaceholder: "e.g. Website client walk-in / Extra table order",
      amountLabel: "Amount (AMD) *",
      dateLabel: "Date",
      categoryLabel: "Category",
      branchLabel: "Branch (optional)",
      allBranches: "Main / General",
      notesLabel: "Notes",
      notesPlaceholder: "Customer details, receipt ref, or remarks...",
      cancel: "Cancel",
      save: "Add Entry",
      categories: {
        site_walk_in: "Website client on-site payment",
        banquet_extra: "Extra order / Banquet add-on",
        booking_settlement: "Booking balance collection",
        ad_spend_external: "Marketing / Promotion expense",
        customer_refund: "Customer refund",
        other: "Other",
      },
    },
  }[lang];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(amount);
    if (!title.trim() || !Number.isFinite(numeric) || numeric <= 0) {
      setErrorMsg(
        lang === "hy"
          ? "Լրացրեք վերնագիրը և դրական գումար"
          : "Please enter a valid title and positive amount"
      );
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    try {
      const res = await api.post(`/businesses/${businessId}/revenue/entries`, {
        type,
        category,
        title: title.trim(),
        amount: numeric,
        date,
        locationId: locationId || undefined,
        notes: notes.trim(),
      });
      if (res.data?.success) {
        onCreated();
        onClose();
      }
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || "Failed to save entry");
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
          <h3 className="text-base font-bold flex items-center gap-2">
            <Plus className="w-4 h-4 text-emerald-500" />
            <span>{labels.modalTitle}</span>
          </h3>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="p-1.5 rounded-full text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] hover:bg-[hsl(var(--muted))] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto overscroll-contain space-y-4">
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => {
                setType("income");
                setCategory("site_walk_in");
              }}
              className={`flex items-center justify-center gap-1.5 py-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                type === "income"
                  ? "border-emerald-500 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                  : "border-[hsl(var(--border))] bg-[hsl(var(--background))] text-[hsl(var(--muted-foreground))]"
              }`}
            >
              <ArrowDownLeft className="w-3.5 h-3.5" />
              <span>{labels.typeIncome}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setType("expense");
                setCategory("ad_spend_external");
              }}
              className={`flex items-center justify-center gap-1.5 py-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                type === "expense"
                  ? "border-rose-500 bg-rose-500/12 text-rose-700 dark:text-rose-300"
                  : "border-[hsl(var(--border))] bg-[hsl(var(--background))] text-[hsl(var(--muted-foreground))]"
              }`}
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
              <span>{labels.typeExpense}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setType("refund");
                setCategory("customer_refund");
              }}
              className={`flex items-center justify-center gap-1.5 py-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                type === "refund"
                  ? "border-amber-500 bg-amber-500/12 text-amber-700 dark:text-amber-300"
                  : "border-[hsl(var(--border))] bg-[hsl(var(--background))] text-[hsl(var(--muted-foreground))]"
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{labels.typeRefund}</span>
            </button>
          </div>

          <div>
            <label className="block text-xs font-bold mb-1.5">{labels.titleLabel}</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={140}
              placeholder={labels.titlePlaceholder}
              className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1.5">{labels.amountLabel}</label>
              <input
                type="number"
                required
                min={1}
                step={50}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="15000"
                className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3.5 py-2.5 text-sm font-semibold tabular-nums outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1.5">{labels.dateLabel}</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1.5">{labels.categoryLabel}</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3 py-2 text-sm outline-none focus:border-emerald-500"
              >
                <option value="site_walk_in">{labels.categories.site_walk_in}</option>
                <option value="banquet_extra">{labels.categories.banquet_extra}</option>
                <option value="booking_settlement">{labels.categories.booking_settlement}</option>
                <option value="ad_spend_external">{labels.categories.ad_spend_external}</option>
                <option value="customer_refund">{labels.categories.customer_refund}</option>
                <option value="other">{labels.categories.other}</option>
              </select>
            </div>

            {locations.length > 0 && (
              <div>
                <label className="block text-xs font-bold mb-1.5">{labels.branchLabel}</label>
                <select
                  value={locationId}
                  onChange={(e) => setLocationId(e.target.value)}
                  className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3 py-2 text-sm outline-none focus:border-emerald-500"
                >
                  <option value="">{labels.allBranches}</option>
                  {locations.map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.name || loc.address}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold mb-1.5">{labels.notesLabel}</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={labels.notesPlaceholder}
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
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
              <span>{labels.save}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
