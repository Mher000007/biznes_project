"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  CalendarCheck,
  CheckCircle2,
  ChevronDown,
  Coins,
  LayoutDashboard,
  MapPin,
  Megaphone,
  QrCode,
  ShieldCheck,
  TrendingUp,
  Utensils,
} from "lucide-react";
import { useI18n } from "@/i18n";
import { useAuth } from "@/context/AuthContext";
import { getApiUrl } from "@/lib/utils";

type LocaleKey = "hy" | "en" | "ru";

interface PartnerFeature {
  title: string;
  desc: string;
}

interface PartnerStep {
  num: string;
  title: string;
  desc: string;
}

interface PartnerFaq {
  q: string;
  a: string;
}

interface PartnersCopy {
  badge: string;
  heroTitleStart: string;
  heroTitleAccent: string;
  heroSub: string;
  registerCta: string;
  learnMoreCta: string;
  alreadyAccount: string;
  signInLink: string;
  dashboardLink: string;
  trustPoints: string[];
  previewHeader: string;
  previewVerifiedLabel: string;
  previewVenueLabel: string;
  previewHighlights: Array<{ label: string; value: string }>;
  storyChip: string;
  storyTitle: string;
  storyParagraphs: string[];
  metrics: Array<{ label: string; value: string }>;
  featuresChip: string;
  featuresTitle: string;
  featuresSub: string;
  features: PartnerFeature[];
  stepsChip: string;
  stepsTitle: string;
  stepsSub: string;
  steps: PartnerStep[];
  faqChip: string;
  faqTitle: string;
  faqs: PartnerFaq[];
  bottomTitle: string;
  bottomSub: string;
}

const COPY: Record<LocaleKey, PartnersCopy> = {
  hy: {
    badge: "Treeo Գործընկերներ • HoReCa Հարթակ",
    heroTitleStart: "Ներկայացրեք Ձեր բիզնեսը ",
    heroTitleAccent: "ամբողջ Հայաստանի հյուրերին",
    heroSub:
      "Treeo-ն Հայաստանի մասնագիտացված HoReCa հարթակն է, որտեղ ռեստորանները, սրճարանները, լաունջներն ու հյուրանոցները հանդիպում են իրենց հաջորդ հաճախորդներին՝ մեկ հանգիստ ու հարմար համակարգում։",
    registerCta: "Գրանցվել",
    learnMoreCta: "Մեր պատմությունը",
    alreadyAccount: "Արդեն ունե՞ք բիզնես հաշիվ",
    signInLink: "Մուտք գործել",
    dashboardLink: "Անցնել վահանակ",
    trustPoints: [
      "Առանց պարտադիր ամսական փաթեթների",
      "Քարտեզի ոսկե հաստատված նշան",
      "Ամրագրումներ, մենյու և եկամուտների վերահսկում",
    ],
    previewHeader: "Բիզնես էջ և Վահանակ",
    previewVerifiedLabel: "Հաստատված գործընկեր",
    previewVenueLabel: "Երևան և մարզեր • Հաստատված քարտեզ",
    previewHighlights: [
      { label: "Թվային Մենյու", value: "Ուտեստներ, սեթեր, հատուկ առաջարկներ" },
      { label: "Ամրագրումներ", value: "Ակնթարթային հայտեր 24/7 և QR սկաներ" },
      { label: "Ֆինանսական շարժ", value: "Օրական/ամսական եկամուտ և Excel" },
    ],
    storyChip: "Մեր բիզնեսի մասին",
    storyTitle: "Ինչու ստեղծեցինք Treeo-ն Հայաստանի բիզնեսների համար",
    storyParagraphs: [
      "Հյուրանոցային, ռեստորանային և սպասարկման ոլորտի բիզնեսները հաճախ կորցնում են հաճախորդների՝ տարբեր սոցցանցերում ցրված էջերի, հնացած PDF մենյուների և չկարգավորված ամրագրումների պատճառով։",
      "Մենք ստեղծեցինք Treeo-ն՝ միավորելու հյուրերի որոնումը, ինտերակտիվ քարտեզը, կենդանի թվային մենյուները, հատուկ առաջարկներն ու առցանց ամրագրումները մեկ վստահելի հարթակում։",
      "Այստեղ յուրաքանչյուր ստուգված հաստատություն ստանում է լիարժեք կառավարման վահանակ՝ իր սրահի, մասնաճյուղերի, մենյուի, առաջխաղացման և հաճախորդների լոյալության ամբողջական վերահսկմամբ։",
    ],
    metrics: [
      { value: "HoReCa", label: "Թիրախային լսարան" },
      { value: "24/7", label: "Օնլայն ամրագրումներ" },
      { value: "0 ֏", label: "Պարտադիր բաժանորդագրություն" },
    ],
    featuresChip: "Հնարավորություններ",
    featuresTitle: "Ամեն ինչ Ձեր հաստատության աճի համար",
    featuresSub:
      "Գրանցումից անմիջապես հետո ստանում եք ժամանակակից գործիքակազմ՝ առանց ավելորդ տեխնիկական բարդությունների։",
    features: [
      {
        title: "Ոսկե նշան քարտեզում և պրոֆիլ",
        desc: "Կապվեք քարտեզի ճշգրիտ կետին, ներկայացրեք սրահի նկարները, աշխատանքային ժամերն ու բոլոր մասնաճյուղերը։",
      },
      {
        title: "Թվային մենյու և առաջարկներ",
        desc: "Ավելացրեք ուտեստներ և սեթեր՝ ըստ կատեգորիայի, քաշի/գրամի և զեղչված գների՝ անմիջապես Մենյուներ բաժնում։",
      },
      {
        title: "Ամրագրումներ և QR հաստատում",
        desc: "Ընդունեք հաճախորդների ամրագրումները կայքից, կառավարեք կարգավիճակները և ստուգեք այցերը QR սկաներով։",
      },
      {
        title: "Ճկուն գովազդ և վիճակագրություն",
        desc: "Ակտիվացրեք առաջխաղացում գլխավոր էջում, Discover-ում կամ Մենյուներում և հետևեք դիտումներին ու սեղմումներին։",
      },
      {
        title: "Եկամուտների շարժ և Excel",
        desc: "Դիտեք պատվերների ծավալը, զտեք ըստ ամսաթվերի և ներբեռնեք պատրաստի Excel հաշվետվություններ մեկ սեղմումով։",
      },
      {
        title: "Հաճախակի հյուրեր և Treeo Coins",
        desc: "Տեսեք Ձեր ամենահավատարիմ և խոշոր հաճախորդներին և խրախուսեք նրանց բոնուսային միավորներով։",
      },
    ],
    stepsChip: "Համագործակցության սկիզբը",
    stepsTitle: "Ինչպես է կատարվում գրանցումը",
    stepsSub: "Գործընթացը տևում է մի քանի րոպե և անցնում է 3 թափանցիկ փուլով։",
    steps: [
      {
        num: "01",
        title: "Լրացրեք բիզնեսի տվյալները",
        desc: "Ընտրեք Ձեր հաստատությունը քարտեզի արագ որոնմամբ կամ ավելացրեք նոր պրոֆիլ՝ հիմնական տվյալներով։",
      },
      {
        num: "02",
        title: "Անվտանգության հաստատում",
        desc: "Հաստատեք կոնտակտային հեռախոսահամարը SMS կոդով և էլ. հասցեն՝ պաշտպանված մուտքի համար։",
      },
      {
        num: "03",
        title: "Ակտիվացում հարթակում",
        desc: "Մեր թիմը կստուգի հայտը, կկապի քարտեզին և կբացի Ձեր լիարժեք բիզնես վահանակը։",
      },
    ],
    faqChip: "Հաճախ տրվող հարցեր",
    faqTitle: "Հարցեր գործընկերների կողմից",
    faqs: [
      {
        q: "Գոյություն ունե՞ն արդյոք ամսական պարտադիր փաթեթներ կամ վճարովի բաժանորդագրություններ։",
        a: "Ոչ։ Մեր կայքում պարտադիր փաթեթներ չկան․ գրանցվելուց և հաստատվելուց հետո Դուք լիարժեք օգտվում եք բիզնես պրոֆիլից, թվային մենյուից, ամրագրումներից և վահանակից։",
      },
      {
        q: "Ո՞ր բիզնեսները կարող են գրանցվել Treeo-ում։",
        a: "Հարթակը նախատեսված է HoReCa ոլորտի բոլոր հաստատությունների համար՝ ռեստորաններ, սրճարաններ, բարեր, լաունջներ, արագ սննդի կետեր, հացաբուլկեղենի ու հրուշակեղենի սրահներ և հյուրանոցներ։",
      },
      {
        q: "Կարո՞ղ եմ կառավարել մի քանի մասնաճյուղ մեկ հաշվից։",
        a: "Այո, բիզնես վահանակի «Իմ մասնաճյուղերը» բաժնում կարող եք ավելացնել և քարտեզին կապել ձեր բոլոր մասնաճյուղերը՝ առանձին հասցեներով և հեռախոսահամարներով։",
      },
      {
        q: "Ինչպե՞ս են հաճախորդները գտնում մեր էջը։",
        a: "Գրանցումից և հաստատումից հետո Ձեր բիզնեսը հայտնվում է Discover ցուցակում, ինտերակտիվ քարտեզի վրա՝ ոսկե հաստատված պինով, որոնման արդյունքներում և Մենյուներ բաժնում։",
      },
    ],
    bottomTitle: "Պատրա՞ստ եք ընդլայնել Ձեր հաճախորդների հոսքը",
    bottomSub:
      "Գրանցեք Ձեր բիզնեսը Treeo-ում հենց հիմա և ստացեք ժամանակակից ներկայացում Հայաստանի թվային HoReCa քարտեզի վրա։",
  },
  en: {
    badge: "Treeo Partners • HoReCa Platform",
    heroTitleStart: "Present your venue to guests ",
    heroTitleAccent: "across Armenia",
    heroSub:
      "Treeo is Armenia's dedicated HoReCa platform bringing restaurants, cafes, lounges, and hotels together with real guests searching, browsing menus, and booking online.",
    registerCta: "Register",
    learnMoreCta: "Our Story",
    alreadyAccount: "Already have a business account?",
    signInLink: "Sign In",
    dashboardLink: "Go to Dashboard",
    trustPoints: [
      "No mandatory subscription tiers",
      "Verified golden map pin & profile",
      "Online bookings, digital menus & analytics",
    ],
    previewHeader: "Business Profile & Console",
    previewVerifiedLabel: "Verified Partner",
    previewVenueLabel: "Yerevan & Regions • Verified Map Pin",
    previewHighlights: [
      { label: "Digital Menu", value: "Dishes, sets, categories & special prices" },
      { label: "Table Bookings", value: "24/7 online requests & QR verification" },
      { label: "Cashflow Insights", value: "Revenue tracking & Excel reports" },
    ],
    storyChip: "About Our Platform",
    storyTitle: "Why we built Treeo for hospitality businesses",
    storyParagraphs: [
      "Restaurants, cafes, and hotels often lose customers between scattered social pages, outdated PDF menus, and missed direct messages.",
      "We built Treeo to unite discovery, interactive maps, structured digital menus, special offers, and online reservations in one reliable destination.",
      "Every verified business gets a dedicated dashboard with complete control over its brand presentation, branches, promotions, customer loyalty, and cashflow analytics.",
    ],
    metrics: [
      { value: "HoReCa", label: "Focused Audience" },
      { value: "24/7", label: "Online Reservations" },
      { value: "0 AMD", label: "Mandatory Subscriptions" },
    ],
    featuresChip: "Platform Capabilities",
    featuresTitle: "Built to help your venue grow",
    featuresSub:
      "Start with a complete set of practical tools right after approval — with zero unnecessary complexity.",
    features: [
      {
        title: "Golden Map Pin & Verified Profile",
        desc: "Link your venue on the interactive map, showcase interior gallery photos, hours, and all branch locations.",
      },
      {
        title: "Digital Menus & Special Offers",
        desc: "Publish categorized dishes and sets with weights, photos, and discounts directly in the Menus hub.",
      },
      {
        title: "24/7 Bookings & QR Check-in",
        desc: "Receive reservation requests online, manage statuses cleanly, and verify visits with the built-in QR scanner.",
      },
      {
        title: "Flexible Ads & Real CTR Stats",
        desc: "Promote your venue or dishes on the homepage, Discover, or Menus and monitor live impressions and clicks.",
      },
      {
        title: "Revenue Tracking & Excel Export",
        desc: "Monitor booking volume and net income by custom date ranges and download clean formatted Excel reports.",
      },
      {
        title: "Loyal Guests & Treeo Coins",
        desc: "Identify your frequent and top-spending guests and reward them directly with Treeo Coins.",
      },
    ],
    stepsChip: "Getting Started",
    stepsTitle: "How partner onboarding works",
    stepsSub: "Complete registration in a few minutes across 3 transparent steps.",
    steps: [
      {
        num: "01",
        title: "Find or enter your venue",
        desc: "Use quick HoReCa search to auto-fill map coordinates or enter your business profile details.",
      },
      {
        num: "02",
        title: "Verify phone & email",
        desc: "Confirm your phone number via SMS code and verify your contact email to protect ownership.",
      },
      {
        num: "03",
        title: "Approval & launch",
        desc: "Our team reviews your submission, activates your verified pin, and unlocks your partner dashboard.",
      },
    ],
    faqChip: "FAQ",
    faqTitle: "Partner questions answered",
    faqs: [
      {
        q: "Are there mandatory monthly subscription plans?",
        a: "No. Treeo does not force subscription tiers — once verified, your business gets full access to your profile, digital menus, reservations, and dashboard analytics.",
      },
      {
        q: "Which businesses can join Treeo?",
        a: "Treeo is designed for all HoReCa businesses across Armenia: restaurants, cafes, bars, lounges, bakeries, pastry shops, and hotels.",
      },
      {
        q: "Can I manage multiple branches from one account?",
        a: "Yes. You can add and link multiple branches with individual addresses, contacts, and map coordinates inside your dashboard.",
      },
      {
        q: "How do guests discover our business?",
        a: "Verified venues appear in Discover, search suggestions, interactive map view with a golden verified pin, and the dedicated Menus showcase.",
      },
    ],
    bottomTitle: "Ready to welcome more guests?",
    bottomSub:
      "Register your business on Treeo today and give customers an effortless way to discover your menu and book with you.",
  },
  ru: {
    badge: "Партнёрам Treeo • HoReCa Платформа",
    heroTitleStart: "Представьте свой бизнес ",
    heroTitleAccent: "гостям по всей Армении",
    heroSub:
      "Treeo — специализированная HoReCa-платформа Армении, объединяющая рестораны, кафе, лаунжи и отели с гостями, которые ищут, изучают меню и бронируют онлайн.",
    registerCta: "Зарегистрироваться",
    learnMoreCta: "О платформе",
    alreadyAccount: "Уже есть бизнес-аккаунт?",
    signInLink: "Войти",
    dashboardLink: "Перейти в панель",
    trustPoints: [
      "Без обязательных ежемесячных подписок",
      "Золотой подтверждённый пин на карте",
      "Бронирования, цифровое меню и аналитика доходов",
    ],
    previewHeader: "Профиль и Панель Управления",
    previewVerifiedLabel: "Проверенный партнёр",
    previewVenueLabel: "Ереван и регионы • Точка на карте",
    previewHighlights: [
      { label: "Цифровое меню", value: "Блюда, сеты, категории и спеццены" },
      { label: "Онлайн-брони", value: "Заявки 24/7 и проверка по QR-коду" },
      { label: "Аналитика доходов", value: "Динамика выручки и экспорт в Excel" },
    ],
    storyChip: "О нашей платформе",
    storyTitle: "Почему мы создали Treeo для бизнеса в сфере гостеприимства",
    storyParagraphs: [
      "Рестораны, кафе и отели часто теряют гостей из-за разрозненных соцсетей, устаревших PDF-меню и пропущенных заявок в переписках.",
      "Мы создали Treeo, чтобы объединить поиск заведений, интерактивную карту, живое цифровое меню, спецпредложения и онлайн-бронирование в одном удобном сервисе.",
      "Каждое проверенное заведение получает функциональную панель управления брендом, филиалами, меню, рекламой, лояльностью гостей и финансовыми показателями.",
    ],
    metrics: [
      { value: "HoReCa", label: "Целевая аудитория" },
      { value: "24/7", label: "Онлайн-бронирования" },
      { value: "0 ֏", label: "Обязательных тарифов" },
    ],
    featuresChip: "Возможности",
    featuresTitle: "Инструменты для роста вашего заведения",
    featuresSub:
      "Сразу после подтверждения вы получаете полный набор возможностей без лишних технических сложностей.",
    features: [
      {
        title: "Профиль и золотой пин на карте",
        desc: "Привяжите заведение к карте, добавьте фото зала, график работы и все свои филиалы.",
      },
      {
        title: "Цифровое меню и спецпредложения",
        desc: "Публикуйте блюда и сеты с категориями, весом и скидками прямо в разделе Меню.",
      },
      {
        title: "Бронирования и QR-сканер",
        desc: "Принимайте онлайн-бронирования столиков и подтверждайте визиты встроенным QR-сканером.",
      },
      {
        title: "Гибкая реклама и CTR-статистика",
        desc: "Продвигайте заведение на главной, в Discover или Меню и отслеживайте показы и клики.",
      },
      {
        title: "Движение доходов и отчёты Excel",
        desc: "Контролируйте оборот и доход за выбранный период и выгружайте оформленные Excel-отчёты.",
      },
      {
        title: "Постоянные гости и Treeo Coins",
        desc: "Отслеживайте частых и крупных клиентов и поощряйте их бонусными баллами на баланс.",
      },
    ],
    stepsChip: "Как начать",
    stepsTitle: "Регистрация за 3 простых шага",
    stepsSub: "Подключение занимает всего несколько минут и проходит понятную модерацию.",
    steps: [
      {
        num: "01",
        title: "Данные вашего заведения",
        desc: "Найдите место через быстрый поиск HoReCa на карте или введите данные вручную.",
      },
      {
        num: "02",
        title: "Подтверждение контактов",
        desc: "Подтвердите телефон через SMS-код и электронную почту для защиты аккаунта.",
      },
      {
        num: "03",
        title: "Активация и запуск",
        desc: "Наша команда проверит заявку, активирует страницу и откроет бизнес-панель.",
      },
    ],
    faqChip: "FAQ",
    faqTitle: "Частые вопросы партнёров",
    faqs: [
      {
        q: "Есть ли обязательные платные тарифы или подписки?",
        a: "Нет. На Treeo нет обязательных подписок: после проверки вы получаете полный доступ к профилю, цифровому меню, бронированиям и панели управления.",
      },
      {
        q: "Какие заведения могут зарегистрироваться на Treeo?",
        a: "Платформа открыта для всей сферы HoReCa: рестораны, кафе, бары, лаунжи, кофейни, кондитерские и отели.",
      },
      {
        q: "Можно ли управлять несколькими филиалами из одного аккаунта?",
        a: "Да, в панели управления предусмотрен раздел филиалов, где каждый адрес привязывается к карте.",
      },
      {
        q: "Как гости находят наше заведение?",
        a: "После активации ваш бизнес отображается в Discover, поиске, разделе Меню и на карте с золотым знаком проверенного партнёра.",
      },
    ],
    bottomTitle: "Готовы привлекать больше гостей?",
    bottomSub:
      "Зарегистрируйте свой бизнес на Treeo прямо сейчас и откройте удобную витрину для гостей.",
  },
};

const FEATURE_ICONS = [
  MapPin,
  Utensils,
  QrCode,
  Megaphone,
  TrendingUp,
  Coins,
];

/**
 * Editorial partner landing page featuring Treeo's warm natural hospitality photography,
 * platform story, capabilities, and calls to action leading into `/register`.
 */
export default function PartnersClient() {
  const { locale } = useI18n();
  const { currentUser } = useAuth();
  const lang: LocaleKey = locale === "en" || locale === "ru" ? locale : "hy";
  const copy = COPY[lang];

  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [liveCount, setLiveCount] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`${getApiUrl()}/businesses?limit=1`)
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active) return;
        const total = Number(json?.pagination?.total_count ?? 0);
        if (Number.isFinite(total) && total > 0) {
          setLiveCount(total);
        }
      })
      .catch(() => { });
    return () => {
      active = false;
    };
  }, []);

  const isBusinessOwner =
    Boolean(currentUser) &&
    (currentUser?.role === "business_owner" || currentUser?.accountType === "business");

  return (
    <div className="min-h-screen pt-24 pb-28 bg-[hsl(var(--background))] text-[hsl(var(--foreground))] overflow-x-hidden">
      {/* ── HERO SECTION ── */}
      <section className="mx-auto max-w-6xl px-5 sm:px-8 pt-8 sm:pt-14 pb-20 lg:pb-28">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-14 items-center">
          <div className="lg:col-span-6 space-y-7">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-[hsl(var(--border))] bg-[hsl(var(--card))] text-[hsl(var(--muted-foreground))] text-xs font-medium tracking-wide">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400" />
              <span>{copy.badge}</span>
            </div>

            <h1 className="text-3xl sm:text-5xl font-semibold tracking-tight leading-[1.12] text-[hsl(var(--foreground))]">
              {copy.heroTitleStart}
              <span className="text-emerald-700 dark:text-emerald-400">
                {copy.heroTitleAccent}
              </span>
            </h1>

            <p className="text-sm sm:text-base lg:text-lg text-[hsl(var(--muted-foreground))] leading-relaxed max-w-xl">
              {copy.heroSub}
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-1">
              <Link
                href="/register"
                className="inline-flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-full bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white font-semibold text-sm transition-all duration-500 hover:-translate-y-0.5 shadow-sm"
              >
                <span>{copy.registerCta}</span>
                <ArrowRight className="w-4 h-4 shrink-0" strokeWidth={1.5} />
              </Link>

              <a
                href="#story"
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-full border border-[hsl(var(--border))] bg-[hsl(var(--card))] hover:bg-[hsl(var(--muted))]/60 text-[hsl(var(--foreground))] font-medium text-sm transition-all duration-500"
              >
                <span>{copy.learnMoreCta}</span>
              </a>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2.5 pt-2 text-xs sm:text-sm text-[hsl(var(--muted-foreground))]">
              {copy.trustPoints.map((pt) => (
                <div key={pt} className="inline-flex items-center gap-2">
                  <CheckCircle2
                    className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0"
                    strokeWidth={1.5}
                  />
                  <span>{pt}</span>
                </div>
              ))}
            </div>

            <div className="pt-1 text-xs sm:text-sm text-[hsl(var(--muted-foreground))]">
              <span>{copy.alreadyAccount} </span>
              <Link
                href={isBusinessOwner ? "/dashboard" : "/signin"}
                className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline underline-offset-4"
              >
                {isBusinessOwner ? copy.dashboardLink : copy.signInLink}
              </Link>
            </div>
          </div>

          {/* Right Editorial Photography + Calm Hairline Preview Card */}
          <div className="lg:col-span-6">
            <div className="rounded-3xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] shadow-sm overflow-hidden">
              <div className="relative aspect-[16/10] overflow-hidden bg-[hsl(var(--muted))]">
                <img
                  src="/images/editorial/evening-hospitality.jpg"
                  alt={copy.previewHeader}
                  className="w-full h-full object-cover transition-transform duration-700 ease-out hover:scale-[1.025]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent pointer-events-none" />
                <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between gap-3">
                  <div className="min-w-0 text-white">
                    <p className="text-sm font-semibold truncate">{copy.previewHeader}</p>
                    <p className="text-[11px] text-white/80 truncate">{copy.previewVenueLabel}</p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/45 backdrop-blur-md border border-white/15 text-amber-200 text-[11px] font-medium shrink-0">
                    <ShieldCheck className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span>{copy.previewVerifiedLabel}</span>
                  </span>
                </div>
              </div>

              <div className="p-5 sm:p-6 space-y-3">
                {copy.previewHighlights.map((item, idx) => {
                  const Icon = idx === 0 ? Utensils : idx === 1 ? CalendarCheck : LayoutDashboard;
                  return (
                    <div
                      key={item.label}
                      className="flex items-start gap-3.5 p-3 rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--background))]/60 transition-colors duration-400"
                    >
                      <div className="w-9 h-9 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4" strokeWidth={1.5} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[hsl(var(--foreground))]">
                          {item.label}
                        </p>
                        <p className="text-xs text-[hsl(var(--muted-foreground))] mt-0.5 leading-relaxed">
                          {item.value}
                        </p>
                      </div>
                    </div>
                  );
                })}

                <div className="pt-2 flex items-center justify-between gap-3 text-xs border-t border-[hsl(var(--border))]">
                  <span className="text-[hsl(var(--muted-foreground))]">
                    {liveCount
                      ? lang === "hy"
                        ? `${liveCount}+ ստուգված վայրեր հարթակում`
                        : lang === "ru"
                          ? `${liveCount}+ заведений на платформе`
                          : `${liveCount}+ active venues listed`
                      : "Treeo Business Network"}
                  </span>
                  <Link
                    href="/register"
                    className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400 hover:underline underline-offset-4 shrink-0"
                  >
                    <span>{copy.registerCta}</span>
                    <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── STORY SECTION + NATURAL EDITORIAL PHOTOGRAPHY ── */}
      <section
        id="story"
        className="mx-auto max-w-6xl px-5 sm:px-8 py-16 lg:py-24 scroll-mt-24 border-t border-[hsl(var(--border))]"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          <div className="lg:col-span-6 space-y-5">
            <span className="inline-flex items-center px-3 py-1 rounded-full border border-[hsl(var(--border))] bg-[hsl(var(--card))] text-[hsl(var(--muted-foreground))] text-[11px] font-semibold uppercase tracking-wider">
              {copy.storyChip}
            </span>
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight leading-snug">
              {copy.storyTitle}
            </h2>
            <div className="space-y-4 text-sm sm:text-base text-[hsl(var(--muted-foreground))] leading-relaxed">
              {copy.storyParagraphs.map((p, idx) => (
                <p key={idx}>{p}</p>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-3.5 pt-2">
              {copy.metrics.map((m) => (
                <div
                  key={m.label}
                  className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-4"
                >
                  <p className="text-lg sm:text-xl font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {m.value}
                  </p>
                  <p className="text-[11px] text-[hsl(var(--muted-foreground))] mt-1 leading-tight">
                    {m.label}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-[hsl(var(--border))] overflow-hidden bg-[hsl(var(--card))] sm:col-span-2 aspect-[16/9]">
              <img
                src="/images/editorial/courtyard-dining.jpg"
                alt="Treeo Courtyard Restaurant Hospitality"
                className="w-full h-full object-cover transition-transform duration-700 ease-out hover:scale-[1.025]"
              />
            </div>
            <div className="rounded-2xl border border-[hsl(var(--border))] overflow-hidden bg-[hsl(var(--card))] aspect-[16/10]">
              <img
                src="/images/editorial/artisan-coffee.jpg"
                alt="Treeo Specialty Cafe Atmosphere"
                className="w-full h-full object-cover transition-transform duration-700 ease-out hover:scale-[1.025]"
              />
            </div>
            <div className="rounded-2xl border border-[hsl(var(--border))] overflow-hidden bg-[hsl(var(--card))] aspect-[16/10]">
              <img
                src="/images/editorial/evening-hospitality.jpg"
                alt="Treeo Evening Hospitality"
                className="w-full h-full object-cover transition-transform duration-700 ease-out hover:scale-[1.025]"
              />
            </div>
          </div>
        </div>
      </section>

      {/* ── CAPABILITIES GRID ── */}
      <section className="mx-auto max-w-6xl px-5 sm:px-8 py-16 lg:py-24 border-t border-[hsl(var(--border))]">
        <div className="text-center max-w-2xl mx-auto mb-12 space-y-3">
          <span className="inline-flex items-center px-3 py-1 rounded-full border border-[hsl(var(--border))] bg-[hsl(var(--card))] text-[hsl(var(--muted-foreground))] text-[11px] font-semibold uppercase tracking-wider">
            {copy.featuresChip}
          </span>
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight">
            {copy.featuresTitle}
          </h2>
          <p className="text-sm sm:text-base text-[hsl(var(--muted-foreground))]">
            {copy.featuresSub}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {copy.features.map((feat, i) => {
            const Icon = FEATURE_ICONS[i] || Building2;
            return (
              <div
                key={feat.title}
                className="group rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-7 transition-all duration-500 ease-out hover:-translate-y-0.5 hover:border-emerald-700/30 dark:hover:border-emerald-500/30"
              >
                <div className="w-10 h-10 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] text-emerald-700 dark:text-emerald-400 flex items-center justify-center mb-5 transition-colors duration-400">
                  <Icon className="w-4 h-4" strokeWidth={1.5} />
                </div>
                <h3 className="text-base font-semibold text-[hsl(var(--foreground))] mb-2">
                  {feat.title}
                </h3>
                <p className="text-xs sm:text-sm text-[hsl(var(--muted-foreground))] leading-relaxed">
                  {feat.desc}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* ── HOW IT WORKS / 3 STEPS ── */}
      <section
        id="how-it-works"
        className="mx-auto max-w-6xl px-5 sm:px-8 py-16 lg:py-24 scroll-mt-24 border-t border-[hsl(var(--border))]"
      >
        <div className="text-center max-w-2xl mx-auto mb-12 space-y-3">
          <span className="inline-flex items-center px-3 py-1 rounded-full border border-[hsl(var(--border))] bg-[hsl(var(--card))] text-[hsl(var(--muted-foreground))] text-[11px] font-semibold uppercase tracking-wider">
            {copy.stepsChip}
          </span>
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight">
            {copy.stepsTitle}
          </h2>
          <p className="text-sm sm:text-base text-[hsl(var(--muted-foreground))]">
            {copy.stepsSub}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {copy.steps.map((step) => (
            <div
              key={step.num}
              className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-7 space-y-3.5"
            >
              <span className="inline-flex items-center justify-center w-9 h-9 rounded-full border border-[hsl(var(--border))] bg-[hsl(var(--background))] text-emerald-700 dark:text-emerald-400 font-semibold text-xs tabular-nums">
                {step.num}
              </span>
              <h3 className="text-base font-semibold text-[hsl(var(--foreground))]">
                {step.title}
              </h3>
              <p className="text-xs sm:text-sm text-[hsl(var(--muted-foreground))] leading-relaxed">
                {step.desc}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-10 flex justify-center">
          <Link
            href="/register"
            className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-full bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white font-semibold text-sm transition-all duration-500 hover:-translate-y-0.5 shadow-sm"
          >
            <span>{copy.registerCta}</span>
            <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
          </Link>
        </div>
      </section>

      {/* ── PARTNER FAQ ── */}
      <section className="mx-auto max-w-4xl px-5 sm:px-8 py-14 lg:py-20 border-t border-[hsl(var(--border))]">
        <div className="text-center mb-10 space-y-2.5">
          <span className="inline-flex items-center px-3 py-1 rounded-full border border-[hsl(var(--border))] bg-[hsl(var(--card))] text-[hsl(var(--muted-foreground))] text-[11px] font-semibold uppercase tracking-wider">
            {copy.faqChip}
          </span>
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight">
            {copy.faqTitle}
          </h2>
        </div>

        <div className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] divide-y divide-[hsl(var(--border))]">
          {copy.faqs.map((faq, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={idx}>
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="w-full px-6 py-5 flex items-center justify-between gap-4 text-left font-semibold text-sm sm:text-base text-[hsl(var(--foreground))] hover:bg-[hsl(var(--muted))]/35 transition-colors duration-400 cursor-pointer"
                >
                  <span>{faq.q}</span>
                  <ChevronDown
                    strokeWidth={1.5}
                    className={`w-4 h-4 shrink-0 text-[hsl(var(--muted-foreground))] transition-transform duration-400 ${
                      isOpen ? "rotate-180 text-emerald-700 dark:text-emerald-400" : ""
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-6 pb-5 pt-1 text-xs sm:text-sm text-[hsl(var(--muted-foreground))] leading-relaxed">
                    {faq.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* ── FINAL CONVERSION CTA BANNER ── */}
      <section className="mx-auto max-w-6xl px-5 sm:px-8 pt-6">
        <div className="relative overflow-hidden rounded-3xl bg-[#131816] text-white border border-white/10 p-8 sm:p-12 lg:p-14">
          <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-8">
            <div className="space-y-3 max-w-2xl">
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
                {copy.bottomTitle}
              </h2>
              <p className="text-xs sm:text-sm lg:text-base text-slate-300 leading-relaxed">
                {copy.bottomSub}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3.5 shrink-0">
              <Link
                href="/register"
                className="inline-flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-full bg-emerald-700 hover:bg-emerald-600 text-white font-semibold text-sm transition-all duration-500 hover:-translate-y-0.5"
              >
                <span>{copy.registerCta}</span>
                <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
              </Link>
              <Link
                href={isBusinessOwner ? "/dashboard" : "/signin"}
                className="inline-flex items-center justify-center px-6 py-3.5 rounded-full border border-white/15 bg-white/[0.06] hover:bg-white/[0.12] text-white font-medium text-sm transition-colors duration-400"
              >
                {isBusinessOwner ? copy.dashboardLink : copy.signInLink}
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
