"use client";

import React, { useMemo, useState } from "react";
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { BarChart3, TrendingUp } from "lucide-react";
import { useI18n } from "@/i18n";

interface RevenuePoint {
  dateKey: string;
  realized: number;
  collected: number;
  pipeline: number;
  expenses: number;
  net: number;
  bookingsCount: number;
}

interface RevenueMovementChartProps {
  timeseries: RevenuePoint[];
  granularity: "hour" | "day" | "month";
}

export default function RevenueMovementChart({
  timeseries,
  granularity,
}: RevenueMovementChartProps) {
  const { locale } = useI18n();
  const lang = locale === "hy" || locale === "ru" ? locale : "en";
  const [chartType, setChartType] = useState<"area" | "bar">("area");

  const labels = {
    hy: {
      title: "Եկամուտների շարժը ժամանակի ընթացքում",
      subtitle: "Հետևեք իրականացված մուտքերի, ստացված կանխավճարների, սպասվողի և ծախսերի դինամիկային։",
      areaTab: "Գրաֆիկ",
      barTab: "Մուտք vs Ծախս",
      realized: "Իրականացված",
      collected: "Ստացված գումար",
      pipeline: "Սպասվող (Ակտիվ)",
      expenses: "Ծախս և միջն․",
      net: "Զուտ",
      orders: "Պատվերներ",
      empty: "Ընտրված միջակայքում տվյալներ դեռ չկան",
    },
    ru: {
      title: "Динамика движения доходов",
      subtitle: "Отслеживайте подтверждённые поступления, депозиты, ожидания и расходы по периоду.",
      areaTab: "График",
      barTab: "Доход vs Расход",
      realized: "Подтверждено",
      collected: "Получено",
      pipeline: "Ожидается",
      expenses: "Расходы и ком.",
      net: "Чистый",
      orders: "Заказов",
      empty: "Нет данных за выбранный период",
    },
    en: {
      title: "Revenue Movement Over Time",
      subtitle: "Track realized revenue, collected deposits, active pipeline, and platform expenses.",
      areaTab: "Trend",
      barTab: "Inflow vs Outflow",
      realized: "Realized",
      collected: "Collected",
      pipeline: "Pending Pipeline",
      expenses: "Expenses & Fee",
      net: "Net",
      orders: "Orders",
      empty: "No movements in selected range",
    },
  }[lang];

  const chartData = useMemo(() => {
    return (timeseries || []).map((pt) => {
      let label = pt.dateKey;
      if (granularity === "hour" && pt.dateKey.length >= 13) {
        label = pt.dateKey.slice(11, 16);
      } else if (granularity === "month" && pt.dateKey.length >= 7) {
        const [y, m] = pt.dateKey.split("-");
        const dt = new Date(Number(y), Number(m) - 1, 1);
        label = dt.toLocaleDateString(locale, { month: "short", year: "2-digit" });
      } else if (pt.dateKey.length >= 10) {
        const [y, m, d] = pt.dateKey.split("-");
        const dt = new Date(Number(y), Number(m) - 1, Number(d));
        label = dt.toLocaleDateString(locale, { month: "short", day: "numeric" });
      }
      return { ...pt, label };
    });
  }, [timeseries, granularity, locale]);

  const seriesName = (key: string) => {
    if (key === "realized") return labels.realized;
    if (key === "collected") return labels.collected;
    if (key === "pipeline") return labels.pipeline;
    if (key === "expenses") return labels.expenses;
    if (key === "net") return labels.net;
    return key;
  };

  return (
    <div className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-5 sm:p-6 shadow-sm flex flex-col h-full">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <div>
          <h3 className="text-base font-bold text-[hsl(var(--foreground))]">{labels.title}</h3>
          <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5">{labels.subtitle}</p>
        </div>

        <div className="inline-flex items-center p-1 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))]/60 self-start sm:self-auto shrink-0">
          <button
            type="button"
            onClick={() => setChartType("area")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              chartType === "area"
                ? "bg-emerald-500 text-white shadow-sm"
                : "text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>{labels.areaTab}</span>
          </button>
          <button
            type="button"
            onClick={() => setChartType("bar")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              chartType === "bar"
                ? "bg-emerald-500 text-white shadow-sm"
                : "text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>{labels.barTab}</span>
          </button>
        </div>
      </div>

      {/* Legend pills */}
      <div className="flex flex-wrap items-center gap-4 text-[11px] font-medium text-[hsl(var(--muted-foreground))] mb-3">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
          {labels.realized}
        </span>
        {chartType === "area" && (
          <>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-cyan-500" />
              {labels.collected}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
              {labels.pipeline}
            </span>
          </>
        )}
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
          {labels.expenses}
        </span>
      </div>

      <div className="w-full h-[270px]">
        {chartData.length === 0 ? (
          <div className="w-full h-full flex items-center justify-center text-sm text-[hsl(var(--muted-foreground))]">
            {labels.empty}
          </div>
        ) : chartType === "area" ? (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="revGradRealized" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="revGradCollected" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.22} />
                  <stop offset="95%" stopColor="#06b6d4" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="revGradPipeline" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.18} />
                  <stop offset="95%" stopColor="#f59e0b" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" opacity={0.45} />
              <XAxis
                dataKey="label"
                axisLine={false}
                tickLine={false}
                tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
                minTickGap={22}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
                width={56}
                tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "hsl(var(--card))",
                  borderColor: "hsl(var(--border))",
                  borderRadius: "12px",
                  boxShadow: "0 6px 24px rgba(0,0,0,0.16)",
                  fontSize: "12px",
                }}
                formatter={(val: any, name: any) => [
                  `${Number(val || 0).toLocaleString()} ֏`,
                  seriesName(String(name)),
                ]}
              />
              <Area
                type="monotone"
                dataKey="pipeline"
                stroke="#f59e0b"
                strokeWidth={1.8}
                strokeDasharray="4 4"
                fill="url(#revGradPipeline)"
              />
              <Area
                type="monotone"
                dataKey="collected"
                stroke="#06b6d4"
                strokeWidth={2}
                fill="url(#revGradCollected)"
              />
              <Area
                type="monotone"
                dataKey="realized"
                stroke="#10b981"
                strokeWidth={2.5}
                fill="url(#revGradRealized)"
              />
              <Area
                type="monotone"
                dataKey="expenses"
                stroke="#f43f5e"
                strokeWidth={1.6}
                fillOpacity={0}
              />
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" opacity={0.45} />
              <XAxis
                dataKey="label"
                axisLine={false}
                tickLine={false}
                tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
                minTickGap={22}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
                width={56}
                tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "hsl(var(--card))",
                  borderColor: "hsl(var(--border))",
                  borderRadius: "12px",
                  boxShadow: "0 6px 24px rgba(0,0,0,0.16)",
                  fontSize: "12px",
                }}
                formatter={(val: any, name: any) => [
                  `${Number(val || 0).toLocaleString()} ֏`,
                  seriesName(String(name)),
                ]}
              />
              <Bar dataKey="realized" fill="#10b981" radius={[6, 6, 0, 0]} maxBarSize={28} />
              <Bar dataKey="expenses" fill="#f43f5e" radius={[6, 6, 0, 0]} maxBarSize={28} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
