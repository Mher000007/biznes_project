import type { Metadata } from "next";
import PartnersClient from "./PartnersClient";
import { getLocale } from "@/i18n/server";

const PARTNER_META = {
  hy: {
    title: "Գործընկերներ — Գրանցեք Ձեր բիզնեսը Treeo-ում",
    description:
      "Ծանոթացեք Treeo հարթակի հնարավորություններին ռեստորանների, սրճարանների և հյուրանոցների համար և գրանցեք Ձեր բիզնեսը րոպեների ընթացքում։",
  },
  en: {
    title: "Partners — Register Your Business on Treeo",
    description:
      "Learn how Treeo helps restaurants, cafes, and hospitality venues showcase digital menus, manage bookings, and track revenue.",
  },
  ru: {
    title: "Партнёрам — Зарегистрируйте свой бизнес на Treeo",
    description:
      "Узнайте, как Treeo помогает ресторанам, кафе и отелям продвигать цифровое меню, принимать бронирования и отслеживать доходы.",
  },
} as const;

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const meta = PARTNER_META[locale as keyof typeof PARTNER_META] || PARTNER_META.hy;

  return {
    title: meta.title,
    description: meta.description,
    alternates: {
      canonical: "https://treeo.am/partners",
      languages: {
        en: "https://treeo.am/en/partners",
        hy: "https://treeo.am/hy/partners",
        ru: "https://treeo.am/ru/partners",
        "x-default": "https://treeo.am/partners",
      },
    },
    openGraph: {
      title: meta.title,
      description: meta.description,
      url: "https://treeo.am/partners",
      siteName: "Treeo",
      images: [{ url: "https://treeo.am/logo1.png", width: 1200, height: 630 }],
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: meta.title,
      description: meta.description,
      images: ["https://treeo.am/logo1.png"],
    },
  };
}

export default function PartnersPage() {
  return <PartnersClient />;
}

