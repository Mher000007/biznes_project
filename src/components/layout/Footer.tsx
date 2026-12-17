"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CATEGORIES } from "@/lib/constants";

import { useI18n } from "@/i18n";
import { openCookieSettingsModal } from "@/lib/cookieConsent";

export default function Footer() {
  const pathname = usePathname();
  const { t, locale } = useI18n();

  if (pathname.startsWith("/admin-secure") || pathname.startsWith("/staff-admin") || pathname.startsWith("/dashboard")) {
    return null;
  }

  return (
    <footer className="border-t border-[hsl(var(--border))] bg-[hsl(var(--card))] text-[hsl(var(--foreground))]">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-10 py-16">
          <div className="col-span-2 sm:col-span-1">
            <Link href="/" className="mb-3 block">
              <img src="/logo1.png" alt="Treeo Logo" style={{ height: '7rem' }} className="w-auto object-contain" />
            </Link>
            <p className="text-xs text-[hsl(var(--muted-foreground))] leading-relaxed">
              {t.footer.tagline}
            </p>
          </div>

          <div>
            <h4 className="text-xs font-medium mb-3">{t.nav.categories}</h4>
            <ul className="space-y-2">
              {CATEGORIES.slice(0, 5).map((cat) => (
                <li key={cat.id}>
                  {cat.slug === 'horeca' ? (
                    <Link href={`/discover?category=${cat.slug}`} className="text-xs text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] transition-colors">
                      {cat.name}
                    </Link>
                  ) : (
                    <span className="text-xs text-[hsl(var(--muted-foreground))] opacity-40 cursor-not-allowed select-none blur-sm">
                      {cat.name}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-medium mb-3">{t.footer.product}</h4>
            <ul className="space-y-2">
              {[
                [t.nav.home, "/"],
                [t.nav.discover, "/discover"],
                [t.nav.about, "/about"],
                [locale === "hy" ? "Գործընկերներ" : locale === "ru" ? "Партнёрам" : "For Partners", "/partners"],
                ["FAQ", "/about#faq"],
                [t.nav.exchange || "Exchange", "/exchange"]
              ].map(([label, href]) => (
                <li key={href as string}>
                  <Link href={href as string} className="text-xs text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] transition-colors">{label}</Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-medium mb-3">{t.footer.contact}</h4>
            <ul className="space-y-2 text-xs text-[hsl(var(--muted-foreground))]">
              <li>Yerevan, Armenia</li>
              <li>treeoarmenia@gmail.com</li>
            </ul>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[hsl(var(--border))] py-5">
          <p className="text-[11px] text-[hsl(var(--muted-foreground))]">© 2026 TREEO</p>
          <button
            type="button"
            onClick={openCookieSettingsModal}
            className="text-[11px] text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] underline-offset-4 hover:underline transition-colors cursor-pointer"
          >
            {locale === "hy"
              ? "Cookie կարգավորումներ"
              : locale === "ru"
                ? "Настройки Cookie"
                : "Cookie Settings"}
          </button>
        </div>
      </div>
    </footer>
  );
}
