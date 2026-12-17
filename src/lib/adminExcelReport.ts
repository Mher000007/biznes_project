import { buildXlsxWorkbookBytes, type XlsxSheetSpec, type XlsxCellStyle } from "./xlsxExport";

export interface BuildAdminExcelInput {
  overview: any;
  periodLabel: string;
  businessFilterLabel: string;
}

function fmtDateTime(value: unknown): string {
  if (!value) return "";
  const dt = new Date(String(value));
  if (isNaN(dt.getTime())) return "";
  return `${dt.toISOString().slice(0, 10)} ${dt.toISOString().slice(11, 16)}`;
}

function fmtDateOnly(value: unknown): string {
  if (!value) return "";
  const dt = new Date(String(value));
  if (isNaN(dt.getTime())) return "";
  return dt.toISOString().slice(0, 10);
}

function categoryLabelHy(cat: string): string {
  if (cat === "subscription") return "Բաժանորդագրություն";
  if (cat === "commission") return "Միջնորդավճար";
  return "Գովազդային ծառայություն";
}

function kindLabelHy(kind: string): string {
  switch (kind) {
    case "subscription":
      return "Բաժանորդագրություն";
    case "ad":
      return "Գովազդ";
    case "booking":
      return "Ամրագրում";
    case "coin_gift":
      return "Treeo Coin նվեր";
    case "promo_redemption":
      return "Պրոմո կոդ";
    case "business_signup":
      return "Նոր բիզնես";
    default:
      return kind;
  }
}

function statusLabelAndStyle(status: string): { label: string; style: XlsxCellStyle } {
  switch (status) {
    case "completed":
    case "active":
    case "verified":
    case "fully_paid":
      return {
        label:
          status === "completed"
            ? "Ավարտված"
            : status === "verified"
            ? "Հաստատված"
            : "Ակտիվ",
        style: "statusGreen",
      };
    case "confirmed":
    case "pending":
    case "deposit_paid":
      return {
        label:
          status === "confirmed"
            ? "Հաստատված է"
            : status === "pending"
            ? "Սպասման մեջ"
            : "Կանխավճար",
        style: "statusAmber",
      };
    case "cancelled":
    case "refunded":
    case "expired":
      return {
        label:
          status === "cancelled"
            ? "Չեղարկված"
            : status === "refunded"
            ? "Վերադարձված"
            : "Ժամկետանց",
        style: status === "expired" ? "statusMuted" : "statusRose",
      };
    default:
      return { label: status || "—", style: "statusMuted" };
  }
}

/**
 * Generates a styled multi-sheet OOXML Excel (.xlsx) workbook summarizing
 * site-owner revenue by service, money movement, business contributions, and ledger.
 */
export function buildAdminExcelReportBytes(input: BuildAdminExcelInput): Uint8Array {
  const { overview, periodLabel, businessFilterLabel } = input;
  const adminRev = overview?.adminRevenue || {};
  const moneyFlow = overview?.siteMoneyFlow || {};
  const eco = overview?.ecosystemActivity || {};
  const snap = overview?.snapshot || {};
  const services: any[] = Array.isArray(overview?.servicesBreakdown)
    ? overview.servicesBreakdown
    : [];
  const timeseries: any[] = Array.isArray(overview?.timeseries) ? overview.timeseries : [];
  const byBusiness: any[] = Array.isArray(overview?.byBusiness) ? overview.byBusiness : [];
  const movements: any[] = Array.isArray(overview?.movements) ? overview.movements : [];

  const startStr = fmtDateOnly(overview?.window?.start);
  const endStr = fmtDateOnly(overview?.window?.end);
  const rangeStr = startStr && endStr ? `${periodLabel} (${startStr} — ${endStr})` : periodLabel;
  const metaLine = `Միջակայք՝ ${rangeStr}   |   Ֆիլտր՝ ${businessFilterLabel}   |   Կազմվել է՝ ${new Date().toISOString().slice(0, 10)}`;

  // ── SHEET 1: Հարթակի Ամփոփում ──────────────────────────────────────────────────────────
  const summaryRows: XlsxSheetSpec["rows"] = [
    { height: 30, cells: [{ value: "TREEO · ՀԱՐԹԱԿԻ ՍԵՓԱԿԱՆԱՏԻՐՈՋ ԵԿԱՄՈՒՏՆԵՐ ԵՎ ՇԱՐԺ", style: "titleBanner" }, null, null, null] },
    { height: 22, cells: [{ value: metaLine, style: "subtitleBanner" }, null, null, null] },
    { height: 10, cells: [] },
    { height: 24, cells: [{ value: "1. ԿԱՅՔԻ ԵԿԱՄՈՒՏՆԵՐԸ (ՍԵՓԱԿԱՆԱՏԻՐՈՋ ՄՈՒՏՔԵՐ)", style: "sectionHeader" }, null, null, null] },
    {
      height: 24,
      cells: [
        { value: "Հոդված / Եկամտի աղբյուր", style: "tableHeader" },
        { value: "Գումար (AMD)", style: "tableHeader" },
        { value: "Քանակ / Մանրամասն", style: "tableHeader" },
        { value: "Փոփոխություն (%)", style: "tableHeader" },
      ],
    },
  ];

  const revRows: Array<[string, number, string, number | null, XlsxCellStyle?]> = [
    [
      "Կայքի ընդհանուր իրականացված եկամուտ",
      Number(adminRev.totalRealized || 0),
      `${Number(adminRev.paidCommissionBookingsCount || 0) + Number(adminRev.paidAdsCount || 0)} վճարովի գործարք`,
      adminRev.growthPct ?? null,
      "currencyPositive",
    ],
    [
      "Ամրագրումների միջնորդավճարներից (Ստացված՝ ավարտված + կանխավճար)",
      Number(adminRev.commissionsRealized || 0),
      `${Number(adminRev.paidCommissionBookingsCount || 0)} պատվեր (Ավարտված՝ ${Number(adminRev.commissionsFromCompleted || 0).toLocaleString()} ֏, Կանխավճարից՝ ${Number(adminRev.commissionsFromDeposits || 0).toLocaleString()} ֏)`,
      adminRev.commissionsGrowthPct ?? null,
      "currencyPositive",
    ],
    [
      "Սպասվող միջնորդավճարներ (Ակտիվ ամրագրումների մնացորդ)",
      Number(adminRev.commissionsExpectedPipeline || 0),
      `Ընդհանուր հաշվարկված միջնորդավճար՝ ${Number(adminRev.commissionsTotalProjected || 0).toLocaleString()} ֏`,
      null,
    ],
    [
      "Գովազդային ծառայություններից (բոլոր բաժինները)",
      Number(adminRev.adPlacementsRevenue || 0),
      `${Number(adminRev.paidAdsCount || 0)} վճարովի գովազդ • ${Number(adminRev.adminGrantedAdsCount || 0)} ադմինի կողմից`,
      adminRev.adPlacementsGrowthPct ?? null,
    ],
  ];

  revRows.forEach(([label, val, detail, growth, valStyle], idx) => {
    const alt = idx % 2 === 1;
    summaryRows.push({
      cells: [
        { value: label, style: idx === 0 ? "textBold" : alt ? "textAlt" : "text" },
        { value: val, style: valStyle || (alt ? "currencyAlt" : "currency") },
        { value: detail, style: alt ? "textAlt" : "text" },
        {
          value: typeof growth === "number" ? growth : null,
          style: typeof growth === "number" ? (alt ? "percentAlt" : "percent") : alt ? "textAlt" : "text",
        },
      ],
    });
  });

  summaryRows.push({ height: 12, cells: [] });
  const sec2HeaderRow = summaryRows.length + 1;
  summaryRows.push(
    { height: 24, cells: [{ value: "2. ԿԱՅՔԻ ԸՆԴՀԱՆՈՒՐ ԴՐԱՄԱԿԱՆ ՇԱՐԺԸ (GMV) ԵՎ ԱԿՏԻՎՈՒԹՅՈՒՆԸ", style: "sectionHeader" }, null, null, null] },
    {
      height: 24,
      cells: [
        { value: "Ցուցանիշ", style: "tableHeader" },
        { value: "Արժեք (AMD / Քանակ)", style: "tableHeader" },
        { value: "Մանրամասն", style: "tableHeader" },
        { value: "Կարգավիճակ / Նշում", style: "tableHeader" },
      ],
    }
  );

  const flowRows: Array<{ label: string; value: number; isCurrency: boolean; detail: string; note: string }> = [
    {
      label: "Կայքով անցած պատվերների ընդհանուր ծավալ (GMV)",
      value: Number(moneyFlow.totalBookingGmv || 0),
      isCurrency: true,
      detail: `${Number(eco.totalBookingsInRange || 0)} ամրագրում միջակայքում`,
      note: typeof moneyFlow.gmvGrowthPct === "number" ? `${moneyFlow.gmvGrowthPct > 0 ? "+" : ""}${moneyFlow.gmvGrowthPct}%` : "—",
    },
    {
      label: "Իրականացված պատվերների ծավալ",
      value: Number(moneyFlow.realizedBookingGmv || 0),
      isCurrency: true,
      detail: `${Number(eco.completedBookingsInRange || 0)} ավարտված ամրագրում`,
      note: "Միջնորդավճարների բազա",
    },
    {
      label: "Հարթակով վճարված կանխավճարներ / գումարներ",
      value: Number(moneyFlow.onlineCollectedDeposits || 0),
      isCurrency: true,
      detail: "Փաստացի ստացված օնլայն մուտքեր",
      note: "Ընթացիկ + ավարտված",
    },
    {
      label: "Ամրագրումների սպասվող մնացորդ",
      value: Number(moneyFlow.pendingBookingBalance || 0),
      isCurrency: true,
      detail: `${Number(eco.confirmedBookingsInRange || 0)} հաստատված, ${Number(eco.pendingBookingsInRange || 0)} սպասվող`,
      note: "Վճարվելիք մնացորդ",
    },
    {
      label: "Չեղարկված / Վերադարձված գումար",
      value: Number(moneyFlow.refundedAmount || 0),
      isCurrency: true,
      detail: `${Number(eco.cancelledBookingsInRange || 0)} չեղարկում • ${Number(moneyFlow.refundedCount || 0)} վերադարձ`,
      note: "Հաշվանցված է",
    },
    {
      label: "Ակտիվ բիզնեսներ / Նոր գրանցվածներ",
      value: Number(snap.totalBusinesses || 0),
      isCurrency: false,
      detail: `${Number(snap.verifiedBusinesses || 0)} հաստատված • ${Number(snap.pendingBusinesses || 0)} սպասող`,
      note: `+${Number(eco.newBusinessesInRange || 0)} նոր միջակայքում`,
    },
    {
      label: "Օգտատերեր / Նոր գրանցումներ",
      value: Number(snap.totalUsers || 0),
      isCurrency: false,
      detail: "Գրանցված օգտահաշիվներ ընդամենը",
      note: `+${Number(eco.newUsersInRange || 0)} նոր միջակայքում`,
    },
    {
      label: "Treeo Coin նվերներ բիզնեսներից հաճախորդներին",
      value: Number(eco.totalCoinsGiftedInRange || 0),
      isCurrency: false,
      detail: `${Number(eco.coinGiftsCountInRange || 0)} փոխանցում`,
      note: "Loyalty շարժ",
    },
    {
      label: "Էջի դիտումներ (Page Visits) և Հարցումներ",
      value: Number(eco.pageVisitsInRange || 0),
      isCurrency: false,
      detail: `${Number(eco.inquiriesInRange || 0)} ուղիղ հարցում`,
      note: `${Number(eco.promoRedemptionsInRange || 0)} պրոմո ակտիվացում`,
    },
    {
      label: "Ակտիվ գովազդներ հարթակում (հիմա)",
      value: Number(snap.liveActiveAds || 0),
      isCurrency: false,
      detail: `${Number(snap.livePaidActiveAds || 0)} վճարովի • ${Number(snap.liveAdminActiveAds || 0)} ադմինից`,
      note: `${Number(snap.flaggedReviews || 0)} բողոքված կարծիք`,
    },
  ];

  flowRows.forEach((item, idx) => {
    const alt = idx % 2 === 1;
    summaryRows.push({
      cells: [
        { value: item.label, style: alt ? "textAlt" : "text" },
        { value: item.value, style: item.isCurrency ? (alt ? "currencyAlt" : "currency") : alt ? "intAlt" : "int" },
        { value: item.detail, style: alt ? "textAlt" : "text" },
        { value: item.note, style: alt ? "textAlt" : "text" },
      ],
    });
  });

  const summarySheet: XlsxSheetSpec = {
    name: "Հարթակի Ամփոփում",
    columns: [{ width: 42 }, { width: 20 }, { width: 34 }, { width: 24 }],
    merges: [
      { startRow: 1, startCol: 1, endRow: 1, endCol: 4 },
      { startRow: 2, startCol: 1, endRow: 2, endCol: 4 },
      { startRow: 4, startCol: 1, endRow: 4, endCol: 4 },
      { startRow: sec2HeaderRow, startCol: 1, endRow: sec2HeaderRow, endCol: 4 },
    ],
    rows: summaryRows,
  };

  // ── SHEET 2: Եկամուտ ըստ Ծառայության ─────────────────────────────────────────────────
  const svcRows: XlsxSheetSpec["rows"] = [
    { height: 30, cells: [{ value: "TREEO · ԵԿԱՄՈՒՏՆԵՐ ԸՍՏ ՅՈՒՐԱՔԱՆՉՅՈՒՐ ԾԱՌԱՅՈՒԹՅԱՆ", style: "titleBanner" }, null, null, null, null, null, null, null] },
    { height: 22, cells: [{ value: metaLine, style: "subtitleBanner" }, null, null, null, null, null, null, null] },
    { height: 8, cells: [] },
    {
      height: 24,
      cells: [
        { value: "Ծառայության անվանում", style: "tableHeader" },
        { value: "Կատեգորիա", style: "tableHeader" },
        { value: "Իրականացված եկամուտ (AMD)", style: "tableHeader" },
        { value: "Սպասվող միջնորդավճար", style: "tableHeader" },
        { value: "Գործարքներ", style: "tableHeader" },
        { value: "Բիզնեսներ", style: "tableHeader" },
        { value: "Մասնաբաժին (%)", style: "tableHeader" },
        { value: "Փոփոխություն (%)", style: "tableHeader" },
      ],
    },
  ];

  const exportServices = services.filter(
    (s) => s.category !== "subscription" || Number(s.realizedRevenue || 0) > 0
  );
  const svcStartRow = 5;
  exportServices.forEach((s, idx) => {
    const alt = idx % 2 === 1;
    svcRows.push({
      cells: [
        { value: s.label, style: alt ? "textAlt" : "text" },
        { value: categoryLabelHy(s.category), style: alt ? "textAlt" : "text" },
        { value: Number(s.realizedRevenue || 0), style: alt ? "currencyAlt" : "currency" },
        { value: Number(s.expectedPipelineRevenue || 0), style: alt ? "currencyAlt" : "currency" },
        { value: Number(s.transactionsCount || 0), style: alt ? "intAlt" : "int" },
        { value: Number(s.businessesCount || 0), style: alt ? "intAlt" : "int" },
        { value: Number(s.sharePct || 0), style: alt ? "percentAlt" : "percent" },
        {
          value: typeof s.growthPct === "number" ? s.growthPct : null,
          style: typeof s.growthPct === "number" ? (alt ? "percentAlt" : "percent") : alt ? "textAlt" : "text",
        },
      ],
    });
  });

  if (exportServices.length > 0) {
    const svcEndRow = svcStartRow + exportServices.length - 1;
    const sumRealized = exportServices.reduce((sum, s) => sum + Number(s.realizedRevenue || 0), 0);
    const sumExpected = exportServices.reduce((sum, s) => sum + Number(s.expectedPipelineRevenue || 0), 0);
    const sumTx = exportServices.reduce((sum, s) => sum + Number(s.transactionsCount || 0), 0);
    svcRows.push({
      height: 24,
      cells: [
        { value: "ԸՆԴԱՄԵՆԸ", style: "textBold" },
        { value: `${exportServices.length} ծառայություն`, style: "textBold" },
        { value: sumRealized, formula: `SUM(C${svcStartRow}:C${svcEndRow})`, style: "currencyTotal" },
        { value: sumExpected, formula: `SUM(D${svcStartRow}:D${svcEndRow})`, style: "currencyTotal" },
        { value: sumTx, formula: `SUM(E${svcStartRow}:E${svcEndRow})`, style: "intTotal" },
        { value: null, style: "textBold" },
        { value: sumRealized > 0 ? 100 : 0, style: "percent" },
        { value: null, style: "textBold" },
      ],
    });
  }

  const servicesSheet: XlsxSheetSpec = {
    name: "Եկամուտ ըստ Ծառայության",
    columns: [
      { width: 40 },
      { width: 22 },
      { width: 22 },
      { width: 20 },
      { width: 13 },
      { width: 13 },
      { width: 15 },
      { width: 16 },
    ],
    merges: [
      { startRow: 1, startCol: 1, endRow: 1, endCol: 8 },
      { startRow: 2, startCol: 1, endRow: 2, endCol: 8 },
    ],
    freezeTopRows: 4,
    autoFilterRange: `A4:H${Math.max(4, svcStartRow + exportServices.length - 1)}`,
    rows: svcRows,
  };

  // ── SHEET 3: Բիզնեսներ և Դինամիկա ───────────────────────────────────────────────────────
  const dynRows: XlsxSheetSpec["rows"] = [
    { height: 30, cells: [{ value: "TREEO · ԲԻԶՆԵՍՆԵՐԻ ՆԵՐԴՐՈՒՄԸ ԵՎ ԺԱՄԱՆԱԿԱՅԻՆ ԴԻՆԱՄԻԿԱՆ", style: "titleBanner" }, null, null, null, null, null, null, null, null] },
    { height: 22, cells: [{ value: metaLine, style: "subtitleBanner" }, null, null, null, null, null, null, null, null] },
    { height: 10, cells: [] },
    { height: 24, cells: [{ value: "ԲԻԶՆԵՍՆԵՐԻ ՖԻՆԱՆՍԱԿԱՆ ՆԵՐԴՐՈՒՄԸ ԿԱՅՔԻ ԵԿԱՄՈՒՏՆԵՐՈՒՄ", style: "sectionHeader" }, null, null, null, null, null, null, null, null] },
    {
      height: 24,
      cells: [
        { value: "Բիզնես", style: "tableHeader" },
        { value: "Քաղաք", style: "tableHeader" },
        { value: "Միջն. %", style: "tableHeader" },
        { value: "Ստացված միջնորդ.", style: "tableHeader" },
        { value: "Սպասվող միջնորդ.", style: "tableHeader" },
        { value: "Գովազդ", style: "tableHeader" },
        { value: "Ընդ. Կայքի Եկամուտ", style: "tableHeader" },
        { value: "Շրջանառություն (GMV)", style: "tableHeader" },
        { value: "Ամրագրում / Ակտիվ գով.", style: "tableHeader" },
      ],
    },
  ];

  const bizStartRow = 6;
  byBusiness.forEach((b, idx) => {
    const alt = idx % 2 === 1;
    dynRows.push({
      cells: [
        { value: b.name, style: alt ? "textAlt" : "text" },
        { value: b.city || "—", style: alt ? "textAlt" : "text" },
        { value: Number(b.commissionRate || 0), style: alt ? "percentAlt" : "percent" },
        { value: Number(b.commissionsEarned || 0), style: alt ? "currencyAlt" : "currency" },
        { value: Number(b.commissionsExpected || 0), style: alt ? "currencyAlt" : "currency" },
        { value: Number(b.adsPaid || 0), style: alt ? "currencyAlt" : "currency" },
        { value: Number(b.totalAdminRevenue || 0), style: "currencyPositive" },
        { value: Number(b.bookingGmv || 0), style: alt ? "currencyAlt" : "currency" },
        { value: `${Number(b.bookingsCount || 0)} ամր. / ${Number(b.activeAdsCount || 0)} գով.`, style: alt ? "textAlt" : "text" },
      ],
    });
  });

  if (byBusiness.length > 0) {
    const bizEndRow = bizStartRow + byBusiness.length - 1;
    dynRows.push({
      height: 24,
      cells: [
        { value: "ԸՆԴԱՄԵՆԸ ԲԻԶՆԵՍՆԵՐ", style: "textBold" },
        { value: `${byBusiness.length} բիզնես`, style: "textBold" },
        { value: null, style: "textBold" },
        { value: byBusiness.reduce((s, x) => s + Number(x.commissionsEarned || 0), 0), formula: `SUM(D${bizStartRow}:D${bizEndRow})`, style: "currencyTotal" },
        { value: byBusiness.reduce((s, x) => s + Number(x.commissionsExpected || 0), 0), formula: `SUM(E${bizStartRow}:E${bizEndRow})`, style: "currencyTotal" },
        { value: byBusiness.reduce((s, x) => s + Number(x.adsPaid || 0), 0), formula: `SUM(F${bizStartRow}:F${bizEndRow})`, style: "currencyTotal" },
        { value: byBusiness.reduce((s, x) => s + Number(x.totalAdminRevenue || 0), 0), formula: `SUM(G${bizStartRow}:G${bizEndRow})`, style: "currencyTotal" },
        { value: byBusiness.reduce((s, x) => s + Number(x.bookingGmv || 0), 0), formula: `SUM(H${bizStartRow}:H${bizEndRow})`, style: "currencyTotal" },
        { value: null, style: "textBold" },
      ],
    });
  }

  dynRows.push({ height: 14, cells: [] });
  const tsHeaderRowNum = dynRows.length + 1;
  dynRows.push(
    { height: 24, cells: [{ value: "ԺԱՄԱՆԱԿԱՅԻՆ ԴԻՆԱՄԻԿԱ (ԿԱՅՔԻ ԵԿԱՄՈՒՏ ԵՎ ՇՐՋԱՆԱՌՈՒԹՅՈՒՆ)", style: "sectionHeader" }, null, null, null, null, null, null, null, null] },
    {
      height: 24,
      cells: [
        { value: "Ժամանակահատված", style: "tableHeader" },
        { value: "Կայքի Եկամուտ", style: "tableHeader" },
        { value: "Միջնորդավճար", style: "tableHeader" },
        { value: "Գովազդ", style: "tableHeader" },
        { value: "Շրջանառություն (GMV)", style: "tableHeader" },
        { value: "Կանխավճարներ", style: "tableHeader" },
        { value: "Ամրագրումներ", style: "tableHeader" },
        { value: "Նոր օգտատերեր", style: "tableHeader" },
        { value: "Coin նվերներ", style: "tableHeader" },
      ],
    }
  );

  const tsStartRow = dynRows.length + 1;
  timeseries.forEach((pt, idx) => {
    const alt = idx % 2 === 1;
    dynRows.push({
      cells: [
        { value: pt.key, style: alt ? "textAlt" : "text" },
        { value: Number(pt.siteOwnerRevenue || 0), style: "currencyPositive" },
        { value: Number(pt.commissionsRevenue || 0), style: alt ? "currencyAlt" : "currency" },
        { value: Number(pt.adRevenue || 0), style: alt ? "currencyAlt" : "currency" },
        { value: Number(pt.bookingGmv || 0), style: alt ? "currencyAlt" : "currency" },
        { value: Number(pt.collectedDeposits || 0), style: alt ? "currencyAlt" : "currency" },
        { value: Number(pt.bookingsCount || 0), style: alt ? "intAlt" : "int" },
        { value: Number(pt.newUsersCount || 0), style: alt ? "intAlt" : "int" },
        { value: Number(pt.coinGiftsCount || 0), style: alt ? "intAlt" : "int" },
      ],
    });
  });

  if (timeseries.length > 0) {
    const tsEndRow = tsStartRow + timeseries.length - 1;
    dynRows.push({
      height: 24,
      cells: [
        { value: "ԸՆԴԱՄԵՆԸ ՄԻՋԱԿԱՅՔՈՒՄ", style: "textBold" },
        { value: timeseries.reduce((s, p) => s + Number(p.siteOwnerRevenue || 0), 0), formula: `SUM(B${tsStartRow}:B${tsEndRow})`, style: "currencyTotal" },
        { value: timeseries.reduce((s, p) => s + Number(p.commissionsRevenue || 0), 0), formula: `SUM(C${tsStartRow}:C${tsEndRow})`, style: "currencyTotal" },
        { value: timeseries.reduce((s, p) => s + Number(p.adRevenue || 0), 0), formula: `SUM(D${tsStartRow}:D${tsEndRow})`, style: "currencyTotal" },
        { value: timeseries.reduce((s, p) => s + Number(p.bookingGmv || 0), 0), formula: `SUM(E${tsStartRow}:E${tsEndRow})`, style: "currencyTotal" },
        { value: timeseries.reduce((s, p) => s + Number(p.collectedDeposits || 0), 0), formula: `SUM(F${tsStartRow}:F${tsEndRow})`, style: "currencyTotal" },
        { value: timeseries.reduce((s, p) => s + Number(p.bookingsCount || 0), 0), formula: `SUM(G${tsStartRow}:G${tsEndRow})`, style: "intTotal" },
        { value: timeseries.reduce((s, p) => s + Number(p.newUsersCount || 0), 0), formula: `SUM(H${tsStartRow}:H${tsEndRow})`, style: "intTotal" },
        { value: timeseries.reduce((s, p) => s + Number(p.coinGiftsCount || 0), 0), formula: `SUM(I${tsStartRow}:I${tsEndRow})`, style: "intTotal" },
      ],
    });
  }

  const businessDynamicSheet: XlsxSheetSpec = {
    name: "Բիզնեսներ և Դինամիկա",
    columns: [
      { width: 28 },
      { width: 17 },
      { width: 15 },
      { width: 18 },
      { width: 18 },
      { width: 16 },
      { width: 19 },
      { width: 19 },
      { width: 20 },
    ],
    merges: [
      { startRow: 1, startCol: 1, endRow: 1, endCol: 9 },
      { startRow: 2, startCol: 1, endRow: 2, endCol: 9 },
      { startRow: 4, startCol: 1, endRow: 4, endCol: 9 },
      { startRow: tsHeaderRowNum, startCol: 1, endRow: tsHeaderRowNum, endCol: 9 },
    ],
    rows: dynRows,
  };

  // ── SHEET 4: Կայքի Շարժի Մատյան ─────────────────────────────────────────────────────────
  const ledgerRows: XlsxSheetSpec["rows"] = [
    { height: 30, cells: [{ value: "TREEO · ԿԱՅՔԻ ԱՄԲՈՂՋ ՇԱՐԺԻ ԵՎ ԳՈՐԾԱՐՔՆԵՐԻ ՄԱՏՅԱՆ", style: "titleBanner" }, null, null, null, null, null, null, null, null, null] },
    { height: 22, cells: [{ value: metaLine, style: "subtitleBanner" }, null, null, null, null, null, null, null, null, null] },
    { height: 8, cells: [] },
    {
      height: 24,
      cells: [
        { value: "Ամսաթիվ", style: "tableHeader" },
        { value: "Տեսակ", style: "tableHeader" },
        { value: "Բիզնես", style: "tableHeader" },
        { value: "Ծառայություն / Առաջարկ", style: "tableHeader" },
        { value: "Կատարող / Հաճախորդ", style: "tableHeader" },
        { value: "Կարգավիճակ", style: "tableHeader" },
        { value: "Գործարքի ծավալ (GMV)", style: "tableHeader" },
        { value: "Հարթակի եկամուտ", style: "tableHeader" },
        { value: "Սպասվող միջնորդ.", style: "tableHeader" },
        { value: "Միջն. %", style: "tableHeader" },
      ],
    },
  ];

  const ledgerStartRow = 5;
  movements.forEach((m, idx) => {
    const alt = idx % 2 === 1;
    const st = statusLabelAndStyle(m.status);
    const adminRevVal = Number(m.adminRevenue || 0);
    const amdGrossVal = m.kind === "coin_gift" ? 0 : Number(m.grossAmount || 0);
    ledgerRows.push({
      cells: [
        { value: fmtDateTime(m.date), style: alt ? "textAlt" : "text" },
        { value: kindLabelHy(m.kind), style: alt ? "textAlt" : "text" },
        { value: m.businessName || "—", style: alt ? "textAlt" : "text" },
        { value: m.serviceLabel || "—", style: alt ? "textAlt" : "text" },
        { value: m.actorName || "—", style: alt ? "textAlt" : "text" },
        { value: st.label, style: st.style },
        { value: amdGrossVal, style: alt ? "currencyAlt" : "currency" },
        { value: adminRevVal, style: adminRevVal > 0 ? "currencyPositive" : alt ? "currencyAlt" : "currency" },
        { value: Number(m.expectedAdminRevenue || 0), style: alt ? "currencyAlt" : "currency" },
        {
          value: typeof m.commissionRate === "number" ? m.commissionRate : null,
          style: typeof m.commissionRate === "number" ? (alt ? "percentAlt" : "percent") : alt ? "textAlt" : "text",
        },
      ],
    });
  });

  if (movements.length > 0) {
    const ledgerEndRow = ledgerStartRow + movements.length - 1;
    ledgerRows.push({
      height: 24,
      cells: [
        { value: "ԸՆԴԱՄԵՆԸ ՄԱՏՅԱՆՈՎ", style: "textBold" },
        { value: `${movements.length} գրառում`, style: "textBold" },
        { value: null, style: "textBold" },
        { value: null, style: "textBold" },
        { value: null, style: "textBold" },
        { value: null, style: "textBold" },
        { value: movements.reduce((s, m) => s + (m.kind === "coin_gift" ? 0 : Number(m.grossAmount || 0)), 0), formula: `SUM(G${ledgerStartRow}:G${ledgerEndRow})`, style: "currencyTotal" },
        { value: movements.reduce((s, m) => s + Number(m.adminRevenue || 0), 0), formula: `SUM(H${ledgerStartRow}:H${ledgerEndRow})`, style: "currencyTotal" },
        { value: movements.reduce((s, m) => s + Number(m.expectedAdminRevenue || 0), 0), formula: `SUM(I${ledgerStartRow}:I${ledgerEndRow})`, style: "currencyTotal" },
        { value: null, style: "textBold" },
      ],
    });
  }

  const ledgerSheet: XlsxSheetSpec = {
    name: "Կայքի Շարժի Մատյան",
    columns: [
      { width: 18 },
      { width: 20 },
      { width: 24 },
      { width: 32 },
      { width: 22 },
      { width: 15 },
      { width: 19 },
      { width: 18 },
      { width: 17 },
      { width: 12 },
    ],
    merges: [
      { startRow: 1, startCol: 1, endRow: 1, endCol: 10 },
      { startRow: 2, startCol: 1, endRow: 2, endCol: 10 },
    ],
    freezeTopRows: 4,
    autoFilterRange: `A4:J${Math.max(4, ledgerStartRow + movements.length - 1)}`,
    rows: ledgerRows,
  };

  return buildXlsxWorkbookBytes([summarySheet, servicesSheet, businessDynamicSheet, ledgerSheet]);
}

/**
 * Triggers browser download of the generated admin Excel workbook.
 */
export function downloadAdminExcelReport(input: BuildAdminExcelInput): string {
  const bytes = buildAdminExcelReportBytes(input);
  const blobBytes = new Uint8Array(bytes.byteLength);
  blobBytes.set(bytes);
  const blob = new Blob([blobBytes], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const startStr = fmtDateOnly(input.overview?.window?.start) || new Date().toISOString().slice(0, 10);
  const endStr = fmtDateOnly(input.overview?.window?.end) || new Date().toISOString().slice(0, 10);
  const filename = `Treeo-Admin-Platform-Report-${startStr}-to-${endStr}.xlsx`;
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}
