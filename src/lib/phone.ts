export interface PhoneCountry {
  iso: string;
  dialCode: string;
  flag: string;
  minDigits: number;
  maxDigits: number;
  example: string;
  names: {
    hy: string;
    en: string;
    ru: string;
  };
}

export const PHONE_COUNTRIES: PhoneCountry[] = [
  { iso: 'AM', dialCode: '+374', flag: '🇦🇲', minDigits: 8, maxDigits: 8, example: '99 123456', names: { hy: 'Հայաստան', en: 'Armenia', ru: 'Армения' } },
  { iso: 'RU', dialCode: '+7', flag: '🇷🇺', minDigits: 10, maxDigits: 10, example: '999 123 4567', names: { hy: 'Ռուսաստան', en: 'Russia', ru: 'Россия' } },
  { iso: 'US', dialCode: '+1', flag: '🇺🇸', minDigits: 10, maxDigits: 10, example: '415 555 0199', names: { hy: 'ԱՄՆ / Կանադա', en: 'USA / Canada', ru: 'США / Канада' } },
  { iso: 'GE', dialCode: '+995', flag: '🇬🇪', minDigits: 9, maxDigits: 9, example: '555 123456', names: { hy: 'Վրաստան', en: 'Georgia', ru: 'Грузия' } },
  { iso: 'FR', dialCode: '+33', flag: '🇫🇷', minDigits: 9, maxDigits: 9, example: '6 12 34 56 78', names: { hy: 'Ֆրանսիա', en: 'France', ru: 'Франция' } },
  { iso: 'DE', dialCode: '+49', flag: '🇩🇪', minDigits: 8, maxDigits: 12, example: '151 23456789', names: { hy: 'Գերմանիա', en: 'Germany', ru: 'Германия' } },
  { iso: 'GB', dialCode: '+44', flag: '🇬🇧', minDigits: 9, maxDigits: 10, example: '7700 900123', names: { hy: 'Մեծ Բրիտանիա', en: 'United Kingdom', ru: 'Великобритания' } },
  { iso: 'AE', dialCode: '+971', flag: '🇦🇪', minDigits: 8, maxDigits: 9, example: '50 123 4567', names: { hy: 'ԱՄԷ', en: 'UAE', ru: 'ОАЭ' } },
  { iso: 'ES', dialCode: '+34', flag: '🇪🇸', minDigits: 9, maxDigits: 9, example: '612 34 56 78', names: { hy: 'Իսպանիա', en: 'Spain', ru: 'Испания' } },
  { iso: 'IT', dialCode: '+39', flag: '🇮🇹', minDigits: 8, maxDigits: 11, example: '312 345 6789', names: { hy: 'Իտալիա', en: 'Italy', ru: 'Италия' } },
  { iso: 'NL', dialCode: '+31', flag: '🇳🇱', minDigits: 9, maxDigits: 9, example: '6 12345678', names: { hy: 'Նիդեռլանդներ', en: 'Netherlands', ru: 'Нидерланды' } },
  { iso: 'PL', dialCode: '+48', flag: '🇵🇱', minDigits: 9, maxDigits: 9, example: '501 234 567', names: { hy: 'Լեհաստան', en: 'Poland', ru: 'Польша' } },
  { iso: 'UA', dialCode: '+380', flag: '🇺🇦', minDigits: 9, maxDigits: 9, example: '50 123 4567', names: { hy: 'Ուկրաինա', en: 'Ukraine', ru: 'Украина' } },
  { iso: 'GR', dialCode: '+30', flag: '🇬🇷', minDigits: 10, maxDigits: 10, example: '691 234 5678', names: { hy: 'Հունաստան', en: 'Greece', ru: 'Греция' } },
  { iso: 'CY', dialCode: '+357', flag: '🇨🇾', minDigits: 8, maxDigits: 8, example: '99 123456', names: { hy: 'Կիպրոս', en: 'Cyprus', ru: 'Кипр' } },
  { iso: 'IR', dialCode: '+98', flag: '🇮🇷', minDigits: 10, maxDigits: 10, example: '912 345 6789', names: { hy: 'Իրան', en: 'Iran', ru: 'Иран' } },
  { iso: 'LB', dialCode: '+961', flag: '🇱🇧', minDigits: 7, maxDigits: 8, example: '71 123456', names: { hy: 'Լիբանան', en: 'Lebanon', ru: 'Ливан' } },
  { iso: 'TR', dialCode: '+90', flag: '🇹🇷', minDigits: 10, maxDigits: 10, example: '532 123 4567', names: { hy: 'Թուրքիա', en: 'Turkey', ru: 'Турция' } },
  { iso: 'IN', dialCode: '+91', flag: '🇮🇳', minDigits: 10, maxDigits: 10, example: '98765 43210', names: { hy: 'Հնդկաստան', en: 'India', ru: 'Индия' } },
  { iso: 'CN', dialCode: '+86', flag: '🇨🇳', minDigits: 11, maxDigits: 11, example: '138 0013 8000', names: { hy: 'Չինաստան', en: 'China', ru: 'Китай' } },
  { iso: 'JP', dialCode: '+81', flag: '🇯🇵', minDigits: 9, maxDigits: 10, example: '90 1234 5678', names: { hy: 'Ճապոնիա', en: 'Japan', ru: 'Япония' } },
  { iso: 'KR', dialCode: '+82', flag: '🇰🇷', minDigits: 9, maxDigits: 10, example: '10 1234 5678', names: { hy: 'Հարավային Կորեա', en: 'South Korea', ru: 'Южная Корея' } },
  { iso: 'AU', dialCode: '+61', flag: '🇦🇺', minDigits: 9, maxDigits: 9, example: '412 345 678', names: { hy: 'Ավստրալիա', en: 'Australia', ru: 'Австралия' } },
  { iso: 'BR', dialCode: '+55', flag: '🇧🇷', minDigits: 10, maxDigits: 11, example: '11 91234 5678', names: { hy: 'Բրազիլիա', en: 'Brazil', ru: 'Бразилия' } },
  { iso: 'CH', dialCode: '+41', flag: '🇨🇭', minDigits: 9, maxDigits: 9, example: '78 123 45 67', names: { hy: 'Շվեյցարիա', en: 'Switzerland', ru: 'Швейцария' } },
  { iso: 'AT', dialCode: '+43', flag: '🇦🇹', minDigits: 9, maxDigits: 11, example: '664 1234567', names: { hy: 'Ավստրիա', en: 'Austria', ru: 'Австрия' } },
  { iso: 'BE', dialCode: '+32', flag: '🇧🇪', minDigits: 9, maxDigits: 9, example: '470 12 34 56', names: { hy: 'Բելգիա', en: 'Belgium', ru: 'Бельгия' } },
  { iso: 'SE', dialCode: '+46', flag: '🇸🇪', minDigits: 9, maxDigits: 10, example: '70 123 45 67', names: { hy: 'Շվեդիա', en: 'Sweden', ru: 'Швеция' } },
  { iso: 'KZ', dialCode: '+77', flag: '🇰🇿', minDigits: 9, maxDigits: 9, example: '01 123 4567', names: { hy: 'Ղազախստան (+7)', en: 'Kazakhstan (+7)', ru: 'Казахстан (+7)' } },
  { iso: 'BY', dialCode: '+375', flag: '🇧🇾', minDigits: 9, maxDigits: 9, example: '29 123 45 67', names: { hy: 'Բելառուս', en: 'Belarus', ru: 'Беларусь' } },
  { iso: 'IL', dialCode: '+972', flag: '🇮🇱', minDigits: 9, maxDigits: 9, example: '50 123 4567', names: { hy: 'Իսրայել', en: 'Israel', ru: 'Израиль' } },
  { iso: 'SG', dialCode: '+65', flag: '🇸🇬', minDigits: 8, maxDigits: 8, example: '8123 4567', names: { hy: 'Սինգապուր', en: 'Singapore', ru: 'Сингапур' } },
];

// Sort longest dial codes first when matching prefixes
const COUNTRIES_BY_DIAL_DESC = [...PHONE_COUNTRIES].sort(
  (a, b) => b.dialCode.length - a.dialCode.length
);

export function getCountryByIso(iso?: string): PhoneCountry {
  return PHONE_COUNTRIES.find((c) => c.iso === iso?.toUpperCase()) || PHONE_COUNTRIES[0];
}

export function cleanDigits(raw: string): string {
  return String(raw || '').replace(/\D/g, '');
}

export function parseInternationalPhone(
  rawValue?: string,
  fallbackIso = 'AM'
): {
  country: PhoneCountry;
  nationalNumber: string;
  e164: string;
  isValid: boolean;
} {
  const trimmed = String(rawValue || '').trim();
  const fallback = getCountryByIso(fallbackIso);

  if (!trimmed) {
    return {
      country: fallback,
      nationalNumber: '',
      e164: '',
      isValid: false,
    };
  }

  let normalized = trimmed.replace(/[\s\-().]/g, '');
  if (normalized.startsWith('00')) {
    normalized = `+${normalized.slice(2)}`;
  }

  // Match country prefix if it starts with +
  if (normalized.startsWith('+')) {
    const matchedCountry = COUNTRIES_BY_DIAL_DESC.find((c) => normalized.startsWith(c.dialCode));
    if (matchedCountry) {
      let national = cleanDigits(normalized.slice(matchedCountry.dialCode.length));
      if (matchedCountry.iso === 'AM' && national.startsWith('0') && national.length === 9) {
        national = national.slice(1);
      }
      const e164 = national ? `${matchedCountry.dialCode}${national}` : '';
      return {
        country: matchedCountry,
        nationalNumber: national,
        e164,
        isValid: isValidForCountry(national, matchedCountry),
      };
    }

    // Fallback generic E.164 if unknown dial code was stored
    const allDigits = cleanDigits(normalized);
    return {
      country: fallback,
      nationalNumber: allDigits,
      e164: allDigits ? `+${allDigits}` : '',
      isValid: /^\+[1-9]\d{6,14}$/.test(`+${allDigits}`),
    };
  }

  // Legacy domestic Armenian numbers like 099123456 or 99123456 or 37499123456
  let national = cleanDigits(normalized);
  if (fallback.iso === 'AM') {
    if (national.startsWith('374') && national.length >= 11) {
      national = national.slice(3);
    } else if (national.startsWith('0') && national.length === 9) {
      national = national.slice(1);
    }
  }
  const e164 = national ? `${fallback.dialCode}${national}` : '';
  return {
    country: fallback,
    nationalNumber: national,
    e164,
    isValid: isValidForCountry(national, fallback),
  };
}

export function isValidForCountry(nationalDigits: string, country: PhoneCountry): boolean {
  const digits = cleanDigits(nationalDigits);
  if (!digits) return false;
  const fullE164 = `${country.dialCode}${digits}`;
  if (!/^\+[1-9]\d{6,14}$/.test(fullE164)) return false;
  return digits.length >= country.minDigits && digits.length <= country.maxDigits;
}

export function isValidInternationalPhone(e164OrRaw?: string): boolean {
  if (!e164OrRaw) return false;
  const parsed = parseInternationalPhone(e164OrRaw);
  return /^\+[1-9]\d{6,14}$/.test(parsed.e164) && parsed.isValid;
}
