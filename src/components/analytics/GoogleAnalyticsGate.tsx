"use client";

import { useEffect, useState } from "react";
import Script from "next/script";
import {
  COOKIE_CONSENT_UPDATED_EVENT,
  CookieConsentPreferences,
  getCookieConsent,
} from "@/lib/cookieConsent";

const GA_MEASUREMENT_ID = "G-ZD2LGNZF7Z";

export default function GoogleAnalyticsGate() {
  const [analyticsEnabled, setAnalyticsEnabled] = useState(false);

  useEffect(() => {
    const syncConsent = (explicitPrefs?: CookieConsentPreferences | null) => {
      const current = explicitPrefs !== undefined ? explicitPrefs : getCookieConsent();
      setAnalyticsEnabled(Boolean(current?.analytics));
    };

    syncConsent();

    const handler = (event: Event) => {
      const detail = (event as CustomEvent<CookieConsentPreferences>).detail;
      syncConsent(detail || null);
    };

    window.addEventListener(COOKIE_CONSENT_UPDATED_EVENT, handler);
    return () => window.removeEventListener(COOKIE_CONSENT_UPDATED_EVENT, handler);
  }, []);

  if (!analyticsEnabled) {
    return null;
  }

  return (
    <>
      <Script
        src={`https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`}
        strategy="afterInteractive"
      />
      <Script id="google-analytics" strategy="afterInteractive">
        {`
          window.dataLayer = window.dataLayer || [];
          function gtag(){dataLayer.push(arguments);}
          gtag('js', new Date());
          gtag('config', '${GA_MEASUREMENT_ID}', { anonymize_ip: true });
        `}
      </Script>
    </>
  );
}
