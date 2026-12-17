import type { Metadata } from "next";
import Script from "next/script";
import { cookies } from "next/headers";
import { Montserrat, JetBrains_Mono } from "next/font/google";
import "../styles/leaflet.css";
import "./globals.scss";

import StoreProvider from "@/store/provider";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
// [AI_DISABLED] Uncomment to restore AI ChatWidget
// import ChatWidget from "@/components/chat/ChatWidget";
import { I18nProvider } from "@/i18n";
import { AuthProvider } from "@/context/AuthContext";
import { ToastProvider } from "@/context/ToastContext";
import { AlertProvider } from "@/context/AlertContext";
import { ThemeProvider } from "@/context/ThemeContext";
import GoogleAnalyticsGate from "@/components/analytics/GoogleAnalyticsGate";
import CookieConsentBanner from "@/components/legal/CookieConsentBanner";

const montserrat = Montserrat({
  variable: "--font-montserrat",
  subsets: ["latin", "cyrillic"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://treeo.am"),
  title: {
    template: "%s | Treeo",
    default: "Treeo — Armenia's Business Directory",
  },
  description: "Discover, connect, and grow with Armenian entrepreneurs. Find B2B partners and services across every industry in Armenia.",
  keywords: ["Armenia", "business directory", "Armenian businesses", "B2B", "Yerevan", "Treeo"],
  authors: [{ name: "Treeo Team" }],
  robots: "index, follow",
  icons: {
    icon: "/logo.png",
    apple: "/logo.png",
  },
  openGraph: {
    type: "website",
    url: "https://treeo.am",
    siteName: "Treeo",
    title: "Treeo — Armenia's Business Directory",
    description: "Discover, connect, and grow with Armenian entrepreneurs. Find B2B partners and services across every industry in Armenia.",
    images: [
      {
        url: "https://treeo.am/logo1.png",
        width: 1200,
        height: 630,
        alt: "Treeo — Armenia's Business Directory",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Treeo — Armenia's Business Directory",
    description: "Discover, connect, and grow with Armenian entrepreneurs. Find B2B partners and services across every industry in Armenia.",
    images: [
      {
        url: "https://treeo.am/logo1.png",
        width: 1200,
        height: 630,
        alt: "Treeo — Armenia's Business Directory",
      },
    ],
  },
  manifest: "/site.webmanifest",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const cookieStore = await cookies();
  const locale = cookieStore.get("NEXT_LOCALE")?.value || "en";

  return (
    <html lang={locale} className={`${montserrat.variable} ${jetbrainsMono.variable}`} suppressHydrationWarning data-scroll-behavior="smooth">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Montserrat:ital,wght@0,100..900;1,100..900&display=swap"
          rel="stylesheet"
        />
        <Script id="theme-init" strategy="beforeInteractive">
          {`
            (function() {
              try {
                var theme = localStorage.getItem('treeo_theme') || 'system';
                if (theme === 'dark') {
                  document.documentElement.classList.add('dark');
                } else if (theme === 'light') {
                  document.documentElement.classList.remove('dark');
                } else {
                  var hour = new Date().getHours();
                  if (hour >= 17 || hour < 8) {
                    document.documentElement.classList.add('dark');
                  } else {
                    document.documentElement.classList.remove('dark');
                  }
                }
              } catch (e) {}

              // Prevent right-clicking on images
              document.addEventListener('contextmenu', function(e) {
                if (e.target && e.target.tagName === 'IMG') {
                  e.preventDefault();
                }
              });
            })();
          `}
        </Script>
      </head>
      <body className="min-h-screen flex flex-col font-[family-name:var(--font-montserrat)] antialiased">
        <StoreProvider>
          <ThemeProvider>
            <AuthProvider>
              <I18nProvider>
                <ToastProvider>
                  <AlertProvider>
                    <Navbar />
                    <main className="flex-1">{children}</main>
                    <Footer />
                    <CookieConsentBanner />
                    <GoogleAnalyticsGate />
                    {/* [AI_DISABLED] Uncomment to restore AI ChatWidget:
                    <ChatWidget />
                    */}
                  </AlertProvider>
                </ToastProvider>
              </I18nProvider>
            </AuthProvider>
          </ThemeProvider>
        </StoreProvider>
      </body>
    </html>
  );
}
