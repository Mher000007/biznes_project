"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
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
  Wallet,
  TrendingUp,
  TrendingDown,
  ArrowUpRight,
  Clock,
  CheckCircle2,
  Receipt,
} from "lucide-react";
import api from "@/lib/api";
import { useI18n } from "@/i18n";

interface RevenueOverviewCardProps {
  businessId: string | null;
}

export default function RevenueOverviewCard({ businessId }: RevenueOverviewCardProps) {
  const { locale } = useI18n();
  const lang = locale === "hy" || locale === "ru" ? locale : "en";
  const [period, setPeriod] = useState<"7d" | "1m" | "3m">("1m");
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!businessId) {
        setLoading(false);
        return;
      }
      try {
        setLoading(true);
        const res = await api.get(`/businesses/${businessId}/revenue?period=${period}`);
        if (active && res.data?.success) {
          setData(res.data.data);
        }
      } catch (err) {
        console.warn("Failed to load revenue overview:", err);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [businessId, period]);

  const labels = {
    hy: {
      title: "Եկամուտների շարժ կայքից",
      subtitle: "Ավարտված պատվերներ, կանխավճարներ, միջնորդավճար և զուտ արդյունք իրական ժամանակում։",
      openFull: "Մանրամասն հաշվետվություն",
      realized: "Իրականացված եկամուտ",
      realizedHint: (n: number) => `${n} ավարտված պատվեր`,
      collected: "Ստացված գումար",
      collectedHint: "Առցանց կանխավճար + փակված",
      pending: "Սպասվող մնացորդ",
      pendingHint: (n: number) => `${n} առաջիկա ամրագրում`,
      net: "Զուտ եկամուտ",
      netHint: (rate: number, adSpend: number) =>
        `Հանած ${rate}% միջն․ և ${adSpend.toLocaleString()} ֏ գովազդ`,
      chartRealized: "Իրականացված",
      chartCollected: "Ստացված մուտք",
      p7d: "7 օր",
      p1m: "30 օր",
      p3m: "90 օր",
      noData: "Ընտրված ժամանակահատվածում եկամտային գործարքներ դեռ չկան",
      manageLedger: "Գործարքների մատյան և կարգավորում",
    },
    ru: {
      title: "Движение доходов с сайта",
      subtitle: "Завершённые заказы, предоплаты, комиссия и чистый результат в реальном времени.",
      openFull: "Подробный отчёт",
      realized: "Подтверждённый доход",
      realizedHint: (n: number) => `${n} заверш. заказов`,
      collected: "Получено средств",
      collectedHint: "Онлайн-депозиты и оплаты",
      pending: "Ожидаемый остаток",
      pendingHint: (n: number) => `${n} предстоящих броней`,
      net: "Чистый доход",
      netHint: (rate: number, adSpend: number) =>
        `После ${rate}% ком. и ${adSpend.toLocaleString()} ֏ рекламы`,
      chartRealized: "Подтверждено",
      chartCollected: "Поступления",
      p7d: "7 дн",
      p1m: "30 дн",
      p3m: "90 дн",
      noData: "За выбранный период финансовых операций пока нет",
      manageLedger: "Журнал операций",
    },
    en: {
      title: "Website Revenue Movement",
      subtitle: "Completed bookings, collected deposits, platform commission, and net outcome.",
      openFull: "Full Revenue Ledger",
      realized: "Realized Revenue",
      realizedHint: (n: number) => `${n} completed orders`,
      collected: "Cash Collected",
      collectedHint: "Online deposits + settled",
      pending: "Pending Balance",
      pendingHint: (n: number) => `${n} upcoming bookings`,
      net: "Net Website Profit",
      netHint: (rate: number, adSpend: number) =>
        `After ${rate}% fee & ${adSpend.toLocaleString()} ֏ ads`,
      chartRealized: "Realized",
      chartCollected: "Collected",
      p7d: "7d",
      p1m: "30d",
      p3m: "90d",
      noData: "No revenue movements recorded in this period yet",
      manageLedger: "Open Ledger",
    },
  }[lang];

  const chartSeries = useMemo(() => {
    if (!Array.isArray(data?.timeseries)) return [];
    return data.timeseries.map((pt: any) => ({
      ...pt,
      shortDate:
        typeof pt.dateKey === "string" && pt.dateKey.length >= 10
          ? new Date(pt.dateKey.slice(0, 10)).toLocaleDateString(locale, {
              month: "short",
              day: "numeric",
            })
          : pt.dateKey,
    }));
  }, [data, locale]);

  if (!businessId) return null;

  const s = data?.summary;
  const upcoming = data?.upcomingPipeline;
  const hasAnyMovement = Boolean(
    s &&
      (s.grossOrderVolume > 0 ||
        s.collectedCash > 0 ||
        s.adSpend > 0 ||
        s.manualExpenses > 0 ||
        s.totalBookings > 0)
  );

  const growthPct = s?.growth?.realizedRevenuePct;

  return (
    <section className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-5 sm:p-6 mb-8 space-y-5 shadow-sm">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-base font-bold flex items-center gap-2 text-[hsl(var(--foreground))]">
            <Wallet className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>{labels.title}</span>
          </h3>
          <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5">{labels.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-1 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))]/60">
            {(["7d", "1m", "3m"] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  period === p
                    ? "bg-emerald-500 text-white shadow-sm"
                    : "text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
                }`}
              >
                {p === "7d" ? labels.p7d : p === "1m" ? labels.p1m : labels.p3m}
              </button>
            ))}
          </div>

          <Link
            href="/dashboard/revenue"
            className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline px-2 py-1"
          >
            <span>{labels.openFull}</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {loading && !data ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 animate-pulse">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 rounded-xl bg-[hsl(var(--muted))]/60" />
          ))}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))]/60 p-4">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="p-2 rounded-lg bg-emerald-500/10 text-emerald-500">
                  <CheckCircle2 className="w-4 h-4" />
                </span>
                {typeof growthPct === "number" && (
                  <span
                    className={`inline-flex items-center gap-0.5 text-[11px] font-bold tabular-nums ${
                      growthPct >= 0
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-red-500"
                    }`}
                  >
                    {growthPct >= 0 ? (
                      <TrendingUp className="w-3 h-3" />
                    ) : (
                      <TrendingDown className="w-3 h-3" />
                    )}
                    {growthPct >= 0 ? `+${growthPct}%` : `${growthPct}%`}
                  </span>
                )}
              </div>
              <div className="text-xl sm:text-2xl font-bold tabular-nums">
                {Number(s?.realizedRevenue || 0).toLocaleString()} ֏
              </div>
              <div className="text-xs font-medium text-[hsl(var(--foreground))] mt-0.5">
                {labels.realized}
              </div>
              <div className="text-[11px] text-[hsl(var(--muted-foreground))] mt-0.5 truncate">
                {labels.realizedHint(s?.completedCount || 0)}
              </div>
            </div>

            <div className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))]/60 p-4">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="p-2 rounded-lg bg-cyan-500/10 text-cyan-500">
                  <Wallet className="w-4 h-4" />
                </span>
              </div>
              <div className="text-xl sm:text-2xl font-bold tabular-nums">
                {Number(s?.collectedCash || 0).toLocaleString()} ֏
              </div>
              <div className="text-xs font-medium text-[hsl(var(--foreground))] mt-0.5">
                {labels.collected}
              </div>
              <div className="text-[11px] text-[hsl(var(--muted-foreground))] mt-0.5 truncate">
                {labels.collectedHint}
              </div>
            </div>

            <div className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))]/60 p-4">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="p-2 rounded-lg bg-amber-500/10 text-amber-500">
                  <Clock className="w-4 h-4" />
                </span>
              </div>
              <div className="text-xl sm:text-2xl font-bold tabular-nums">
                {Number(s?.pendingCollection || 0).toLocaleString()} ֏
              </div>
              <div className="text-xs font-medium text-[hsl(var(--foreground))] mt-0.5">
                {labels.pending}
              </div>
              <div className="text-[11px] text-[hsl(var(--muted-foreground))] mt-0.5 truncate">
                {labels.pendingHint(upcoming?.count || 0)}
              </div>
            </div>

            <div className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))]/60 p-4">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="p-2 rounded-lg bg-blue-500/10 text-blue-500">
                  <TrendingUp className="w-4 h-4" />
                </span>
              </div>
              <div
                className={`text-xl sm:text-2xl font-bold tabular-nums ${
                  Number(s?.netRevenue || 0) < 0 ? "text-red-500" : ""
                }`}
              >
                {Number(s?.netRevenue || 0).toLocaleString()} ֏
              </div>
              <div className="text-xs font-medium text-[hsl(var(--foreground))] mt-0.5">
                {labels.net}
              </div>
              <div className="text-[11px] text-[hsl(var(--muted-foreground))] mt-0.5 truncate">
                {labels.netHint(s?.commissionRate ?? 7, Number(s?.adSpend || 0))}
              </div>
            </div>
          </div>

          {hasAnyMovement && chartSeries.length > 0 ? (
            <div className="h-[190px] w-full pt-1">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartSeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="revOverviewEmerald" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.32} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                    </linearGradient>
                    <linearGradient id="revOverviewCyan" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#06b6d4" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" opacity={0.45} />
                  <XAxis
                    dataKey="shortDate"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
                    minTickGap={22}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
                    width={52}
                    tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "hsl(var(--card))",
                      borderColor: "hsl(var(--border))",
                      borderRadius: "12px",
                      fontSize: "12px",
                    }}
                    formatter={(val: any, name: any) => [
                      `${Number(val || 0).toLocaleString()} ֏`,
                      name === "realized" ? labels.chartRealized : labels.chartCollected,
                    ]}
                  />
                  <Area
                    type="monotone"
                    dataKey="collected"
                    stroke="#06b6d4"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#revOverviewCyan)"
                  />
                  <Area
                    type="monotone"
                    dataKey="realized"
                    stroke="#10b981"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#revOverviewEmerald)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-[hsl(var(--border))] bg-[hsl(var(--background))]/40 px-4 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs text-[hsl(var(--muted-foreground))]">
                <Receipt className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>{labels.noData}</span>
              </div>
              <Link
                href="/dashboard/revenue"
                className="btn-primary px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 shrink-0 w-fit"
              >
                <Wallet className="w-3.5 h-3.5" />
                <span>{labels.manageLedger}</span>
              </Link>
            </div>
          )}
        </>
      )}
    </section>
  );
}
