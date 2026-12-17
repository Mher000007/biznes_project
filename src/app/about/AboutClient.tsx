"use client";
import Link from "next/link";
import styles from "./About.module.scss";
import { useI18n } from "@/i18n";
import { useEffect, useState } from "react";
import { getApiUrl } from "@/lib/utils";
import { ChevronDown, Utensils, Star, MapPin, Search, CalendarCheck, Map, BadgeCheck } from "lucide-react";
const FAQ_DATA = {
  hy: [
    { q: "Ի՞նչ է Treeo-ն և ինչպե՞ս է այն աշխատում:", a: "Treeo-ն միասնական հարթակ է, որը թույլ է տալիս գտնել և ամրագրել սեղաններ ռեստորաններում, սենյակներ հյուրանոցներում և այլ ծառայություններ HoReCa ոլորտում։" },
    { q: "Արդյոք հավելվածն անվճա՞ր է օգտագործողների համար:", a: "Այո, հարթակում որոնումն ու ամրագրումն անվճար են բոլոր օգտատերերի համար:" },
    { q: "Ինչպե՞ս կարող եմ ամրագրել սեղան կամ ծառայություն:", a: "Պարզապես գտեք ձեզ համապատասխան վայրը, ընտրեք ամսաթիվն ու ժամը և սեղմեք «Ամրագրել»: Ամրագրման հաստատումը կստանաք ակնթարթորեն:" },
    { q: "Կարո՞ղ եմ չեղարկել իմ ամրագրումը:", a: "Այո, ամրագրումները կարելի է չեղարկել ձեր անձնական հաշվի «Իմ ամրագրումները» բաժնից՝ նախապես սահմանված ժամկետներում:" },
    { q: "Ինչպե՞ս կարող եմ ավելացնել իմ բիզնեսը Treeo-ում:", a: "Բիզնես գրանցելու համար սեղմեք «Բիզնեսների համար» բաժինը, լրացրեք հայտը և մեր թիմը կկապվի ձեզ հետ՝ ակտիվացման համար:" }
  ],
  en: [
    { q: "What is Treeo and how does it work?", a: "Treeo is a unified platform that allows you to find and book tables in restaurants, rooms in hotels, and other services in the HoReCa sector." },
    { q: "Is the app free for users?", a: "Yes, searching and booking on the platform is completely free for all our users." },
    { q: "How can I book a table or service?", a: "Simply find the place you like, select the date and time, and click 'Book'. You will receive the booking confirmation instantly." },
    { q: "Can I cancel my booking?", a: "Yes, bookings can be cancelled from the 'My Bookings' section in your personal account within the predefined timeframe." },
    { q: "How can I add my business to Treeo?", a: "To register a business, fill out the application on our 'For Businesses' page, and our team will contact you for activation." }
  ],
  ru: [
    { q: "Что такое Treeo и как это работает?", a: "Treeo — это единая платформа, которая позволяет находить и бронировать столики в ресторанах, номера в отелях и другие услуги в сфере HoReCa." },
    { q: "Бесплатно ли приложение для пользователей?", a: "Да, поиск и бронирование на платформе абсолютно бесплатны для всех наших пользователей." },
    { q: "Как я могу забронировать столик или услугу?", a: "Просто найдите подходящее место, выберите дату и время и нажмите «Забронировать». Вы получите подтверждение бронирования мгновенно." },
    { q: "Могу ли я отменить свое бронирование?", a: "Да, бронирования можно отменить в разделе «Мои бронирования» вашего личного кабинета в заранее установленные сроки." },
    { q: "Как я могу добавить свой бизнес в Treeo?", a: "Чтобы зарегистрировать бизнес, заполните заявку на странице «Для бизнеса», и наша команда свяжется с вами для активации." }
  ]
};

const REAL_DEFAULT_CARDS = [
  { title: "Semoi Mot", rating: 5.0, location: "Yerevan", color: "linear-gradient(135deg, #FF6B6B, #FF8E53)" },
  { title: "Picante", rating: 5.0, location: "Yerevan", color: "linear-gradient(135deg, #4D96FF, #6BCB77)" },
  { title: "yasaman", rating: 4.8, location: "Yerevan", color: "linear-gradient(135deg, #9D4EDD, #C77DFF)" },
  { title: "Dav`s steak house", rating: 4.9, location: "Yerevan", color: "linear-gradient(135deg, #FF9F1C, #FFBF69)" },
];

function formatBusinessCount(count: number): string {
  if (count < 100) return String(count);
  const floor = Math.floor(count / 100) * 100;
  return `${floor}+`;
}

export default function AboutClient() {
  const { t, locale } = useI18n();
  const [businessCount, setBusinessCount] = useState<string>("...");
  const [storyCards, setStoryCards] = useState<any[]>(REAL_DEFAULT_CARDS);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(null);

  const toggleFaq = (index: number) => {
    setOpenFaqIndex(prev => prev === index ? null : index);
  };
  
  const faqs = FAQ_DATA[locale as keyof typeof FAQ_DATA] || FAQ_DATA.hy;

  useEffect(() => {
    const fetchCountAndCards = async () => {
      try {
        const res = await fetch(`${getApiUrl()}/businesses?limit=4&sort=-rating`);
        if (!res.ok) throw new Error("failed");
        const json = await res.json();
        const total: number = json?.pagination?.total_count ?? json?.data?.length ?? 0;
        setBusinessCount(formatBusinessCount(total));
        if (json?.data && Array.isArray(json.data) && json.data.length > 0) {
          const colors = [
            "linear-gradient(135deg, #FF6B6B, #FF8E53)",
            "linear-gradient(135deg, #4D96FF, #6BCB77)",
            "linear-gradient(135deg, #9D4EDD, #C77DFF)",
            "linear-gradient(135deg, #FF9F1C, #FFBF69)",
          ];
          const mapped = json.data.slice(0, 4).map((b: any, idx: number) => ({
            title: b.name,
            rating: b.rating || b.ratingAvg || 5.0,
            location: b.city || "Yerevan",
            color: colors[idx % colors.length],
          }));
          setStoryCards(mapped);
        }
      } catch {
        setBusinessCount("10+");
      }
    };
    fetchCountAndCards();
  }, []);

  const STATS = [
    { value: businessCount, label: t.about.stats.businesses },
    { value: "HoReCa", label: t.about.stats.sector },
    { value: "24/7", label: t.about.stats.availability },
  ];


  return (
    <div className={styles.aboutPage}>
      {/* ── Stats strip ───────────────────────────────────────────── */}
      <div className={styles.statsStrip}>
        {STATS.map((s) => (
          <div key={s.label} className={styles.statItem}>
            <span className={styles.statValue}>{s.value}</span>
            <span className={styles.statLabel}>{s.label}</span>
          </div>
        ))}
      </div>

      {/* ── Story ─────────────────────────────────────────────────── */}
      <section className={styles.section}>
        <div className={styles.storyGrid}>
          <div>
            <p className={styles.storyLabel}>{t.about.story.label}</p>
            <h2 className={styles.storyTitle} style={{ whiteSpace: "pre-line" }}>
              {t.about.story.title}
            </h2>
            <p className={styles.storyText}>
              {t.about.story.p1.replace('**', '').replace('**', '')}
            </p>
            <p className={styles.storyText}>{t.about.story.p2}</p>
            <p className={styles.storyText}>{t.about.story.p3}</p>
          </div>

          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2 rounded-2xl overflow-hidden border border-[hsl(var(--border))] aspect-[16/10] bg-[hsl(var(--card))]">
                <img
                  src="/images/editorial/courtyard-dining.jpg"
                  alt="Treeo Courtyard Dining"
                  className="w-full h-full object-cover transition-transform duration-700 ease-out hover:scale-[1.025]"
                />
              </div>
              <div className="rounded-2xl overflow-hidden border border-[hsl(var(--border))] aspect-[16/10] bg-[hsl(var(--card))]">
                <img
                  src="/images/editorial/artisan-coffee.jpg"
                  alt="Treeo Specialty Cafe"
                  className="w-full h-full object-cover transition-transform duration-700 ease-out hover:scale-[1.025]"
                />
              </div>
              <div className="rounded-2xl overflow-hidden border border-[hsl(var(--border))] aspect-[16/10] bg-[hsl(var(--card))]">
                <img
                  src="/images/editorial/evening-hospitality.jpg"
                  alt="Treeo Evening Hospitality"
                  className="w-full h-full object-cover transition-transform duration-700 ease-out hover:scale-[1.025]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {storyCards.slice(0, 4).map((c) => (
                <div
                  key={c.title}
                  className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))]"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Utensils className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" strokeWidth={1.5} />
                    <span className="text-xs font-medium text-[hsl(var(--foreground))] truncate">{c.title}</span>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] text-[hsl(var(--muted-foreground))] shrink-0">
                    <Star className="w-3 h-3 text-amber-500 fill-amber-500" strokeWidth={1.5} />
                    {c.rating}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <div className={styles.divider} />

      {/* ── User features ─────────────────────────────────────────── */}
      <section className={styles.section}>
        <div className={styles.sectionHeader}>
          <span className={styles.sectionChip}>{t.about.userFeatures.chip}</span>
          <h2 className={styles.sectionTitle}>{t.about.userFeatures.title}</h2>
          <p className={styles.sectionSub}>
            {t.about.userFeatures.sub}
          </p>
        </div>

        <div className={styles.featuresGrid}>
          {t.about.userFeatures.items.map((f, i) => {
            const icons = [
              <Search size={18} strokeWidth={1.5} key="s" />,
              <CalendarCheck size={18} strokeWidth={1.5} key="c" />,
              <Utensils size={18} strokeWidth={1.5} key="u" />,
              <Map size={18} strokeWidth={1.5} key="m" />,
              <Star size={18} strokeWidth={1.5} key="st" />,
              <BadgeCheck size={18} strokeWidth={1.5} key="b" />
            ];

            return (
              <div key={f.title} className={styles.featureCard}>
                <div className={styles.featureIconWrap}>
                  <div className={styles.featureIcon}>{icons[i]}</div>
                </div>
                <h3 className={styles.featureTitle}>{f.title}</h3>
                <p className={styles.featureDesc}>{f.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      <div className={styles.divider} />

      {/* ── FAQ ─────────────────────────────────────── */}
      <section id="faq" className={styles.sectionNarrow}>
        <div className={styles.sectionHeader}>
          <span className={styles.sectionChip}>FAQ</span>
          <h2 className={styles.sectionTitle}>
            {locale === "hy" ? "Հաճախ տրվող հարցեր" : locale === "ru" ? "Часто задаваемые вопросы" : "Frequently Asked Questions"}
          </h2>
          <p className={styles.sectionSub}>
            {locale === "hy" ? "Գտեք ձեր հարցերի պատասխանները մեր հարթակի վերաբերյալ։" : locale === "ru" ? "Найдите ответы на свои вопросы о нашей платформе." : "Find answers to your questions about our platform."}
          </p>
        </div>

        <div className={styles.faqWrap}>
          <div className={styles.faqList}>
            {faqs.map((faq, i) => (
              <div key={i} className={styles.faqItem}>
                <button 
                  className={styles.faqQuestion} 
                  onClick={() => toggleFaq(i)}
                  aria-expanded={openFaqIndex === i}
                >
                  <span>{faq.q}</span>
                  <ChevronDown className={`${styles.faqIcon} ${openFaqIndex === i ? styles.open : ""}`} />
                </button>
                <div className={`${styles.faqAnswerWrap} ${openFaqIndex === i ? styles.open : ""}`}>
                  <div className={styles.faqAnswerInner}>
                    <p className={styles.faqAnswer}>{faq.a}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

    </div>
  );
}
