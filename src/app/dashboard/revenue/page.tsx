"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Wallet,
  TrendingUp,
  TrendingDown,
  Clock,
  CheckCircle2,
  Download,
  Plus,
  Search,
  Loader2,
  ArrowDownLeft,
  ArrowUpRight,
  RotateCcw,
  Trash2,
  SlidersHorizontal,
  Building2,
  Utensils,
  CreditCard,
  Users,
  Megaphone,
  Receipt,
  Check,
  ShieldCheck,
  Gift,
  Coins,
} from "lucide-react";
import api from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useI18n } from "@/i18n";
import ProtectedRoute from "@/components/auth/ProtectedRoute";
import RevenueMovementChart from "@/components/dashboard/revenue/RevenueMovementChart";
import BookingSettlementModal from "@/components/dashboard/revenue/BookingSettlementModal";
import AddRevenueEntryModal from "@/components/dashboard/revenue/AddRevenueEntryModal";
import GiftCoinsModal, { type TopCustomerItem } from "@/components/dashboard/revenue/GiftCoinsModal";
import { buildRevenueExcelReportBytes } from "@/lib/revenueExcelReport";

const PERIOD_OPTIONS = ["1d", "7d", "14d", "1m", "3m", "6m", "1y", "all", "custom"] as const;

export default function RevenueDashboardPage() {
  const { currentUser } = useAuth();
  const { locale } = useI18n();
  const lang = locale === "hy" || locale === "ru" ? locale : "en";

  const [businesses, setBusinesses] = useState<any[]>([]);
  const [selectedBusinessId, setSelectedBusinessId] = useState<string>("");
  const [loadingBusinesses, setLoadingBusinesses] = useState(true);

  const [period, setPeriod] = useState<string>("1m");
  const [customStart, setCustomStart] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().slice(0, 10);
  });
  const [customEnd, setCustomEnd] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [locationFilter, setLocationFilter] = useState<string>("all");
  const [dateBasis, setDateBasis] = useState<"created" | "service">("created");

  const [revenueData, setRevenueData] = useState<any>(null);
  const [loadingData, setLoadingData] = useState(false);

  const [ledgerTypeFilter, setLedgerTypeFilter] = useState<
    "all" | "booking" | "ad_spend" | "manual"
  >("all");
  const [bookingStatusFilter, setBookingStatusFilter] = useState<string>("all");
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");

  const [settlingBooking, setSettlingBooking] = useState<any | null>(null);
  const [isAddEntryOpen, setIsAddEntryOpen] = useState(false);
  const [busyRowId, setBusyRowId] = useState<string | null>(null);
  const [customerSortMode, setCustomerSortMode] = useState<"frequent" | "spent">("frequent");
  const [customerSearch, setCustomerSearch] = useState("");
  const [giftTargetCustomer, setGiftTargetCustomer] = useState<TopCustomerItem | null>(null);

  useEffect(() => {
    let active = true;
    async function loadBusinesses() {
      if (!currentUser) {
        setLoadingBusinesses(false);
        return;
      }
      try {
        setLoadingBusinesses(true);
        const res = await api.get("/businesses/me/all");
        const list = res.data?.success && Array.isArray(res.data.data) ? res.data.data : [];
        if (active) {
          setBusinesses(list);
          if (list.length > 0 && !selectedBusinessId) {
            setSelectedBusinessId(list[0]._id);
          }
        }
      } catch (err) {
        console.warn("Failed to load businesses for revenue page:", err);
      } finally {
        if (active) setLoadingBusinesses(false);
      }
    }
    loadBusinesses();
    return () => {
      active = false;
    };
  }, [currentUser]);

  const fetchRevenue = useCallback(async () => {
    if (!selectedBusinessId) return;
    try {
      setLoadingData(true);
      const params = new URLSearchParams({
        period,
        locationId: locationFilter,
        dateBasis,
      });
      if (period === "custom") {
        if (customStart) params.set("startDate", customStart);
        if (customEnd) params.set("endDate", customEnd);
      }
      const res = await api.get(`/businesses/${selectedBusinessId}/revenue?${params.toString()}`);
      if (res.data?.success) {
        setRevenueData(res.data.data);
      }
    } catch (err) {
      console.warn("Failed to fetch revenue analytics:", err);
    } finally {
      setLoadingData(false);
    }
  }, [selectedBusinessId, period, locationFilter, dateBasis, customStart, customEnd]);

  useEffect(() => {
    fetchRevenue();
  }, [fetchRevenue]);

  const labels = {
    hy: {
      pageTitle: "Եկամուտների շարժ կայքից",
      pageSubtitle:
        "Ամբողջական վերահսկողություն կայքով ստացված ամրագրումների, մենյու պատվերների, կանխավճարների, ծախսերի և զուտ եկամտի նկատմամբ։",
      addEntry: "Ավելացնել գործարք",
      exportExcel: "Ներբեռնել Excel",
      noBusinessTitle: "Բիզնես էջ դեռ չունեք",
      noBusinessDesc: "Ստեղծեք բիզնես պրոֆիլ՝ կայքով ստացված եկամուտների շարժին հետևելու համար։",
      periods: {
        "1d": "Այսօր",
        "7d": "7 օր",
        "14d": "14 օր",
        "1m": "30 օր",
        "3m": "3 ամիս",
        "6m": "6 ամիս",
        "1y": "1 տարի",
        all: "Ամբողջը",
        custom: "Ամսաթվեր",
      } as Record<string, string>,
      allBranches: "Բոլոր մասնաճյուղերը",
      byCreated: "Ըստ պատվերի օրվա",
      byService: "Ըստ այցի օրվա",
      kpiGross: "Պատվերների ընդհ․ ծավալ",
      kpiGrossSub: (n: number) => `${n} ակտիվ/ավարտված պատվեր`,
      kpiRealized: "Իրականացված եկամուտ",
      kpiRealizedSub: (done: number, rate: number) => `${done} ավարտված (${rate}%)`,
      kpiCollected: "Փաստացի ստացված գումար",
      kpiCollectedSub: "Առցանց կանխավճար + վճարված",
      kpiPending: "Սպասվող մնացորդ",
      kpiPendingSub: (n: number, val: number) =>
        n > 0 ? `${n} առաջիկա (${val.toLocaleString()} ֏)` : "Առաջիկա ամրագրումներ չկան",
      kpiExpenses: "Կայքի ծախս և միջն․",
      kpiExpensesSub: (comm: number, rate: number, ads: number) =>
        `${rate}% միջն․ (${comm.toLocaleString()} ֏) · Գովազդ ${ads.toLocaleString()} ֏`,
      kpiNet: "Զուտ եկամուտ և Միջին կտրոն",
      kpiNetSub: (avg: number, roi: number | null) =>
        roi !== null
          ? `Միջին կտրոն՝ ${avg.toLocaleString()} ֏ · Գով․ ROI ${roi > 0 ? `+${roi}%` : `${roi}%`}`
          : `Միջին կտրոն՝ ${avg.toLocaleString()} ֏`,
      breakdownTitle: "Վճարման և աղբյուրի բաշխում",
      sourceMenuOrders: "Մենյուի առցանց պատվերներ",
      sourceServices: "Ծառայություններ և փաթեթներ",
      sourceManual: "Ձեռքով գրանցված մուտք",
      payFull: "Ամբողջությամբ վճարված",
      payDeposit: "50% կանխավճար",
      payUnpaid: "Տեղում վճարվող",
      payRefunded: "Վերադարձված",
      planCommissionTitle: "Պլատֆորմի միջնորդավճար",
      planCommissionHint: (plan: string, rate: number, savePro: number, savePrem: number) =>
        rate === 0
          ? `${plan.toUpperCase()} փաթեթ (0% միջնորդավճար) — պլատֆորմի միջնորդավճար չի գանձվում։`
          : `${plan.toUpperCase()} (${rate}%) · Pro-ով կխնայեիք ${savePro.toLocaleString()} ֏, Premium-ով՝ ${savePrem.toLocaleString()} ֏`,
      upgradePlan: "Բարձրացնել փաթեթը",
      topItemsTitle: "Ամենաեկամտաբեր ուտեստներ և ծառայություններ",
      topItemsEmpty: "Ընտրված ժամանակահատվածում վաճառքի տվյալներ չկան",
      ordersUnit: "պատվեր",
      qtyUnit: "հատ",
      branchesTitle: "Եկամուտ ըստ մասնաճյուղերի",
      customersTitle: "Հաճախակի և խոշոր հաճախորդներ",
      customersEmpty: "Հաճախորդների տվյալներ դեռ չկան",
      ledgerTitle: "Եկամուտների և գործարքների շարժի մատյան",
      ledgerTabs: {
        all: "Բոլորը",
        booking: "Ամրագրումներ և պատվերներ",
        ad_spend: "Գովազդային ծախսեր",
        manual: "Ավելացված գործարքներ",
      },
      searchPlaceholder: "Որոնել հաճախորդ, հեռախոս, ծառայություն...",
      allStatuses: "Բոլոր կարգավիճակները",
      allPayStatuses: "Բոլոր վճարումները",
      markFullPaid: "Փակել վճարումը",
      editSettlement: "Կարգավորել",
      deleteEntry: "Ջնջել",
      remainingTag: "Մնացորդ՝",
      collectedTag: "Վճարված՝",
      totalTag: "Ընդհ․՝",
      emptyLedger: "Այս ֆիլտրերով գործարքներ չեն գտնվել",
      statuses: {
        pending: "Սպասման մեջ",
        confirmed: "Հաստատված",
        completed: "Ավարտված",
        cancelled: "Չեղարկված",
      } as Record<string, string>,
      payStatuses: {
        unpaid: "Չվճարված",
        deposit_paid: "Կանխավճար",
        fully_paid: "Վճարված է",
        refunded: "Վերադարձ",
      } as Record<string, string>,
      adSpendBadge: "Գովազդ կայքում",
      manualIncomeBadge: "Ձեռքով մուտք",
      manualExpenseBadge: "Ձեռքով ծախս",
      manualRefundBadge: "Վերադարձ",
      sortFrequent: "Հաճախակի",
      sortSpent: "Խոշոր գումարով",
      customerSearchPlaceholder: "Որոնել հաճախորդ կամ հեռախոս...",
      frequentBadge: "Հաճախակի",
      menuOrdersShort: "մենյու",
      serviceShort: "ամրագրում",
      giftCoinsBtn: "Նվիրել միավորներ",
      noAccountTag: "Գրանցված հաշիվ չկա",
      giftedTag: (amt: number) => `Նվիրվել է +${amt.toLocaleString()} Coin`,
      recentGiftsTitle: "Վերջին ուղարկված նվեր միավորները",
    },
    ru: {
      pageTitle: "Движение доходов с сайта",
      pageSubtitle:
        "Полный контроль заказов, броней, предоплат, комиссий, рекламных расходов и чистой прибыли.",
      addEntry: "Добавить операцию",
      exportExcel: "Скачать Excel",
      noBusinessTitle: "У вас пока нет профиля бизнеса",
      noBusinessDesc: "Создайте профиль компании для отслеживания доходов с платформы.",
      periods: {
        "1d": "Сегодня",
        "7d": "7 дней",
        "14d": "14 дней",
        "1m": "30 дней",
        "3m": "3 мес",
        "6m": "6 мес",
        "1y": "1 год",
        all: "Всё время",
        custom: "Период",
      } as Record<string, string>,
      allBranches: "Все филиалы",
      byCreated: "По дате заказа",
      byService: "По дате визита",
      kpiGross: "Объём заказов",
      kpiGrossSub: (n: number) => `${n} активных/заверш. заказов`,
      kpiRealized: "Подтверждённый доход",
      kpiRealizedSub: (done: number, rate: number) => `${done} завершено (${rate}%)`,
      kpiCollected: "Фактически получено",
      kpiCollectedSub: "Онлайн-депозиты и оплаты",
      kpiPending: "Ожидается к доплате",
      kpiPendingSub: (n: number, val: number) =>
        n > 0 ? `${n} предстоящих (${val.toLocaleString()} ֏)` : "Нет предстоящих броней",
      kpiExpenses: "Комиссия и реклама",
      kpiExpensesSub: (comm: number, rate: number, ads: number) =>
        `Ком. ${rate}% (${comm.toLocaleString()} ֏) · Реклама ${ads.toLocaleString()} ֏`,
      kpiNet: "Чистая прибыль и ср. чек",
      kpiNetSub: (avg: number, roi: number | null) =>
        roi !== null
          ? `Ср. чек: ${avg.toLocaleString()} ֏ · ROI рекламы ${roi > 0 ? `+${roi}%` : `${roi}%`}`
          : `Ср. чек: ${avg.toLocaleString()} ֏`,
      breakdownTitle: "Структура оплат и источников",
      sourceMenuOrders: "Онлайн-заказы из меню",
      sourceServices: "Услуги и пакеты",
      sourceManual: "Ручной доход",
      payFull: "Полностью оплачено",
      payDeposit: "50% депозит",
      payUnpaid: "Оплата на месте",
      payRefunded: "Возвращено",
      planCommissionTitle: "Комиссия платформы",
      planCommissionHint: (plan: string, rate: number, savePro: number, savePrem: number) =>
        rate === 0
          ? `Тариф ${plan.toUpperCase()} (0% комиссии) — комиссия не взимается.`
          : `${plan.toUpperCase()} (${rate}%) · С Pro вы бы сэкономили ${savePro.toLocaleString()} ֏, с Premium — ${savePrem.toLocaleString()} ֏`,
      upgradePlan: "Улучшить тариф",
      topItemsTitle: "Топ блюд и услуг по выручке",
      topItemsEmpty: "Нет данных о продажах за выбранный период",
      ordersUnit: "заказ.",
      qtyUnit: "шт.",
      branchesTitle: "Доход по филиалам",
      customersTitle: "Постоянные клиенты",
      customersEmpty: "Данные клиентов пока отсутствуют",
      ledgerTitle: "Журнал движения средств",
      ledgerTabs: {
        all: "Все",
        booking: "Брони и заказы",
        ad_spend: "Реклама",
        manual: "Ручные записи",
      },
      searchPlaceholder: "Поиск по клиенту, телефону, услуге...",
      allStatuses: "Все статусы",
      allPayStatuses: "Все оплаты",
      markFullPaid: "Закрыть оплату",
      editSettlement: "Настроить",
      deleteEntry: "Удалить",
      remainingTag: "Остаток:",
      collectedTag: "Оплачено:",
      totalTag: "Итого:",
      emptyLedger: "По текущим фильтрам операций не найдено",
      statuses: {
        pending: "Ожидает",
        confirmed: "Подтверждено",
        completed: "Завершено",
        cancelled: "Отменено",
      } as Record<string, string>,
      payStatuses: {
        unpaid: "Не оплачено",
        deposit_paid: "Депозит",
        fully_paid: "Оплачено",
        refunded: "Возврат",
      } as Record<string, string>,
      adSpendBadge: "Реклама на сайте",
      manualIncomeBadge: "Ручной доход",
      manualExpenseBadge: "Ручной расход",
      manualRefundBadge: "Возврат",
      sortFrequent: "Частые гости",
      sortSpent: "По сумме",
      customerSearchPlaceholder: "Поиск клиента или телефона...",
      frequentBadge: "Постоянный",
      menuOrdersShort: "меню",
      serviceShort: "броней",
      giftCoinsBtn: "Подарить баллы",
      noAccountTag: "Нет аккаунта",
      giftedTag: (amt: number) => `Подарено +${amt.toLocaleString()} Coin`,
      recentGiftsTitle: "Недавно отправленные подарки",
    },
    en: {
      pageTitle: "Website Revenue Movement",
      pageSubtitle:
        "Complete tracking of website bookings, menu pre-orders, deposits, expenses, commissions, and net profit.",
      addEntry: "Add Entry",
      exportExcel: "Export Excel",
      noBusinessTitle: "No business profile yet",
      noBusinessDesc: "Create your business profile to start tracking platform revenue.",
      periods: {
        "1d": "Today",
        "7d": "7 days",
        "14d": "14 days",
        "1m": "30 days",
        "3m": "3 months",
        "6m": "6 months",
        "1y": "1 year",
        all: "All time",
        custom: "Custom",
      } as Record<string, string>,
      allBranches: "All branches",
      byCreated: "By order date",
      byService: "By visit date",
      kpiGross: "Gross Order Volume",
      kpiGrossSub: (n: number) => `${n} active/completed orders`,
      kpiRealized: "Realized Revenue",
      kpiRealizedSub: (done: number, rate: number) => `${done} completed (${rate}%)`,
      kpiCollected: "Cash Collected",
      kpiCollectedSub: "Online deposits + settled",
      kpiPending: "Pending Collection",
      kpiPendingSub: (n: number, val: number) =>
        n > 0 ? `${n} upcoming (${val.toLocaleString()} ֏)` : "No upcoming bookings",
      kpiExpenses: "Platform Fee & Ads",
      kpiExpensesSub: (comm: number, rate: number, ads: number) =>
        `${rate}% fee (${comm.toLocaleString()} ֏) · Ads ${ads.toLocaleString()} ֏`,
      kpiNet: "Net Profit & Avg Ticket",
      kpiNetSub: (avg: number, roi: number | null) =>
        roi !== null
          ? `Avg check: ${avg.toLocaleString()} ֏ · Ad ROI ${roi > 0 ? `+${roi}%` : `${roi}%`}`
          : `Avg check: ${avg.toLocaleString()} ֏`,
      breakdownTitle: "Payment & Source Breakdown",
      sourceMenuOrders: "Menu Online Orders",
      sourceServices: "Services & Packages",
      sourceManual: "Manual Website Income",
      payFull: "Fully Paid",
      payDeposit: "50% Deposit",
      payUnpaid: "Pay at Venue",
      payRefunded: "Refunded",
      planCommissionTitle: "Platform Commission",
      planCommissionHint: (plan: string, rate: number, savePro: number, savePrem: number) =>
        rate === 0
          ? `${plan.toUpperCase()} plan (0% fee) — zero commission deducted.`
          : `${plan.toUpperCase()} (${rate}%) · Save ${savePro.toLocaleString()} ֏ on Pro or ${savePrem.toLocaleString()} ֏ on Premium`,
      upgradePlan: "Upgrade Plan",
      topItemsTitle: "Top Revenue Dishes & Services",
      topItemsEmpty: "No sales recorded in this period",
      ordersUnit: "orders",
      qtyUnit: "qty",
      branchesTitle: "Revenue by Branch",
      customersTitle: "Top & Repeat Website Clients",
      customersEmpty: "No customer records yet",
      ledgerTitle: "Cashflow & Transactions Ledger",
      ledgerTabs: {
        all: "All",
        booking: "Bookings & Orders",
        ad_spend: "Ad Spend",
        manual: "Manual Entries",
      },
      searchPlaceholder: "Search customer, phone, service...",
      allStatuses: "All statuses",
      allPayStatuses: "All payments",
      markFullPaid: "Mark Paid",
      editSettlement: "Edit Payment",
      deleteEntry: "Delete",
      remainingTag: "Due:",
      collectedTag: "Paid:",
      totalTag: "Total:",
      emptyLedger: "No transactions match your filters",
      statuses: {
        pending: "Pending",
        confirmed: "Confirmed",
        completed: "Completed",
        cancelled: "Cancelled",
      } as Record<string, string>,
      payStatuses: {
        unpaid: "Unpaid",
        deposit_paid: "Deposit",
        fully_paid: "Paid",
        refunded: "Refunded",
      } as Record<string, string>,
      adSpendBadge: "Site Ad Campaign",
      manualIncomeBadge: "Manual Income",
      manualExpenseBadge: "Manual Expense",
      manualRefundBadge: "Refund",
      sortFrequent: "Most Frequent",
      sortSpent: "Highest Spend",
      customerSearchPlaceholder: "Search customer or phone...",
      frequentBadge: "Repeat",
      menuOrdersShort: "menu",
      serviceShort: "bookings",
      giftCoinsBtn: "Gift Points",
      noAccountTag: "No user account",
      giftedTag: (amt: number) => `Gifted +${amt.toLocaleString()} Coins`,
      recentGiftsTitle: "Recent Gifted Points",
    },
  }[lang];

  const filteredMovements = useMemo(() => {
    const raw: any[] = Array.isArray(revenueData?.movements) ? revenueData.movements : [];
    const q = searchQuery.trim().toLowerCase();

    return raw.filter((m) => {
      if (ledgerTypeFilter === "booking" && m.kind !== "booking") return false;
      if (ledgerTypeFilter === "ad_spend" && m.kind !== "ad_spend") return false;
      if (
        ledgerTypeFilter === "manual" &&
        !["manual_income", "manual_expense", "manual_refund"].includes(m.kind)
      ) {
        return false;
      }

      if (m.kind === "booking") {
        if (bookingStatusFilter !== "all" && m.status !== bookingStatusFilter) return false;
        if (paymentStatusFilter !== "all" && m.paymentStatus !== paymentStatusFilter) return false;
      }

      if (q) {
        const hay = [
          m.title,
          m.customerName,
          m.customerPhone,
          m.locationName,
          m.notes,
          m.settlementNote,
          m.targetItemName,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  }, [revenueData, ledgerTypeFilter, bookingStatusFilter, paymentStatusFilter, searchQuery]);

  const sortedCustomers = useMemo(() => {
    const raw: TopCustomerItem[] = Array.isArray(revenueData?.breakdowns?.topCustomers)
      ? revenueData.breakdowns.topCustomers
      : [];
    const q = customerSearch.trim().toLowerCase();
    const filtered = q
      ? raw.filter((c) =>
          [c.name, c.phone, c.username]
            .filter(Boolean)
            .join(" ")
            .toLowerCase()
            .includes(q)
        )
      : raw;

    return [...filtered].sort((a, b) => {
      if (customerSortMode === "spent") {
        if (b.totalSpent !== a.totalSpent) return b.totalSpent - a.totalSpent;
        return b.bookingsCount - a.bookingsCount;
      }
      if (b.bookingsCount !== a.bookingsCount) return b.bookingsCount - a.bookingsCount;
      return b.totalSpent - a.totalSpent;
    });
  }, [revenueData, customerSortMode, customerSearch]);

  const handleQuickMarkPaid = async (bookingRow: any) => {
    setBusyRowId(bookingRow.id);
    try {
      await api.patch(`/bookings/${bookingRow.id}/settlement`, {
        status: "completed",
        paymentStatus: "fully_paid",
        paidAmount: Number(bookingRow.totalPrice) || 0,
      });
      await fetchRevenue();
    } catch (err) {
      console.warn("Quick mark paid failed:", err);
    } finally {
      setBusyRowId(null);
    }
  };

  const handleDeleteManualEntry = async (entryId: string) => {
    if (!selectedBusinessId) return;
    setBusyRowId(entryId);
    try {
      await api.delete(`/businesses/${selectedBusinessId}/revenue/entries/${entryId}`);
      await fetchRevenue();
    } catch (err) {
      console.warn("Delete revenue entry failed:", err);
    } finally {
      setBusyRowId(null);
    }
  };

  const handleExportExcel = () => {
    if (!revenueData) return;

    const currentBiz = businesses.find((b) => b._id === selectedBusinessId) || businesses[0];
    const businessName = currentBiz?.name || "Business";
    const activeLoc =
      locationFilter !== "all"
        ? (revenueData?.locations || []).find((l: any) => l.id === locationFilter)
        : null;
    const branchLabel = activeLoc ? activeLoc.name || activeLoc.address : labels.allBranches;
    const periodLabel =
      period === "custom"
        ? `${customStart || ""} — ${customEnd || ""}`
        : labels.periods[period] || period;
    const dateBasisLabel = dateBasis === "service" ? labels.byService : labels.byCreated;

    const bytes = buildRevenueExcelReportBytes({
      revenueData,
      businessName,
      periodLabel,
      branchLabel,
      dateBasisLabel,
      lang,
      locale,
    });

    const safeBizSlug = String(businessName)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/gi, "-")
      .replace(/^-|-$/g, "") || "business";
    const rangeTag =
      period === "custom" && customStart && customEnd
        ? `${customStart}_${customEnd}`
        : period;

    const blob = new Blob([bytes.buffer as ArrayBuffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `treeo-revenue-${safeBizSlug}-${rangeTag}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loadingBusinesses) {
    return (
      <ProtectedRoute>
        <div className="flex h-64 items-center justify-center">
          <Loader2 className="w-7 h-7 animate-spin text-emerald-500" />
        </div>
      </ProtectedRoute>
    );
  }

  if (businesses.length === 0) {
    return (
      <ProtectedRoute>
        <div className="max-w-3xl mx-auto rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-8 text-center space-y-3">
          <Wallet className="w-10 h-10 text-emerald-500 mx-auto" />
          <h1 className="text-xl font-bold">{labels.noBusinessTitle}</h1>
          <p className="text-sm text-[hsl(var(--muted-foreground))]">{labels.noBusinessDesc}</p>
        </div>
      </ProtectedRoute>
    );
  }

  const s = revenueData?.summary || {};
  const upcoming = revenueData?.upcomingPipeline || {};
  const locations = revenueData?.locations || [];
  const breakdowns = revenueData?.breakdowns || {};
  const upgradeSavings = revenueData?.upgradeSavings || {};
  const maxItemRev =
    Array.isArray(breakdowns.topItems) && breakdowns.topItems.length > 0
      ? Math.max(...breakdowns.topItems.map((i: any) => i.revenue || 0), 1)
      : 1;

  const renderGrowthBadge = (val?: number | null) => {
    if (typeof val !== "number") return null;
    const positive = val >= 0;
    return (
      <span
        className={`inline-flex items-center gap-0.5 text-[11px] font-bold tabular-nums ${
          positive ? "text-emerald-600 dark:text-emerald-400" : "text-red-500"
        }`}
      >
        {positive ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
        {positive ? `+${val}%` : `${val}%`}
      </span>
    );
  };

  return (
    <ProtectedRoute>
      <div className="max-w-7xl mx-auto space-y-6 pb-16">
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-[hsl(var(--border))]">
          <div className="space-y-1">
            <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2.5">
              <span className="p-2 rounded-xl bg-emerald-500/12 text-emerald-500">
                <Wallet className="w-5 h-5" />
              </span>
              <span>{labels.pageTitle}</span>
            </h1>
            <p className="text-xs sm:text-sm text-[hsl(var(--muted-foreground))]">
              {labels.pageSubtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {businesses.length > 1 && (
              <select
                value={selectedBusinessId}
                onChange={(e) => {
                  setSelectedBusinessId(e.target.value);
                  setLocationFilter("all");
                }}
                className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] px-3 py-2 text-xs font-semibold outline-none focus:border-emerald-500"
              >
                {businesses.map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.name}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              disabled={!revenueData || loadingData}
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] hover:bg-[hsl(var(--muted))] text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{labels.exportExcel}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsAddEntryOpen(true)}
              className="btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{labels.addEntry}</span>
            </button>
          </div>
        </div>

        {/* Filters Bar */}
        <div className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-3.5 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {PERIOD_OPTIONS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  period === p
                    ? "bg-emerald-500 text-white shadow-sm"
                    : "bg-[hsl(var(--background))]/60 text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
                }`}
              >
                {labels.periods[p]}
              </button>
            ))}

            {period === "custom" && (
              <div className="flex flex-wrap items-center gap-1.5 pl-1">
                <input
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-2.5 py-1 text-xs outline-none focus:border-emerald-500"
                />
                <span className="text-xs text-[hsl(var(--muted-foreground))]">—</span>
                <input
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-2.5 py-1 text-xs outline-none focus:border-emerald-500"
                />
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {locations.length > 0 && (
              <select
                value={locationFilter}
                onChange={(e) => setLocationFilter(e.target.value)}
                className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3 py-1.5 text-xs font-medium outline-none focus:border-emerald-500"
              >
                <option value="all">{labels.allBranches}</option>
                {locations.map((loc: any) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.name || loc.address}
                  </option>
                ))}
              </select>
            )}

            <div className="inline-flex items-center p-0.5 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))]/60">
              <button
                type="button"
                onClick={() => setDateBasis("created")}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                  dateBasis === "created"
                    ? "bg-[hsl(var(--card))] text-[hsl(var(--foreground))] shadow-sm"
                    : "text-[hsl(var(--muted-foreground))]"
                }`}
              >
                {labels.byCreated}
              </button>
              <button
                type="button"
                onClick={() => setDateBasis("service")}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                  dateBasis === "service"
                    ? "bg-[hsl(var(--card))] text-[hsl(var(--foreground))] shadow-sm"
                    : "text-[hsl(var(--muted-foreground))]"
                }`}
              >
                {labels.byService}
              </button>
            </div>

            {loadingData && <Loader2 className="w-4 h-4 animate-spin text-emerald-500" />}
          </div>
        </div>

        {/* 6 KPI Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-5">
            <div className="flex items-center justify-between mb-2.5">
              <span className="p-2 rounded-xl bg-emerald-500/10 text-emerald-500">
                <Receipt className="w-4 h-4" />
              </span>
              {renderGrowthBadge(s.growth?.grossOrderVolumePct)}
            </div>
            <div className="text-2xl font-bold tabular-nums">
              {Number(s.grossOrderVolume || 0).toLocaleString()} ֏
            </div>
            <div className="text-xs font-semibold mt-0.5">{labels.kpiGross}</div>
            <div className="text-[11px] text-[hsl(var(--muted-foreground))] mt-1">
              {labels.kpiGrossSub(s.activeBookingsCount || 0)}
            </div>
          </div>

          <div className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-5">
            <div className="flex items-center justify-between mb-2.5">
              <span className="p-2 rounded-xl bg-green-500/10 text-green-600">
                <CheckCircle2 className="w-4 h-4" />
              </span>
              {renderGrowthBadge(s.growth?.realizedRevenuePct)}
            </div>
            <div className="text-2xl font-bold tabular-nums">
              {Number(s.realizedRevenue || 0).toLocaleString()} ֏
            </div>
            <div className="text-xs font-semibold mt-0.5">{labels.kpiRealized}</div>
            <div className="text-[11px] text-[hsl(var(--muted-foreground))] mt-1">
              {labels.kpiRealizedSub(s.completedCount || 0, s.completionRatePercent || 0)}
            </div>
          </div>

          <div className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-5">
            <div className="flex items-center justify-between mb-2.5">
              <span className="p-2 rounded-xl bg-cyan-500/10 text-cyan-500">
                <Wallet className="w-4 h-4" />
              </span>
              {renderGrowthBadge(s.growth?.collectedCashPct)}
            </div>
            <div className="text-2xl font-bold tabular-nums">
              {Number(s.collectedCash || 0).toLocaleString()} ֏
            </div>
            <div className="text-xs font-semibold mt-0.5">{labels.kpiCollected}</div>
            <div className="text-[11px] text-[hsl(var(--muted-foreground))] mt-1">
              {labels.kpiCollectedSub}
            </div>
          </div>

          <div className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-5">
            <div className="flex items-center justify-between mb-2.5">
              <span className="p-2 rounded-xl bg-amber-500/10 text-amber-500">
                <Clock className="w-4 h-4" />
              </span>
            </div>
            <div className="text-2xl font-bold tabular-nums">
              {Number(s.pendingCollection || 0).toLocaleString()} ֏
            </div>
            <div className="text-xs font-semibold mt-0.5">{labels.kpiPending}</div>
            <div className="text-[11px] text-[hsl(var(--muted-foreground))] mt-1 truncate">
              {labels.kpiPendingSub(upcoming.count || 0, Number(upcoming.totalValue || 0))}
            </div>
          </div>

          <div className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-5">
            <div className="flex items-center justify-between mb-2.5">
              <span className="p-2 rounded-xl bg-rose-500/10 text-rose-500">
                <ArrowUpRight className="w-4 h-4" />
              </span>
            </div>
            <div className="text-2xl font-bold tabular-nums text-rose-600 dark:text-rose-400">
              {Number(s.totalOutflows || 0).toLocaleString()} ֏
            </div>
            <div className="text-xs font-semibold mt-0.5">{labels.kpiExpenses}</div>
            <div className="text-[11px] text-[hsl(var(--muted-foreground))] mt-1 truncate">
              {labels.kpiExpensesSub(
                Number(s.platformCommission || 0),
                Number(s.commissionRate ?? 7),
                Number(s.adSpend || 0)
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-5">
            <div className="flex items-center justify-between mb-2.5">
              <span className="p-2 rounded-xl bg-blue-500/10 text-blue-500">
                <TrendingUp className="w-4 h-4" />
              </span>
              {renderGrowthBadge(s.growth?.netRevenuePct)}
            </div>
            <div
              className={`text-2xl font-bold tabular-nums ${
                Number(s.netRevenue || 0) < 0 ? "text-rose-500" : ""
              }`}
            >
              {Number(s.netRevenue || 0).toLocaleString()} ֏
            </div>
            <div className="text-xs font-semibold mt-0.5">{labels.kpiNet}</div>
            <div className="text-[11px] text-[hsl(var(--muted-foreground))] mt-1 truncate">
              {labels.kpiNetSub(Number(s.avgOrderValue || 0), s.adRoiPercent ?? null)}
            </div>
          </div>
        </div>

        {/* Chart + Payment/Source Breakdown */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8">
            <RevenueMovementChart
              timeseries={revenueData?.timeseries || []}
              granularity={revenueData?.granularity || "day"}
            />
          </div>

          <div className="lg:col-span-4 rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-5 sm:p-6 shadow-sm flex flex-col justify-between gap-5">
            <div className="space-y-4">
              <h3 className="text-base font-bold">{labels.breakdownTitle}</h3>

              {/* By Source */}
              <div className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2 py-1.5 border-b border-[hsl(var(--border))]/60">
                  <span className="text-[hsl(var(--muted-foreground))]">{labels.sourceMenuOrders}</span>
                  <span className="font-bold tabular-nums">
                    {Number(breakdowns.bySource?.menuOrders?.total || 0).toLocaleString()} ֏ (
                    {breakdowns.bySource?.menuOrders?.count || 0})
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 py-1.5 border-b border-[hsl(var(--border))]/60">
                  <span className="text-[hsl(var(--muted-foreground))]">{labels.sourceServices}</span>
                  <span className="font-bold tabular-nums">
                    {Number(breakdowns.bySource?.serviceBookings?.total || 0).toLocaleString()} ֏ (
                    {breakdowns.bySource?.serviceBookings?.count || 0})
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 py-1.5 border-b border-[hsl(var(--border))]/60">
                  <span className="text-[hsl(var(--muted-foreground))]">{labels.sourceManual}</span>
                  <span className="font-bold tabular-nums">
                    {Number(breakdowns.bySource?.manualIncome?.total || 0).toLocaleString()} ֏ (
                    {breakdowns.bySource?.manualIncome?.count || 0})
                  </span>
                </div>
              </div>

              {/* By Payment Status */}
              <div className="grid grid-cols-2 gap-2 text-xs pt-1">
                <div className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))]/50 p-2.5">
                  <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                    {labels.payFull}
                  </div>
                  <div className="font-bold tabular-nums mt-0.5">
                    {Number(breakdowns.byPaymentStatus?.fully_paid?.totalAmount || 0).toLocaleString()} ֏
                  </div>
                </div>
                <div className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))]/50 p-2.5">
                  <div className="text-[11px] text-cyan-600 dark:text-cyan-400 font-semibold">
                    {labels.payDeposit}
                  </div>
                  <div className="font-bold tabular-nums mt-0.5">
                    {Number(breakdowns.byPaymentStatus?.deposit_paid?.paidAmount || 0).toLocaleString()} ֏
                  </div>
                </div>
                <div className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))]/50 p-2.5">
                  <div className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold">
                    {labels.payUnpaid}
                  </div>
                  <div className="font-bold tabular-nums mt-0.5">
                    {Number(breakdowns.byPaymentStatus?.unpaid?.totalAmount || 0).toLocaleString()} ֏
                  </div>
                </div>
                <div className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))]/50 p-2.5">
                  <div className="text-[11px] text-rose-600 dark:text-rose-400 font-semibold">
                    {labels.payRefunded}
                  </div>
                  <div className="font-bold tabular-nums mt-0.5">
                    {Number(s.refundedTotal || 0).toLocaleString()} ֏
                  </div>
                </div>
              </div>
            </div>

            {/* Platform Commission Insight */}
            <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs font-bold">
                <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {labels.planCommissionTitle}
                </span>
                <span className="tabular-nums">{s.commissionRate ?? 7}%</span>
              </div>
              <p className="text-[11px] text-[hsl(var(--muted-foreground))] leading-relaxed">
                {labels.planCommissionHint(
                  s.plan || "starter",
                  Number(s.commissionRate ?? 7),
                  Number(upgradeSavings.toPro || 0),
                  Number(upgradeSavings.toPremium || 0)
                )}
              </p>
              {Number(s.commissionRate ?? 7) > 0 && (
                <Link
                  href="/dashboard/settings"
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline"
                >
                  <span>{labels.upgradePlan}</span>
                  <ArrowUpRight className="w-3 h-3" />
                </Link>
              )}
            </div>
          </div>
        </div>

        {/* Insights Row: Top Revenue Items + Branch & Customer Breakdown */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Top Dishes & Services */}
          <div className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-5 sm:p-6 shadow-sm space-y-4">
            <h3 className="text-base font-bold flex items-center gap-2">
              <Utensils className="w-4 h-4 text-emerald-500" />
              <span>{labels.topItemsTitle}</span>
            </h3>
            {Array.isArray(breakdowns.topItems) && breakdowns.topItems.length > 0 ? (
              <div className="space-y-3">
                {breakdowns.topItems.map((item: any, idx: number) => {
                  const pct = Math.max(6, Math.round(((item.revenue || 0) / maxItemRev) * 100));
                  return (
                    <div key={`${item.name}-${idx}`} className="space-y-1">
                      <div className="flex items-center justify-between gap-3 text-xs">
                        <div className="min-w-0 flex items-center gap-2">
                          <span className="w-5 h-5 rounded-md bg-[hsl(var(--muted))] text-[10px] font-bold flex items-center justify-center shrink-0 tabular-nums">
                            {idx + 1}
                          </span>
                          <span className="font-semibold truncate">{item.name}</span>
                          <span className="text-[11px] text-[hsl(var(--muted-foreground))] shrink-0 tabular-nums">
                            · {item.quantity > 1 ? `${item.quantity} ${labels.qtyUnit}` : `${item.ordersCount} ${labels.ordersUnit}`}
                          </span>
                        </div>
                        <span className="font-bold tabular-nums shrink-0">
                          {Number(item.revenue || 0).toLocaleString()} ֏
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[hsl(var(--muted))] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-emerald-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-8 text-center text-xs text-[hsl(var(--muted-foreground))]">
                {labels.topItemsEmpty}
              </div>
            )}
          </div>

          {/* Branches & Top Repeat Customers */}
          <div className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-5 sm:p-6 shadow-sm space-y-5">
            {Array.isArray(breakdowns.byBranch) && breakdowns.byBranch.length > 0 && (
              <div className="space-y-3">
                <h3 className="text-base font-bold flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-emerald-500" />
                  <span>{labels.branchesTitle}</span>
                </h3>
                <div className="divide-y divide-[hsl(var(--border))]/70 rounded-xl border border-[hsl(var(--border))] overflow-hidden">
                  {breakdowns.byBranch.map((br: any) => (
                    <div
                      key={br.locationId}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs bg-[hsl(var(--background))]/40"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold truncate">{br.name}</div>
                        <div className="text-[11px] text-[hsl(var(--muted-foreground))] truncate">
                          {br.bookingsCount} {labels.ordersUnit} · {labels.collectedTag}{" "}
                          {Number(br.collectedCash || 0).toLocaleString()} ֏
                        </div>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <div className="font-bold text-emerald-600 dark:text-emerald-400">
                          {Number(br.realizedRevenue || 0).toLocaleString()} ֏
                        </div>
                        {Number(br.pendingBalance) > 0 && (
                          <div className="text-[10px] text-amber-600 dark:text-amber-400">
                            +{Number(br.pendingBalance).toLocaleString()} ֏
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h3 className="text-base font-bold flex items-center gap-2">
                  <Users className="w-4 h-4 text-cyan-500" />
                  <span>{labels.customersTitle}</span>
                  {sortedCustomers.length > 0 && (
                    <span className="text-xs font-semibold text-[hsl(var(--muted-foreground))] tabular-nums">
                      ({sortedCustomers.length})
                    </span>
                  )}
                </h3>

                <div className="inline-flex items-center p-0.5 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))]/60 self-start sm:self-auto">
                  <button
                    type="button"
                    onClick={() => setCustomerSortMode("frequent")}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition-all ${
                      customerSortMode === "frequent"
                        ? "bg-emerald-500 text-white shadow-sm"
                        : "text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
                    }`}
                  >
                    {labels.sortFrequent}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCustomerSortMode("spent")}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition-all ${
                      customerSortMode === "spent"
                        ? "bg-emerald-500 text-white shadow-sm"
                        : "text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
                    }`}
                  >
                    {labels.sortSpent}
                  </button>
                </div>
              </div>

              {Array.isArray(breakdowns.topCustomers) && breakdowns.topCustomers.length > 4 && (
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[hsl(var(--muted-foreground))] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={customerSearch}
                    onChange={(e) => setCustomerSearch(e.target.value)}
                    placeholder={labels.customerSearchPlaceholder}
                    className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] pl-8 pr-3 py-1.5 text-xs outline-none focus:border-emerald-500"
                  />
                </div>
              )}

              {sortedCustomers.length > 0 ? (
                <div className="divide-y divide-[hsl(var(--border))]/70 rounded-xl border border-[hsl(var(--border))] overflow-hidden max-h-[420px] overflow-y-auto overscroll-contain">
                  {sortedCustomers.map((cust) => (
                    <div
                      key={cust.customerKey}
                      className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs bg-[hsl(var(--background))]/40 hover:bg-[hsl(var(--muted))]/20 transition-colors"
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        {cust.avatar ? (
                          <img
                            src={cust.avatar}
                            alt={cust.name}
                            className="w-9 h-9 rounded-full object-cover border border-[hsl(var(--border))] shrink-0 mt-0.5"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-full bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 font-bold flex items-center justify-center shrink-0 mt-0.5">
                            {(cust.name || "C").charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-[hsl(var(--foreground))] truncate">
                              {cust.name}
                            </span>
                            {cust.username && (
                              <span className="text-[11px] text-[hsl(var(--muted-foreground))]">
                                @{cust.username}
                              </span>
                            )}
                            {cust.bookingsCount >= 2 && (
                              <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                                {labels.frequentBadge}
                              </span>
                            )}
                            {cust.totalGiftedCoins > 0 && (
                              <span className="px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-bold tabular-nums inline-flex items-center gap-1">
                                <Gift className="w-2.5 h-2.5" />
                                {labels.giftedTag(cust.totalGiftedCoins)}
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-[hsl(var(--muted-foreground))]">
                            {cust.phone && <span>{cust.phone}</span>}
                            <span className="font-semibold text-[hsl(var(--foreground))]/80 tabular-nums">
                              {cust.bookingsCount} {labels.ordersUnit}
                            </span>
                            {(cust.menuOrdersCount > 0 || cust.serviceBookingsCount > 0) && (
                              <span className="tabular-nums">
                                ({cust.menuOrdersCount > 0 ? `${cust.menuOrdersCount} ${labels.menuOrdersShort}` : ""}
                                {cust.menuOrdersCount > 0 && cust.serviceBookingsCount > 0 ? " · " : ""}
                                {cust.serviceBookingsCount > 0 ? `${cust.serviceBookingsCount} ${labels.serviceShort}` : ""})
                              </span>
                            )}
                            {cust.lastVisit && (
                              <span className="tabular-nums">
                                · {new Date(cust.lastVisit).toLocaleDateString()}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
                        <div className="text-left sm:text-right tabular-nums">
                          <div className="font-bold text-[hsl(var(--foreground))]">
                            {Number(cust.totalSpent || 0).toLocaleString()} ֏
                          </div>
                          {cust.hasAccount ? (
                            <div className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 inline-flex items-center gap-1">
                              <Coins className="w-3 h-3" />
                              {Number(cust.treeoCoins || 0).toLocaleString()} Coin
                            </div>
                          ) : (
                            <div className="text-[10px] text-[hsl(var(--muted-foreground))]">
                              {labels.noAccountTag}
                            </div>
                          )}
                        </div>

                        {cust.hasAccount && (
                          <button
                            type="button"
                            onClick={() => setGiftTargetCustomer(cust)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-500/12 text-amber-700 dark:text-amber-300 border border-amber-500/25 hover:bg-amber-500/20 text-[11px] font-bold transition-colors cursor-pointer shrink-0"
                          >
                            <Gift className="w-3.5 h-3.5" />
                            <span>{labels.giftCoinsBtn}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-5 text-center text-xs text-[hsl(var(--muted-foreground))]">
                  {labels.customersEmpty}
                </div>
              )}

              {Array.isArray(revenueData?.recentCoinGifts) && revenueData.recentCoinGifts.length > 0 && (
                <div className="rounded-xl border border-amber-500/25 bg-amber-500/[0.04] p-3 space-y-2">
                  <div className="text-[11px] font-bold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                    <Gift className="w-3.5 h-3.5" />
                    <span>{labels.recentGiftsTitle}</span>
                  </div>
                  <div className="space-y-1.5 max-h-28 overflow-y-auto overscroll-contain">
                    {revenueData.recentCoinGifts.slice(0, 5).map((g: any) => (
                      <div
                        key={g.id}
                        className="flex items-center justify-between gap-2 text-[11px] text-[hsl(var(--muted-foreground))]"
                      >
                        <span className="truncate">
                          <strong className="text-[hsl(var(--foreground))]">{g.recipientName}</strong>
                          {g.message ? ` — «${g.message}»` : ""}
                        </span>
                        <span className="font-bold text-amber-600 dark:text-amber-400 tabular-nums shrink-0">
                          +{Number(g.amount || 0).toLocaleString()} Coin
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Full Cashflow & Transactions Movement Ledger */}
        <section className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] shadow-sm overflow-hidden">
          <div className="p-5 border-b border-[hsl(var(--border))] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="text-base font-bold flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-emerald-500" />
                <span>{labels.ledgerTitle}</span>
                <span className="text-xs font-semibold text-[hsl(var(--muted-foreground))] tabular-nums">
                  ({filteredMovements.length})
                </span>
              </h2>

              <div className="flex flex-wrap items-center gap-1.5">
                {(["all", "booking", "ad_spend", "manual"] as const).map((tKey) => (
                  <button
                    key={tKey}
                    type="button"
                    onClick={() => setLedgerTypeFilter(tKey)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      ledgerTypeFilter === tKey
                        ? "bg-emerald-500 text-white"
                        : "bg-[hsl(var(--background))]/70 text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
                    }`}
                  >
                    {labels.ledgerTabs[tKey]}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-[hsl(var(--muted-foreground))] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={labels.searchPlaceholder}
                  className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] pl-9 pr-3.5 py-2 text-xs outline-none focus:border-emerald-500"
                />
              </div>

              {(ledgerTypeFilter === "all" || ledgerTypeFilter === "booking") && (
                <>
                  <select
                    value={bookingStatusFilter}
                    onChange={(e) => setBookingStatusFilter(e.target.value)}
                    className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3 py-2 text-xs font-medium outline-none focus:border-emerald-500"
                  >
                    <option value="all">{labels.allStatuses}</option>
                    <option value="pending">{labels.statuses.pending}</option>
                    <option value="confirmed">{labels.statuses.confirmed}</option>
                    <option value="completed">{labels.statuses.completed}</option>
                    <option value="cancelled">{labels.statuses.cancelled}</option>
                  </select>

                  <select
                    value={paymentStatusFilter}
                    onChange={(e) => setPaymentStatusFilter(e.target.value)}
                    className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3 py-2 text-xs font-medium outline-none focus:border-emerald-500"
                  >
                    <option value="all">{labels.allPayStatuses}</option>
                    <option value="fully_paid">{labels.payStatuses.fully_paid}</option>
                    <option value="deposit_paid">{labels.payStatuses.deposit_paid}</option>
                    <option value="unpaid">{labels.payStatuses.unpaid}</option>
                    <option value="refunded">{labels.payStatuses.refunded}</option>
                  </select>
                </>
              )}
            </div>
          </div>

          {filteredMovements.length === 0 ? (
            <div className="p-10 text-center text-xs text-[hsl(var(--muted-foreground))]">
              {labels.emptyLedger}
            </div>
          ) : (
            <div className="divide-y divide-[hsl(var(--border))]">
              {filteredMovements.map((m) => {
                if (m.kind === "booking") {
                  const isCancelled = m.status === "cancelled";
                  const canQuickMarkPaid =
                    !isCancelled &&
                    m.paymentStatus !== "refunded" &&
                    (m.paymentStatus !== "fully_paid" || m.remainingAmount > 0);

                  return (
                    <div
                      key={`b-${m.id}`}
                      className="p-4 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-[hsl(var(--muted))]/20 transition-colors"
                    >
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <span
                          className={`p-2 rounded-xl shrink-0 mt-0.5 ${
                            isCancelled
                              ? "bg-slate-500/10 text-slate-500"
                              : m.status === "completed" || m.paymentStatus === "fully_paid"
                              ? "bg-emerald-500/12 text-emerald-500"
                              : "bg-amber-500/12 text-amber-500"
                          }`}
                        >
                          <ArrowDownLeft className="w-4 h-4" />
                        </span>
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-bold truncate">{m.title}</span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                m.status === "completed"
                                  ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                                  : m.status === "confirmed"
                                  ? "bg-blue-500/12 text-blue-600 dark:text-blue-400"
                                  : m.status === "cancelled"
                                  ? "bg-red-500/12 text-red-600 dark:text-red-400"
                                  : "bg-amber-500/12 text-amber-600 dark:text-amber-400"
                              }`}
                            >
                              {labels.statuses[m.status] || m.status}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                m.paymentStatus === "fully_paid"
                                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                  : m.paymentStatus === "deposit_paid"
                                  ? "bg-cyan-500/15 text-cyan-700 dark:text-cyan-300"
                                  : m.paymentStatus === "refunded"
                                  ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                                  : "bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))]"
                              }`}
                            >
                              {labels.payStatuses[m.paymentStatus] || m.paymentStatus}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-[hsl(var(--muted-foreground))]">
                            <span className="font-medium text-[hsl(var(--foreground))]/85">
                              {m.customerName}
                            </span>
                            {m.customerPhone && <span>{m.customerPhone}</span>}
                            <span className="tabular-nums">
                              {new Date(m.date).toLocaleDateString()}
                              {m.timeSlot ? ` · ${m.timeSlot}` : ""}
                            </span>
                            {m.locationName && (
                              <span className="truncate max-w-[200px]">· {m.locationName}</span>
                            )}
                            {m.paymentCardLast4 && <span>•••• {m.paymentCardLast4}</span>}
                          </div>

                          {m.settlementNote && (
                            <p className="text-[11px] text-[hsl(var(--muted-foreground))] italic">
                              {m.settlementNote}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between lg:justify-end gap-3 shrink-0">
                        <div className="text-left lg:text-right tabular-nums">
                          <div className="text-sm font-bold">
                            {labels.totalTag} {Number(m.totalPrice || 0).toLocaleString()} ֏
                          </div>
                          <div className="flex items-center gap-2 text-[11px] text-[hsl(var(--muted-foreground))]">
                            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                              {labels.collectedTag} {Number(m.paidAmount || 0).toLocaleString()} ֏
                            </span>
                            {m.remainingAmount > 0 && (
                              <span className="text-amber-600 dark:text-amber-400 font-semibold">
                                · {labels.remainingTag} {Number(m.remainingAmount).toLocaleString()} ֏
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {canQuickMarkPaid && (
                            <button
                              type="button"
                              disabled={busyRowId === m.id}
                              onClick={() => handleQuickMarkPaid(m)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 hover:bg-emerald-500/20 text-xs font-semibold cursor-pointer disabled:opacity-50"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>{labels.markFullPaid}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setSettlingBooking(m)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--background))]/70 hover:border-emerald-500/50 text-xs font-semibold cursor-pointer"
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5" />
                            <span>{labels.editSettlement}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                }

                if (m.kind === "ad_spend") {
                  return (
                    <div
                      key={m.id}
                      className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-rose-500/[0.02]"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <span className="p-2 rounded-xl bg-rose-500/10 text-rose-500 shrink-0 mt-0.5">
                          <Megaphone className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-bold truncate">{m.title}</span>
                            <span className="px-2 py-0.5 rounded-full bg-rose-500/12 text-rose-600 dark:text-rose-400 text-[10px] font-bold">
                              {labels.adSpendBadge}
                            </span>
                          </div>
                          <div className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5 tabular-nums">
                            {new Date(m.date).toLocaleDateString()} · {m.durationDays}d
                            {m.targetItemName ? ` · ${m.targetItemName}` : ""}
                          </div>
                        </div>
                      </div>
                      <div className="text-sm font-bold text-rose-600 dark:text-rose-400 tabular-nums shrink-0">
                        -{Number(m.amount || 0).toLocaleString()} ֏
                      </div>
                    </div>
                  );
                }

                // Manual entries (income / expense / refund)
                const isIncome = m.kind === "manual_income";
                return (
                  <div
                    key={`man-${m.id}`}
                    className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <span
                        className={`p-2 rounded-xl shrink-0 mt-0.5 ${
                          isIncome
                            ? "bg-emerald-500/12 text-emerald-500"
                            : m.kind === "manual_refund"
                            ? "bg-amber-500/12 text-amber-500"
                            : "bg-rose-500/12 text-rose-500"
                        }`}
                      >
                        {isIncome ? (
                          <ArrowDownLeft className="w-4 h-4" />
                        ) : m.kind === "manual_refund" ? (
                          <RotateCcw className="w-4 h-4" />
                        ) : (
                          <ArrowUpRight className="w-4 h-4" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold truncate">{m.title}</span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              isIncome
                                ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                                : m.kind === "manual_refund"
                                ? "bg-amber-500/12 text-amber-600 dark:text-amber-400"
                                : "bg-rose-500/12 text-rose-600 dark:text-rose-400"
                            }`}
                          >
                            {isIncome
                              ? labels.manualIncomeBadge
                              : m.kind === "manual_refund"
                              ? labels.manualRefundBadge
                              : labels.manualExpenseBadge}
                          </span>
                        </div>
                        <div className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5">
                          {new Date(m.date).toLocaleDateString()}
                          {m.locationName ? ` · ${m.locationName}` : ""}
                          {m.notes ? ` · ${m.notes}` : ""}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span
                        className={`text-sm font-bold tabular-nums ${
                          isIncome
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-rose-600 dark:text-rose-400"
                        }`}
                      >
                        {isIncome ? "+" : "-"}
                        {Number(m.amount || 0).toLocaleString()} ֏
                      </span>
                      <button
                        type="button"
                        disabled={busyRowId === m.id}
                        onClick={() => handleDeleteManualEntry(m.id)}
                        title={labels.deleteEntry}
                        aria-label={labels.deleteEntry}
                        className="p-1.5 rounded-lg text-[hsl(var(--muted-foreground))] hover:text-red-600 hover:bg-red-500/10 cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <BookingSettlementModal
          open={Boolean(settlingBooking)}
          booking={settlingBooking}
          onClose={() => setSettlingBooking(null)}
          onSaved={fetchRevenue}
        />

        <AddRevenueEntryModal
          open={isAddEntryOpen}
          businessId={selectedBusinessId}
          locations={locations}
          onClose={() => setIsAddEntryOpen(false)}
          onCreated={fetchRevenue}
        />

        <GiftCoinsModal
          open={Boolean(giftTargetCustomer)}
          businessId={selectedBusinessId}
          customer={giftTargetCustomer}
          onClose={() => setGiftTargetCustomer(null)}
          onGifted={fetchRevenue}
        />
      </div>
    </ProtectedRoute>
  );
}
