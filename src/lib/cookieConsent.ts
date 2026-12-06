export interface CookieConsentPreferences {
  necessary: true;
  functional: boolean;
  analytics: boolean;
  updatedAt: string;
  version: number;
}

export const COOKIE_CONSENT_KEY = "treeo_cookie_consent";
export const COOKIE_CONSENT_UPDATED_EVENT = "treeo:cookie-consent-updated";
export const OPEN_COOKIE_SETTINGS_EVENT = "treeo:open-cookie-settings";
const CONSENT_VERSION = 1;

export function getCookieConsent(): CookieConsentPreferences | null {
  if (typeof document === "undefined") return null;

  try {
    const cookieMatch = document.cookie
      .split("; ")
      .find((row) => row.startsWith(`${COOKIE_CONSENT_KEY}=`));
    if (cookieMatch) {
      const raw = decodeURIComponent(cookieMatch.split("=").slice(1).join("="));
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.analytics === "boolean" && typeof parsed.functional === "boolean") {
        return {
          necessary: true,
          functional: parsed.functional,
          analytics: parsed.analytics,
          updatedAt: parsed.updatedAt || new Date().toISOString(),
          version: parsed.version || CONSENT_VERSION,
        };
      }
    }
  } catch {
    // ignore malformed cookie
  }

  try {
    const lsRaw = window.localStorage.getItem(COOKIE_CONSENT_KEY);
    if (lsRaw) {
      const parsed = JSON.parse(lsRaw);
      if (parsed && typeof parsed.analytics === "boolean" && typeof parsed.functional === "boolean") {
        return {
          necessary: true,
          functional: parsed.functional,
          analytics: parsed.analytics,
          updatedAt: parsed.updatedAt || new Date().toISOString(),
          version: parsed.version || CONSENT_VERSION,
        };
      }
    }
  } catch {
    // ignore
  }

  return null;
}

export function saveCookieConsent(prefs: {
  functional: boolean;
  analytics: boolean;
}): CookieConsentPreferences {
  const payload: CookieConsentPreferences = {
    necessary: true,
    functional: Boolean(prefs.functional),
    analytics: Boolean(prefs.analytics),
    updatedAt: new Date().toISOString(),
    version: CONSENT_VERSION,
  };

  if (typeof document !== "undefined") {
    const encoded = encodeURIComponent(JSON.stringify(payload));
    const maxAge = 365 * 24 * 60 * 60;
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${COOKIE_CONSENT_KEY}=${encoded}; Path=/; Max-Age=${maxAge}; SameSite=Lax${secure}`;

    try {
      window.localStorage.setItem(COOKIE_CONSENT_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage quota errors
    }

    // Remove analytics cookies immediately if consent revoked
    if (!payload.analytics) {
      const cookies = document.cookie.split("; ").map((c) => c.split("=")[0]);
      for (const name of cookies) {
        if (name === "_ga" || name.startsWith("_ga_") || name === "_gid") {
          document.cookie = `${name}=; Path=/; Max-Age=0`;
        }
      }
    }

    window.dispatchEvent(new CustomEvent(COOKIE_CONSENT_UPDATED_EVENT, { detail: payload }));
  }

  return payload;
}

export function openCookieSettingsModal(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(OPEN_COOKIE_SETTINGS_EVENT));
  }
}
