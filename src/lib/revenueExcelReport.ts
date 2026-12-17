import { buildXlsxWorkbookBytes, type XlsxSheetSpec } from "./xlsxExport";

export type ReportLang = "hy" | "ru" | "en";

export interface BuildRevenueExcelInput {
  revenueData: any;
  businessName: string;
  periodLabel: string;
  branchLabel: string;
  dateBasisLabel: string;
  lang: ReportLang;
  locale: string;
}

function fmtDateOnly(value: unknown): string {
  if (!value) return "";
  const dt = new Date(String(value));
  if (isNaN(dt.getTime())) return "";
  return dt.toISOString().slice(0, 10);
}

export function buildRevenueExcelReportBytes(input: BuildRevenueExcelInput): Uint8Array {
  const { revenueData, businessName, periodLabel, branchLabel, dateBasisLabel, lang } = input;

  const s = revenueData?.summary || {};
  const upcoming = revenueData?.upcomingPipeline || {};
  const breakdowns = revenueData?.breakdowns || {};
  const upgradeSavings = revenueData?.upgradeSavings || {};
  const timeseries: any[] = Array.isArray(revenueData?.timeseries) ? revenueData.timeseries : [];
  const movements: any[] = Array.isArray(revenueData?.movements) ? revenueData.movements : [];
  const rangeStartStr = fmtDateOnly(revenueData?.range?.start);
  const rangeEndStr = fmtDateOnly(revenueData?.range?.end);
  const nowStr = new Date().toISOString().slice(0, 10);

  const rangeLine =
    rangeStartStr && rangeEndStr
      ? `${periodLabel} (${rangeStartStr} — ${rangeEndStr})`
      : periodLabel;

  const labels = {
    hy: {
      sheetSummary: "Ամփոփ հաշվետվություն",
      sheetLedger: "Գործարքների մատյան",
      sheetTimeline: "Եկամուտների շարժ",
      sheetInsights: "Ուտեստներ և Հաճախորդներ",
      bannerSummary: `TREEO · ԵԿԱՄՈՒՏՆԵՐԻ ԱՄՓՈՓ ՀԱՇՎԵՏՎՈՒԹՅՈՒՆ`,
      bannerLedger: `TREEO · ԳՈՐԾԱՐՔՆԵՐԻ ԵՎ ԴՐԱՄԱԿԱՆ ՇԱՐԺԻ ՄԱՏՅԱՆ`,
      bannerTimeline: `TREEO · ԵԿԱՄՈՒՏՆԵՐԻ ԴԻՆԱՄԻԿԱ (${periodLabel})`,
      bannerInsights: `TREEO · ԱՄԵՆԱԵԿԱՄՏԱԲԵՐ ՈՒՏԵՍՏՆԵՐ, ՄԱՍՆԱՃՅՈՒՂԵՐ ԵՎ ՀԱՃԱԽՈՐԴՆԵՐ`,
      metaRow: `Բիզնես՝ ${businessName}   |   Միջակայք՝ ${rangeLine}   |   Մասնաճյուղ՝ ${branchLabel}   |   Հաշվարկ՝ ${dateBasisLabel}   |   Կազմվել է՝ ${nowStr}`,
      secKpi: "ՖԻՆԱՆՍԱԿԱՆ ՀԻՄՆԱԿԱՆ ՑՈՒՑԱՆԻՇՆԵՐ",
      colMetric: "Ցուցանիշ",
      colValue: "Գումար / Արժեք",
      colDetail: "Քանակ / Մանրամասն",
      colGrowth: "Փոփոխություն (%)",
      kpiGross: "Պատվերների ընդհանուր ծավալ (Gross)",
      kpiRealized: "Իրականացված եկամուտ (Ավարտված + Մուտք)",
      kpiCollected: "Փաստացի ստացված գումար (Մուտք + Կանխավճար)",
      kpiPending: "Սպասվող մնացորդ (Վճարվելիք)",
      kpiPipeline: "Ակտիվ ամրագրումների ծավալ (Pipeline)",
      kpiCommission: `Պլատֆորմի միջնորդավճար (${Number(s.commissionRate ?? 7)}%)`,
      kpiAdSpend: "Կայքում գովազդի ծախս",
      kpiManualExp: "Ձեռքով գրանցված ծախսեր",
      kpiRefunds: "Վերադարձված / Չեղարկված գումար",
      kpiNet: "Զուտ արդյունք (Net Profit)",
      kpiAvgOrder: "Միջին կտրոն",
      kpiCompletion: "Պատվերների ավարտվածության տոկոս",
      kpiRoi: "Գովազդի արդյունավետություն (ROI)",
      ordersCount: (n: number) => `${n} պատվեր`,
      completedCount: (n: number) => `${n} ավարտված`,
      cancelledCount: (n: number) => `${n} չեղարկված`,
      planLabel: (p: string) => `Փաթեթ՝ ${String(p || "starter").toUpperCase()}`,
      secSources: "ԱՂԲՅՈՒՐՆԵՐ ԵՎ ՎՃԱՐՄԱՆ ԲԱՇԽՈՒՄ",
      srcMenu: "Մենյուի առցանց պատվերներ",
      srcServices: "Ծառայություններ և փաթեթներ",
      srcManual: "Ձեռքով գրանցված մուտք",
      payFull: "Ամբողջությամբ վճարված",
      payDep: "50% Կանխավճար",
      payUnpaid: "Տեղում վճարվող (Չվճարված)",
      secUpcoming: "ԱՌԱՋԻԿԱ ՊԱՏՎԵՐՆԵՐ ԵՎ ՄԻՋՆՈՐԴԱՎՃԱՐԻ ՏՆՏԵՍՈՒՄ",
      upcomingTotal: "Առաջիկա հաստատված/սպասվող պատվերներ",
      upcomingDeposits: "Արդեն ստացված կանխավճարներ",
      upcomingDue: "Սպասվող մնացորդ այցելության ժամանակ",
      savingsPro: "Միջնորդավճարի հավանական խնայողություն (Pro 2%)",
      savingsPrem: "Միջնորդավճարի հավանական խնայողություն (Premium 0%)",
      // Ledger columns
      lDate: "Ամսաթիվ",
      lType: "Տեսակ",
      lTitle: "Անվանում / Ծառայություն",
      lCustomer: "Հաճախորդ",
      lPhone: "Հեռախոս",
      lBranch: "Մասնաճյուղ",
      lStatus: "Կարգավիճակ",
      lPayment: "Վճարում",
      lTotal: "Ընդհանուր (֏)",
      lCollected: "Ստացված (֏)",
      lRemaining: "Մնացորդ (֏)",
      lNote: "Նշում",
      totalRow: "ԸՆԴԱՄԵՆԸ",
      typeBooking: "Ամրագրում / Պատվեր",
      typeAd: "Գովազդային ծախս",
      typeManInc: "Ձեռքով մուտք",
      typeManExp: "Ձեռքով ծախս",
      typeManRef: "Վերադարձ",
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
      // Timeline columns
      tBucket: "Ամսաթիվ / Միջակայք",
      tOrders: "Պատվերներ",
      tRealized: "Իրականացված (֏)",
      tCollected: "Ստացված (֏)",
      tPipeline: "Սպասվող (֏)",
      tExpenses: "Ծախս և միջն․ (֏)",
      tNet: "Զուտ (֏)",
      // Insights sheet
      secTopItems: "ԱՄԵՆԱԵԿԱՄՏԱԲԵՐ ՈՒՏԵՍՏՆԵՐ ԵՎ ԾԱՌԱՅՈՒԹՅՈՒՆՆԵՐ",
      iName: "Անվանում",
      iKind: "Տեսակ",
      iOrders: "Պատվերներ",
      iQty: "Քանակ",
      iRev: "Եկամուտ (֏)",
      secBranches: "ԵԿԱՄՈՒՏ ԸՍՏ ՄԱՍՆԱՃՅՈՒՂԵՐԻ",
      bName: "Մասնաճյուղ",
      bAddr: "Հասցե",
      bOrders: "Պատվերներ",
      bRealized: "Իրականացված (֏)",
      bCollected: "Ստացված (֏)",
      bPending: "Մնացորդ (֏)",
      secCustomers: "ՀԱՃԱԽԱԿԻ ԵՎ ԽՈՇՈՐ ՀԱՃԱԽՈՐԴՆԵՐ",
      cName: "Հաճախորդ",
      cPhone: "Հեռախոս",
      cBookings: "Ամրագրումներ",
      cMenuOrders: "Մենյու պատվեր",
      cServices: "Ծառայություն",
      cSpent: "Ընդհ․ գումար (֏)",
      cCoins: "Coin բալանս",
      cGifted: "Նվիրված Coin",
      emptyLedger: "Ընտրված միջակայքում գործարքներ չկան",
    },
    ru: {
      sheetSummary: "Сводный отчёт",
      sheetLedger: "Журнал операций",
      sheetTimeline: "Динамика",
      sheetInsights: "Блюда и Клиенты",
      bannerSummary: "TREEO · СВОДНЫЙ ОТЧЁТ О ДОХОДАХ",
      bannerLedger: "TREEO · ЖУРНАЛ ОПЕРАЦИЙ И ДВИЖЕНИЯ СРЕДСТВ",
      bannerTimeline: `TREEO · ДИНАМИКА ДОХОДОВ (${periodLabel})`,
      bannerInsights: "TREEO · ТОП БЛЮДА, ФИЛИАЛЫ И КЛИЕНТЫ",
      metaRow: `Бизнес: ${businessName}   |   Период: ${rangeLine}   |   Филиал: ${branchLabel}   |   Расчёт: ${dateBasisLabel}   |   Дата: ${nowStr}`,
      secKpi: "КЛЮЧЕВЫЕ ФИНАНСОВЫЕ ПОКАЗАТЕЛИ",
      colMetric: "Показатель",
      colValue: "Сумма / Значение",
      colDetail: "Количество / Детали",
      colGrowth: "Изменение (%)",
      kpiGross: "Общий объём заказов (Gross)",
      kpiRealized: "Подтверждённый доход",
      kpiCollected: "Фактически получено",
      kpiPending: "Ожидаемый остаток",
      kpiPipeline: "Активные брони (Pipeline)",
      kpiCommission: `Комиссия платформы (${Number(s.commissionRate ?? 7)}%)`,
      kpiAdSpend: "Расходы на рекламу",
      kpiManualExp: "Ручные расходы",
      kpiRefunds: "Возвраты / Отмены",
      kpiNet: "Чистая прибыль (Net)",
      kpiAvgOrder: "Средний чек",
      kpiCompletion: "Доля завершённых заказов",
      kpiRoi: "Окупаемость рекламы (ROI)",
      ordersCount: (n: number) => `${n} зак.`,
      completedCount: (n: number) => `${n} заверш.`,
      cancelledCount: (n: number) => `${n} отмен.`,
      planLabel: (p: string) => `Тариф: ${String(p || "starter").toUpperCase()}`,
      secSources: "ИСТОЧНИКИ И СТАТУСЫ ОПЛАТ",
      srcMenu: "Онлайн-заказы из меню",
      srcServices: "Услуги и пакеты",
      srcManual: "Ручной доход",
      payFull: "Полностью оплачено",
      payDep: "50% Депозит",
      payUnpaid: "Оплата на месте",
      secUpcoming: "ПРЕДСТОЯЩИЕ БРОНИ И ЭКОНОМИЯ КОМИССИИ",
      upcomingTotal: "Предстоящие активные бронирования",
      upcomingDeposits: "Уже полученные депозиты",
      upcomingDue: "Остаток к получению на месте",
      savingsPro: "Экономия с тарифом Pro (2%)",
      savingsPrem: "Экономия с тарифом Premium (0%)",
      lDate: "Дата",
      lType: "Тип",
      lTitle: "Название / Услуга",
      lCustomer: "Клиент",
      lPhone: "Телефон",
      lBranch: "Филиал",
      lStatus: "Статус",
      lPayment: "Оплата",
      lTotal: "Итого (֏)",
      lCollected: "Получено (֏)",
      lRemaining: "Остаток (֏)",
      lNote: "Заметка",
      totalRow: "ИТОГО",
      typeBooking: "Бронь / Заказ",
      typeAd: "Реклама",
      typeManInc: "Ручной доход",
      typeManExp: "Ручной расход",
      typeManRef: "Возврат",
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
      tBucket: "Дата / Период",
      tOrders: "Заказов",
      tRealized: "Подтверждено (֏)",
      tCollected: "Получено (֏)",
      tPipeline: "Ожидается (֏)",
      tExpenses: "Расходы и ком. (֏)",
      tNet: "Чистый (֏)",
      secTopItems: "ТОП БЛЮДА И УСЛУГИ ПО ВЫРУЧКЕ",
      iName: "Название",
      iKind: "Тип",
      iOrders: "Заказы",
      iQty: "Кол-во",
      iRev: "Выручка (֏)",
      secBranches: "ДОХОД ПО ФИЛИАЛАМ",
      bName: "Филиал",
      bAddr: "Адрес",
      bOrders: "Заказы",
      bRealized: "Подтверждено (֏)",
      bCollected: "Получено (֏)",
      bPending: "Остаток (֏)",
      secCustomers: "ПОСТОЯННЫЕ И КРУПНЫЕ КЛИЕНТЫ",
      cName: "Клиент",
      cPhone: "Телефон",
      cBookings: "Броней",
      cMenuOrders: "Заказов меню",
      cServices: "Услуг",
      cSpent: "Всего потрачено (֏)",
      cCoins: "Баланс Coin",
      cGifted: "Подарено Coin",
      emptyLedger: "Нет операций за выбранный период",
    },
    en: {
      sheetSummary: "Summary Report",
      sheetLedger: "Transactions Ledger",
      sheetTimeline: "Revenue Dynamics",
      sheetInsights: "Top Items & Clients",
      bannerSummary: "TREEO · WEBSITE REVENUE SUMMARY REPORT",
      bannerLedger: "TREEO · CASHFLOW & TRANSACTIONS LEDGER",
      bannerTimeline: `TREEO · REVENUE MOVEMENT DYNAMICS (${periodLabel})`,
      bannerInsights: "TREEO · TOP ITEMS, BRANCHES & FREQUENT CLIENTS",
      metaRow: `Business: ${businessName}   |   Period: ${rangeLine}   |   Branch: ${branchLabel}   |   Basis: ${dateBasisLabel}   |   Exported: ${nowStr}`,
      secKpi: "EXECUTIVE FINANCIAL KPIs",
      colMetric: "Metric",
      colValue: "Amount / Value",
      colDetail: "Count / Details",
      colGrowth: "Growth (%)",
      kpiGross: "Gross Order Volume",
      kpiRealized: "Realized Revenue (Completed + Income)",
      kpiCollected: "Cash Collected (Deposits + Settled)",
      kpiPending: "Pending Balance Due",
      kpiPipeline: "Active Bookings Pipeline",
      kpiCommission: `Platform Commission (${Number(s.commissionRate ?? 7)}%)`,
      kpiAdSpend: "Website Ad Spend",
      kpiManualExp: "Manual Expenses",
      kpiRefunds: "Refunds / Cancelled",
      kpiNet: "Net Profit",
      kpiAvgOrder: "Average Ticket Size",
      kpiCompletion: "Order Completion Rate",
      kpiRoi: "Advertising ROI",
      ordersCount: (n: number) => `${n} orders`,
      completedCount: (n: number) => `${n} completed`,
      cancelledCount: (n: number) => `${n} cancelled`,
      planLabel: (p: string) => `Plan: ${String(p || "starter").toUpperCase()}`,
      secSources: "SOURCES & PAYMENT STATUS BREAKDOWN",
      srcMenu: "Online Menu Pre-Orders",
      srcServices: "Services & Packages",
      srcManual: "Manual Website Income",
      payFull: "Fully Paid",
      payDep: "50% Deposit Paid",
      payUnpaid: "Pay at Venue (Unpaid)",
      secUpcoming: "UPCOMING PIPELINE & COMMISSION SAVINGS",
      upcomingTotal: "Upcoming Pending / Confirmed Bookings",
      upcomingDeposits: "Deposits Already Collected",
      upcomingDue: "Remaining Due at Venue",
      savingsPro: "Estimated Fee Savings on Pro (2%)",
      savingsPrem: "Estimated Fee Savings on Premium (0%)",
      lDate: "Date",
      lType: "Type",
      lTitle: "Title / Service",
      lCustomer: "Customer",
      lPhone: "Phone",
      lBranch: "Branch",
      lStatus: "Status",
      lPayment: "Payment",
      lTotal: "Total (AMD)",
      lCollected: "Collected (AMD)",
      lRemaining: "Remaining (AMD)",
      lNote: "Notes",
      totalRow: "TOTAL",
      typeBooking: "Booking / Order",
      typeAd: "Site Ad Spend",
      typeManInc: "Manual Income",
      typeManExp: "Manual Expense",
      typeManRef: "Refund",
      statuses: {
        pending: "Pending",
        confirmed: "Confirmed",
        completed: "Completed",
        cancelled: "Cancelled",
      } as Record<string, string>,
      payStatuses: {
        unpaid: "Unpaid",
        deposit_paid: "Deposit Paid",
        fully_paid: "Paid",
        refunded: "Refunded",
      } as Record<string, string>,
      tBucket: "Date / Interval",
      tOrders: "Orders",
      tRealized: "Realized (AMD)",
      tCollected: "Collected (AMD)",
      tPipeline: "Pending (AMD)",
      tExpenses: "Expenses & Fee (AMD)",
      tNet: "Net Profit (AMD)",
      secTopItems: "TOP REVENUE DISHES & SERVICES",
      iName: "Item Name",
      iKind: "Type",
      iOrders: "Orders",
      iQty: "Qty",
      iRev: "Revenue (AMD)",
      secBranches: "REVENUE BY BRANCH",
      bName: "Branch",
      bAddr: "Address",
      bOrders: "Orders",
      bRealized: "Realized (AMD)",
      bCollected: "Collected (AMD)",
      bPending: "Pending (AMD)",
      secCustomers: "TOP & FREQUENT CLIENTS",
      cName: "Customer",
      cPhone: "Phone",
      cBookings: "Bookings",
      cMenuOrders: "Menu Orders",
      cServices: "Services",
      cSpent: "Total Spent (AMD)",
      cCoins: "Coin Balance",
      cGifted: "Gifted Coins",
      emptyLedger: "No transactions recorded for selected range",
    },
  }[lang];

  // ── Sheet 1: Summary Report ──────────────────────────────────────────────────
  const pctStr = (v?: number | null) =>
    typeof v === "number" ? (v >= 0 ? `+${v}%` : `${v}%`) : "—";

  const summarySheet: XlsxSheetSpec = {
    name: labels.sheetSummary,
    columns: [{ width: 42 }, { width: 22 }, { width: 28 }, { width: 20 }],
    merges: [
      { startRow: 1, startCol: 1, endRow: 1, endCol: 4 },
      { startRow: 2, startCol: 1, endRow: 2, endCol: 4 },
      { startRow: 4, startCol: 1, endRow: 4, endCol: 4 },
      { startRow: 19, startCol: 1, endRow: 19, endCol: 4 },
      { startRow: 27, startCol: 1, endRow: 27, endCol: 4 },
    ],
    rows: [
      { height: 32, cells: [{ value: labels.bannerSummary, style: "titleBanner" }, null, null, null] },
      { height: 24, cells: [{ value: labels.metaRow, style: "subtitleBanner" }, null, null, null] },
      { height: 10, cells: [] },
      { height: 24, cells: [{ value: labels.secKpi, style: "sectionHeader" }, null, null, null] },
      {
        height: 24,
        cells: [
          { value: labels.colMetric, style: "tableHeader" },
          { value: labels.colValue, style: "tableHeader" },
          { value: labels.colDetail, style: "tableHeader" },
          { value: labels.colGrowth, style: "tableHeader" },
        ],
      },
      {
        cells: [
          { value: labels.kpiGross, style: "text" },
          { value: Number(s.grossOrderVolume || 0), style: "currency" },
          { value: labels.ordersCount(Number(s.activeBookingsCount || 0)), style: "text" },
          { value: pctStr(s.growth?.grossOrderVolumePct), style: "statusMuted" },
        ],
      },
      {
        cells: [
          { value: labels.kpiRealized, style: "textAlt" },
          { value: Number(s.realizedRevenue || 0), style: "currencyPositive" },
          { value: labels.completedCount(Number(s.completedCount || 0)), style: "textAlt" },
          { value: pctStr(s.growth?.realizedRevenuePct), style: "statusGreen" },
        ],
      },
      {
        cells: [
          { value: labels.kpiCollected, style: "text" },
          { value: Number(s.collectedCash || 0), style: "currency" },
          { value: "", style: "text" },
          { value: pctStr(s.growth?.collectedCashPct), style: "statusMuted" },
        ],
      },
      {
        cells: [
          { value: labels.kpiPending, style: "textAlt" },
          { value: Number(s.pendingCollection || 0), style: "currencyAlt" },
          { value: "", style: "textAlt" },
          { value: "—", style: "statusAmber" },
        ],
      },
      {
        cells: [
          { value: labels.kpiPipeline, style: "text" },
          { value: Number(s.pipelineRevenue || 0), style: "currency" },
          { value: labels.ordersCount(Number((s.confirmedCount || 0) + (s.pendingCount || 0))), style: "text" },
          { value: "—", style: "statusMuted" },
        ],
      },
      {
        cells: [
          { value: labels.kpiCommission, style: "textAlt" },
          { value: -Math.abs(Number(s.platformCommission || 0)), style: "currencyNegative" },
          { value: labels.planLabel(s.plan), style: "textAlt" },
          { value: "—", style: "statusRose" },
        ],
      },
      {
        cells: [
          { value: labels.kpiAdSpend, style: "text" },
          { value: -Math.abs(Number(s.adSpend || 0)), style: "currencyNegative" },
          { value: "", style: "text" },
          { value: "—", style: "statusRose" },
        ],
      },
      {
        cells: [
          { value: labels.kpiManualExp, style: "textAlt" },
          { value: -Math.abs(Number(s.manualExpenses || 0)), style: "currencyNegative" },
          { value: "", style: "textAlt" },
          { value: "—", style: "statusRose" },
        ],
      },
      {
        cells: [
          { value: labels.kpiRefunds, style: "text" },
          { value: Number(s.refundedTotal || 0), style: "currency" },
          { value: labels.cancelledCount(Number(s.cancelledCount || 0)), style: "text" },
          { value: "—", style: "statusMuted" },
        ],
      },
      {
        height: 25,
        cells: [
          { value: labels.kpiNet, style: "textBold" },
          { value: Number(s.netRevenue || 0), style: "currencyTotal" },
          { value: "", style: "textBold" },
          { value: pctStr(s.growth?.netRevenuePct), style: Number(s.netRevenue || 0) >= 0 ? "statusGreen" : "statusRose" },
        ],
      },
      {
        cells: [
          { value: labels.kpiAvgOrder, style: "text" },
          { value: Number(s.avgOrderValue || 0), style: "currency" },
          { value: "", style: "text" },
          { value: "", style: "text" },
        ],
      },
      {
        cells: [
          { value: labels.kpiCompletion, style: "textAlt" },
          { value: Number(s.completionRatePercent || 0), style: "percentAlt" },
          { value: `${Number(s.completedCount || 0)} / ${Number(s.totalBookings || 0)}`, style: "textAlt" },
          { value: "", style: "textAlt" },
        ],
      },
      {
        cells: [
          { value: labels.kpiRoi, style: "text" },
          { value: typeof s.adRoiPercent === "number" ? s.adRoiPercent : "—", style: typeof s.adRoiPercent === "number" ? "percent" : "muted" },
          { value: "", style: "text" },
          { value: "", style: "text" },
        ],
      },
      { height: 24, cells: [{ value: labels.secSources, style: "sectionHeader" }, null, null, null] },
      {
        height: 24,
        cells: [
          { value: labels.colMetric, style: "tableHeader" },
          { value: labels.colValue, style: "tableHeader" },
          { value: labels.colDetail, style: "tableHeader" },
          { value: labels.lCollected, style: "tableHeader" },
        ],
      },
      {
        cells: [
          { value: labels.srcMenu, style: "text" },
          { value: Number(breakdowns.bySource?.menuOrders?.total || 0), style: "currency" },
          { value: labels.ordersCount(Number(breakdowns.bySource?.menuOrders?.count || 0)), style: "text" },
          { value: Number(breakdowns.bySource?.menuOrders?.collected || 0), style: "currency" },
        ],
      },
      {
        cells: [
          { value: labels.srcServices, style: "textAlt" },
          { value: Number(breakdowns.bySource?.serviceBookings?.total || 0), style: "currencyAlt" },
          { value: labels.ordersCount(Number(breakdowns.bySource?.serviceBookings?.count || 0)), style: "textAlt" },
          { value: Number(breakdowns.bySource?.serviceBookings?.collected || 0), style: "currencyAlt" },
        ],
      },
      {
        cells: [
          { value: labels.srcManual, style: "text" },
          { value: Number(breakdowns.bySource?.manualIncome?.total || 0), style: "currency" },
          { value: String(Number(breakdowns.bySource?.manualIncome?.count || 0)), style: "int" },
          { value: Number(breakdowns.bySource?.manualIncome?.total || 0), style: "currency" },
        ],
      },
      {
        cells: [
          { value: labels.payFull, style: "textAlt" },
          { value: Number(breakdowns.byPaymentStatus?.fully_paid?.totalAmount || 0), style: "currencyAlt" },
          { value: labels.ordersCount(Number(breakdowns.byPaymentStatus?.fully_paid?.count || 0)), style: "textAlt" },
          { value: Number(breakdowns.byPaymentStatus?.fully_paid?.paidAmount || 0), style: "currencyAlt" },
        ],
      },
      {
        cells: [
          { value: labels.payDep, style: "text" },
          { value: Number(breakdowns.byPaymentStatus?.deposit_paid?.totalAmount || 0), style: "currency" },
          { value: labels.ordersCount(Number(breakdowns.byPaymentStatus?.deposit_paid?.count || 0)), style: "text" },
          { value: Number(breakdowns.byPaymentStatus?.deposit_paid?.paidAmount || 0), style: "currency" },
        ],
      },
      {
        cells: [
          { value: labels.payUnpaid, style: "textAlt" },
          { value: Number(breakdowns.byPaymentStatus?.unpaid?.totalAmount || 0), style: "currencyAlt" },
          { value: labels.ordersCount(Number(breakdowns.byPaymentStatus?.unpaid?.count || 0)), style: "textAlt" },
          { value: Number(breakdowns.byPaymentStatus?.unpaid?.paidAmount || 0), style: "currencyAlt" },
        ],
      },
      { height: 24, cells: [{ value: labels.secUpcoming, style: "sectionHeader" }, null, null, null] },
      {
        cells: [
          { value: labels.upcomingTotal, style: "text" },
          { value: Number(upcoming.totalValue || 0), style: "currency" },
          { value: labels.ordersCount(Number(upcoming.count || 0)), style: "text" },
          { value: "", style: "text" },
        ],
      },
      {
        cells: [
          { value: labels.upcomingDeposits, style: "textAlt" },
          { value: Number(upcoming.depositsPaid || 0), style: "currencyAlt" },
          { value: "", style: "textAlt" },
          { value: "", style: "textAlt" },
        ],
      },
      {
        cells: [
          { value: labels.upcomingDue, style: "text" },
          { value: Number(upcoming.remainingDue || 0), style: "currency" },
          { value: "", style: "text" },
          { value: "", style: "text" },
        ],
      },
      {
        cells: [
          { value: labels.savingsPro, style: "textAlt" },
          { value: Number(upgradeSavings.toPro || 0), style: "currencyPositive" },
          { value: "", style: "textAlt" },
          { value: "", style: "textAlt" },
        ],
      },
      {
        cells: [
          { value: labels.savingsPrem, style: "text" },
          { value: Number(upgradeSavings.toPremium || 0), style: "currencyPositive" },
          { value: "", style: "text" },
          { value: "", style: "text" },
        ],
      },
    ],
  };

  // ── Sheet 2: Full Transactions & Cashflow Ledger ─────────────────────────────
  const ledgerRows: XlsxSheetSpec["rows"] = [
    { height: 32, cells: [{ value: labels.bannerLedger, style: "titleBanner" }, ...Array(11).fill(null)] },
    { height: 24, cells: [{ value: labels.metaRow, style: "subtitleBanner" }, ...Array(11).fill(null)] },
    { height: 10, cells: [] },
    {
      height: 26,
      cells: [
        { value: labels.lDate, style: "tableHeader" },
        { value: labels.lType, style: "tableHeader" },
        { value: labels.lTitle, style: "tableHeader" },
        { value: labels.lCustomer, style: "tableHeader" },
        { value: labels.lPhone, style: "tableHeader" },
        { value: labels.lBranch, style: "tableHeader" },
        { value: labels.lStatus, style: "tableHeader" },
        { value: labels.lPayment, style: "tableHeader" },
        { value: labels.lTotal, style: "tableHeader" },
        { value: labels.lCollected, style: "tableHeader" },
        { value: labels.lRemaining, style: "tableHeader" },
        { value: labels.lNote, style: "tableHeader" },
      ],
    },
  ];

  let sumTotal = 0;
  let sumCollected = 0;
  let sumRemaining = 0;

  if (movements.length === 0) {
    ledgerRows.push({
      height: 26,
      cells: [{ value: labels.emptyLedger, style: "muted" }, ...Array(11).fill(null)],
    });
  } else {
    movements.forEach((m, idx) => {
      const alt = idx % 2 === 1;
      const tStyle = alt ? "textAlt" : "text";
      const dateStr = fmtDateOnly(m.date || m.createdAt);

      if (m.kind === "booking") {
        const isCancelled = m.status === "cancelled";
        const tot = isCancelled ? 0 : Number(m.totalPrice || 0);
        const col = isCancelled ? 0 : Number(m.paidAmount || 0);
        const rem = isCancelled ? 0 : Number(m.remainingAmount || 0);
        sumTotal += tot;
        sumCollected += col;
        sumRemaining += rem;

        const statusStyle =
          m.status === "completed"
            ? "statusGreen"
            : m.status === "cancelled"
            ? "statusRose"
            : m.status === "confirmed"
            ? "statusAmber"
            : "statusMuted";
        const payStyle =
          m.paymentStatus === "fully_paid"
            ? "statusGreen"
            : m.paymentStatus === "deposit_paid"
            ? "statusAmber"
            : m.paymentStatus === "refunded"
            ? "statusRose"
            : "statusMuted";

        ledgerRows.push({
          cells: [
            { value: dateStr, style: tStyle },
            { value: labels.typeBooking, style: tStyle },
            { value: m.title || "", style: tStyle },
            { value: m.customerName || "", style: tStyle },
            { value: m.customerPhone || "", style: tStyle },
            { value: m.locationName || "", style: tStyle },
            { value: labels.statuses[m.status] || m.status || "", style: statusStyle },
            { value: labels.payStatuses[m.paymentStatus] || m.paymentStatus || "", style: payStyle },
            { value: Number(m.totalPrice || 0), style: alt ? "currencyAlt" : "currency" },
            { value: Number(m.paidAmount || 0), style: alt ? "currencyAlt" : "currency" },
            { value: Number(m.remainingAmount || 0), style: alt ? "currencyAlt" : "currency" },
            { value: m.settlementNote || "", style: tStyle },
          ],
        });
      } else if (m.kind === "ad_spend") {
        const amt = -Math.abs(Number(m.amount || 0));
        sumTotal += amt;
        sumCollected += amt;
        ledgerRows.push({
          cells: [
            { value: dateStr, style: tStyle },
            { value: labels.typeAd, style: "statusRose" },
            { value: m.title || "", style: tStyle },
            { value: "", style: tStyle },
            { value: "", style: tStyle },
            { value: "", style: tStyle },
            { value: m.promoStatus || "", style: "statusMuted" },
            { value: "", style: tStyle },
            { value: amt, style: "currencyNegative" },
            { value: amt, style: "currencyNegative" },
            { value: 0, style: alt ? "currencyAlt" : "currency" },
            { value: m.targetItemName || "", style: tStyle },
          ],
        });
      } else {
        const isInc = m.kind === "manual_income";
        const signed = isInc ? Number(m.amount || 0) : -Math.abs(Number(m.amount || 0));
        sumTotal += signed;
        sumCollected += signed;
        ledgerRows.push({
          cells: [
            { value: dateStr, style: tStyle },
            {
              value: isInc
                ? labels.typeManInc
                : m.kind === "manual_refund"
                ? labels.typeManRef
                : labels.typeManExp,
              style: isInc ? "statusGreen" : "statusRose",
            },
            { value: m.title || "", style: tStyle },
            { value: "", style: tStyle },
            { value: "", style: tStyle },
            { value: m.locationName || "", style: tStyle },
            { value: m.category || "", style: "statusMuted" },
            { value: "", style: tStyle },
            { value: signed, style: isInc ? "currencyPositive" : "currencyNegative" },
            { value: signed, style: isInc ? "currencyPositive" : "currencyNegative" },
            { value: 0, style: alt ? "currencyAlt" : "currency" },
            { value: m.notes || "", style: tStyle },
          ],
        });
      }
    });

    const firstDataRow = 5;
    const lastDataRow = 4 + movements.length;
    ledgerRows.push({
      height: 25,
      cells: [
        { value: labels.totalRow, style: "textBold" },
        { value: "", style: "textBold" },
        { value: `${movements.length}`, style: "intTotal" },
        { value: "", style: "textBold" },
        { value: "", style: "textBold" },
        { value: "", style: "textBold" },
        { value: "", style: "textBold" },
        { value: "", style: "textBold" },
        { value: sumTotal, formula: `SUM(I${firstDataRow}:I${lastDataRow})`, style: "currencyTotal" },
        { value: sumCollected, formula: `SUM(J${firstDataRow}:J${lastDataRow})`, style: "currencyTotal" },
        { value: sumRemaining, formula: `SUM(K${firstDataRow}:K${lastDataRow})`, style: "currencyTotal" },
        { value: "", style: "textBold" },
      ],
    });
  }

  const ledgerSheet: XlsxSheetSpec = {
    name: labels.sheetLedger,
    columns: [
      { width: 13 },
      { width: 19 },
      { width: 26 },
      { width: 20 },
      { width: 16 },
      { width: 20 },
      { width: 15 },
      { width: 15 },
      { width: 16 },
      { width: 16 },
      { width: 16 },
      { width: 28 },
    ],
    merges: [
      { startRow: 1, startCol: 1, endRow: 1, endCol: 12 },
      { startRow: 2, startCol: 1, endRow: 2, endCol: 12 },
      ...(movements.length === 0 ? [{ startRow: 5, startCol: 1, endRow: 5, endCol: 12 }] : []),
    ],
    freezeTopRows: 4,
    autoFilterRange: movements.length > 0 ? `A4:L${4 + movements.length}` : undefined,
    rows: ledgerRows,
  };

  // ── Sheet 3: Period Dynamics (Timeseries) ────────────────────────────────────
  const timelineRows: XlsxSheetSpec["rows"] = [
    { height: 32, cells: [{ value: labels.bannerTimeline, style: "titleBanner" }, ...Array(6).fill(null)] },
    { height: 24, cells: [{ value: labels.metaRow, style: "subtitleBanner" }, ...Array(6).fill(null)] },
    { height: 10, cells: [] },
    {
      height: 25,
      cells: [
        { value: labels.tBucket, style: "tableHeader" },
        { value: labels.tOrders, style: "tableHeader" },
        { value: labels.tRealized, style: "tableHeader" },
        { value: labels.tCollected, style: "tableHeader" },
        { value: labels.tPipeline, style: "tableHeader" },
        { value: labels.tExpenses, style: "tableHeader" },
        { value: labels.tNet, style: "tableHeader" },
      ],
    },
  ];

  let tOrders = 0;
  let tRealized = 0;
  let tCollected = 0;
  let tPipeline = 0;
  let tExpenses = 0;
  let tNet = 0;

  timeseries.forEach((pt, idx) => {
    const alt = idx % 2 === 1;
    const ord = Number(pt.bookingsCount || 0);
    const real = Number(pt.realized || 0);
    const col = Number(pt.collected || 0);
    const pip = Number(pt.pipeline || 0);
    const exp = Number(pt.expenses || 0);
    const net = Number(pt.net || 0);
    tOrders += ord;
    tRealized += real;
    tCollected += col;
    tPipeline += pip;
    tExpenses += exp;
    tNet += net;

    timelineRows.push({
      cells: [
        { value: pt.dateKey, style: alt ? "textAlt" : "text" },
        { value: ord, style: alt ? "intAlt" : "int" },
        { value: real, style: alt ? "currencyAlt" : "currency" },
        { value: col, style: alt ? "currencyAlt" : "currency" },
        { value: pip, style: alt ? "currencyAlt" : "currency" },
        { value: exp, style: exp > 0 ? "currencyNegative" : alt ? "currencyAlt" : "currency" },
        { value: net, style: net >= 0 ? "currencyPositive" : "currencyNegative" },
      ],
    });
  });

  if (timeseries.length > 0) {
    const firstRow = 5;
    const lastRow = 4 + timeseries.length;
    timelineRows.push({
      height: 25,
      cells: [
        { value: labels.totalRow, style: "textBold" },
        { value: tOrders, formula: `SUM(B${firstRow}:B${lastRow})`, style: "intTotal" },
        { value: tRealized, formula: `SUM(C${firstRow}:C${lastRow})`, style: "currencyTotal" },
        { value: tCollected, formula: `SUM(D${firstRow}:D${lastRow})`, style: "currencyTotal" },
        { value: tPipeline, formula: `SUM(E${firstRow}:E${lastRow})`, style: "currencyTotal" },
        { value: tExpenses, formula: `SUM(F${firstRow}:F${lastRow})`, style: "currencyTotal" },
        { value: tNet, formula: `SUM(G${firstRow}:G${lastRow})`, style: "currencyTotal" },
      ],
    });
  }

  const timelineSheet: XlsxSheetSpec = {
    name: labels.sheetTimeline,
    columns: [
      { width: 22 },
      { width: 14 },
      { width: 20 },
      { width: 20 },
      { width: 20 },
      { width: 20 },
      { width: 20 },
    ],
    merges: [
      { startRow: 1, startCol: 1, endRow: 1, endCol: 7 },
      { startRow: 2, startCol: 1, endRow: 2, endCol: 7 },
    ],
    freezeTopRows: 4,
    rows: timelineRows,
  };

  // ── Sheet 4: Top Items, Branches & Frequent Customers ────────────────────────
  const topItems: any[] = Array.isArray(breakdowns.topItems) ? breakdowns.topItems : [];
  const byBranch: any[] = Array.isArray(breakdowns.byBranch) ? breakdowns.byBranch : [];
  const topCustomers: any[] = Array.isArray(breakdowns.topCustomers) ? breakdowns.topCustomers : [];

  const insightsRows: XlsxSheetSpec["rows"] = [];
  const insightsMerges: XlsxSheetSpec["merges"] = [
    { startRow: 1, startCol: 1, endRow: 1, endCol: 8 },
    { startRow: 2, startCol: 1, endRow: 2, endCol: 8 },
  ];

  insightsRows.push(
    { height: 32, cells: [{ value: labels.bannerInsights, style: "titleBanner" }, ...Array(7).fill(null)] },
    { height: 24, cells: [{ value: labels.metaRow, style: "subtitleBanner" }, ...Array(7).fill(null)] },
    { height: 10, cells: [] }
  );

  // Top Items section
  insightsMerges.push({ startRow: insightsRows.length + 1, startCol: 1, endRow: insightsRows.length + 1, endCol: 8 });
  insightsRows.push({ height: 24, cells: [{ value: labels.secTopItems, style: "sectionHeader" }, ...Array(7).fill(null)] });
  insightsRows.push({
    height: 24,
    cells: [
      { value: labels.iName, style: "tableHeader" },
      { value: labels.iKind, style: "tableHeader" },
      { value: labels.iOrders, style: "tableHeader" },
      { value: labels.iQty, style: "tableHeader" },
      { value: labels.iRev, style: "tableHeader" },
      { value: "", style: "tableHeader" },
      { value: "", style: "tableHeader" },
      { value: "", style: "tableHeader" },
    ],
  });
  topItems.forEach((item, idx) => {
    const alt = idx % 2 === 1;
    insightsRows.push({
      cells: [
        { value: item.name, style: alt ? "textAlt" : "text" },
        { value: item.itemType || "", style: alt ? "textAlt" : "text" },
        { value: Number(item.ordersCount || 0), style: alt ? "intAlt" : "int" },
        { value: Number(item.quantity || 0), style: alt ? "intAlt" : "int" },
        { value: Number(item.revenue || 0), style: alt ? "currencyAlt" : "currency" },
        null,
        null,
        null,
      ],
    });
  });

  insightsRows.push({ height: 12, cells: [] });

  // Branches section
  insightsMerges.push({ startRow: insightsRows.length + 1, startCol: 1, endRow: insightsRows.length + 1, endCol: 8 });
  insightsRows.push({ height: 24, cells: [{ value: labels.secBranches, style: "sectionHeader" }, ...Array(7).fill(null)] });
  insightsRows.push({
    height: 24,
    cells: [
      { value: labels.bName, style: "tableHeader" },
      { value: labels.bAddr, style: "tableHeader" },
      { value: labels.bOrders, style: "tableHeader" },
      { value: labels.bRealized, style: "tableHeader" },
      { value: labels.bCollected, style: "tableHeader" },
      { value: labels.bPending, style: "tableHeader" },
      { value: "", style: "tableHeader" },
      { value: "", style: "tableHeader" },
    ],
  });
  byBranch.forEach((br, idx) => {
    const alt = idx % 2 === 1;
    insightsRows.push({
      cells: [
        { value: br.name, style: alt ? "textAlt" : "text" },
        { value: br.address || "", style: alt ? "textAlt" : "text" },
        { value: Number(br.bookingsCount || 0), style: alt ? "intAlt" : "int" },
        { value: Number(br.realizedRevenue || 0), style: alt ? "currencyAlt" : "currency" },
        { value: Number(br.collectedCash || 0), style: alt ? "currencyAlt" : "currency" },
        { value: Number(br.pendingBalance || 0), style: alt ? "currencyAlt" : "currency" },
        null,
        null,
      ],
    });
  });

  insightsRows.push({ height: 12, cells: [] });

  // Customers section
  insightsMerges.push({ startRow: insightsRows.length + 1, startCol: 1, endRow: insightsRows.length + 1, endCol: 8 });
  insightsRows.push({ height: 24, cells: [{ value: labels.secCustomers, style: "sectionHeader" }, ...Array(7).fill(null)] });
  insightsRows.push({
    height: 24,
    cells: [
      { value: labels.cName, style: "tableHeader" },
      { value: labels.cPhone, style: "tableHeader" },
      { value: labels.cBookings, style: "tableHeader" },
      { value: labels.cMenuOrders, style: "tableHeader" },
      { value: labels.cServices, style: "tableHeader" },
      { value: labels.cSpent, style: "tableHeader" },
      { value: labels.cCoins, style: "tableHeader" },
      { value: labels.cGifted, style: "tableHeader" },
    ],
  });
  topCustomers.forEach((c, idx) => {
    const alt = idx % 2 === 1;
    insightsRows.push({
      cells: [
        { value: c.username ? `${c.name} (@${c.username})` : c.name, style: alt ? "textAlt" : "text" },
        { value: c.phone || "", style: alt ? "textAlt" : "text" },
        { value: Number(c.bookingsCount || 0), style: alt ? "intAlt" : "int" },
        { value: Number(c.menuOrdersCount || 0), style: alt ? "intAlt" : "int" },
        { value: Number(c.serviceBookingsCount || 0), style: alt ? "intAlt" : "int" },
        { value: Number(c.totalSpent || 0), style: alt ? "currencyAlt" : "currency" },
        { value: Number(c.treeoCoins || 0), style: alt ? "intAlt" : "int" },
        { value: Number(c.totalGiftedCoins || 0), style: alt ? "intAlt" : "int" },
      ],
    });
  });

  const insightsSheet: XlsxSheetSpec = {
    name: labels.sheetInsights,
    columns: [
      { width: 28 },
      { width: 20 },
      { width: 14 },
      { width: 16 },
      { width: 18 },
      { width: 18 },
      { width: 15 },
      { width: 16 },
    ],
    merges: insightsMerges,
    rows: insightsRows,
  };

  return buildXlsxWorkbookBytes([summarySheet, ledgerSheet, timelineSheet, insightsSheet]);
}
