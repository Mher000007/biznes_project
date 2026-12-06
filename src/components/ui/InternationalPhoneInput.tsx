"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Search, Phone } from "lucide-react";
import {
  PHONE_COUNTRIES,
  PhoneCountry,
  cleanDigits,
  getCountryByIso,
  isValidForCountry,
  parseInternationalPhone,
} from "@/lib/phone";
import { useI18n } from "@/i18n";

export interface InternationalPhoneMeta {
  countryIso: string;
  dialCode: string;
  nationalNumber: string;
  isValid: boolean;
}

interface InternationalPhoneInputProps {
  value: string;
  onChange: (e164: string, meta: InternationalPhoneMeta) => void;
  defaultCountry?: string;
  id?: string;
  name?: string;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  error?: string;
  className?: string;
  inputClassName?: string;
  compact?: boolean;
}

export function InternationalPhoneInput({
  value,
  onChange,
  defaultCountry = "AM",
  id,
  name,
  placeholder,
  disabled = false,
  required = false,
  error,
  className = "",
  inputClassName = "",
  compact = false,
}: InternationalPhoneInputProps) {
  const { locale } = useI18n();
  const lang: "hy" | "en" | "ru" = locale === "en" || locale === "ru" ? locale : "hy";

  const parsedInitial = useMemo(
    () => parseInternationalPhone(value, defaultCountry),
    [value, defaultCountry]
  );

  const [selectedIso, setSelectedIso] = useState<string>(parsedInitial.country.iso);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  // Sync country dropdown when an external value explicitly sets another country prefix (e.g. auto-fill)
  useEffect(() => {
    if (value && value.trim().startsWith("+")) {
      const parsed = parseInternationalPhone(value, selectedIso);
      if (parsed.country.iso !== selectedIso) {
        setSelectedIso(parsed.country.iso);
      }
    }
  }, [value, selectedIso]);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    }
    if (dropdownOpen) {
      document.addEventListener("mousedown", handleOutsideClick);
    }
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [dropdownOpen]);

  const activeCountry = getCountryByIso(selectedIso);
  const nationalValue = useMemo(() => {
    if (!value) return "";
    const parsed = parseInternationalPhone(value, selectedIso);
    if (parsed.country.iso === selectedIso) {
      return parsed.nationalNumber;
    }
    return cleanDigits(value);
  }, [value, selectedIso]);

  const filteredCountries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return PHONE_COUNTRIES;
    return PHONE_COUNTRIES.filter(
      (c) =>
        c.names.hy.toLowerCase().includes(q) ||
        c.names.en.toLowerCase().includes(q) ||
        c.names.ru.toLowerCase().includes(q) ||
        c.iso.toLowerCase().includes(q) ||
        c.dialCode.includes(q)
    );
  }, [searchQuery]);

  const handleCountrySelect = (country: PhoneCountry) => {
    setSelectedIso(country.iso);
    setDropdownOpen(false);
    setSearchQuery("");
    const trimmedDigits = nationalValue.slice(0, country.maxDigits);
    const e164 = trimmedDigits ? `${country.dialCode}${trimmedDigits}` : "";
    onChange(e164, {
      countryIso: country.iso,
      dialCode: country.dialCode,
      nationalNumber: trimmedDigits,
      isValid: isValidForCountry(trimmedDigits, country),
    });
  };

  const handleDigitsChange = (rawInput: string) => {
    const trimmedRaw = rawInput.trim();
    // Allow pasting full international number directly (e.g. "+14155551234")
    if (trimmedRaw.startsWith("+") && cleanDigits(trimmedRaw).length > 3) {
      const parsed = parseInternationalPhone(trimmedRaw, selectedIso);
      setSelectedIso(parsed.country.iso);
      onChange(parsed.e164, {
        countryIso: parsed.country.iso,
        dialCode: parsed.country.dialCode,
        nationalNumber: parsed.nationalNumber,
        isValid: parsed.isValid,
      });
      return;
    }

    let digits = cleanDigits(rawInput);
    if (activeCountry.iso === "AM" && digits.startsWith("0") && digits.length >= 9) {
      digits = digits.slice(1);
    }
    digits = digits.slice(0, activeCountry.maxDigits);

    const e164 = digits ? `${activeCountry.dialCode}${digits}` : "";
    onChange(e164, {
      countryIso: activeCountry.iso,
      dialCode: activeCountry.dialCode,
      nationalNumber: digits,
      isValid: isValidForCountry(digits, activeCountry),
    });
  };

  const displayDialCode = activeCountry.iso === "KZ" ? "+7" : activeCountry.dialCode;

  return (
    <div ref={containerRef} className={`relative w-full ${className}`}>
      <div
        className={`flex items-stretch rounded-xl border bg-[hsl(var(--background))] transition-colors focus-within:ring-2 focus-within:ring-emerald-500/30 ${
          error
            ? "border-rose-500 focus-within:border-rose-500"
            : "border-[hsl(var(--border))] focus-within:border-emerald-500"
        } ${disabled ? "opacity-60 cursor-not-allowed" : ""}`}
      >
        <button
          type="button"
          disabled={disabled}
          onClick={() => setDropdownOpen((o) => !o)}
          className={`flex items-center gap-1.5 shrink-0 border-r border-[hsl(var(--border))] bg-[hsl(var(--muted))]/40 hover:bg-[hsl(var(--muted))]/70 rounded-l-xl transition-colors text-[hsl(var(--foreground))] font-medium ${
            compact ? "px-2.5 py-2 text-xs" : "px-3 py-2.5 text-sm"
          }`}
          aria-label="Select country dialing code"
        >
          <span className="text-base leading-none">{activeCountry.flag}</span>
          <span className="font-mono text-xs sm:text-sm">{displayDialCode}</span>
          <ChevronDown className="w-3.5 h-3.5 opacity-60" />
        </button>

        <div className="relative flex-1 flex items-center">
          <input
            id={id}
            name={name}
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            disabled={disabled}
            required={required}
            value={nationalValue}
            onChange={(e) => handleDigitsChange(e.target.value)}
            placeholder={placeholder || activeCountry.example}
            className={`w-full bg-transparent text-[hsl(var(--foreground))] placeholder:text-[hsl(var(--muted-foreground))] outline-none rounded-r-xl ${
              compact ? "px-2.5 py-2 text-xs sm:text-sm" : "px-3 py-2.5 text-sm sm:text-base"
            } ${inputClassName}`}
          />
          {!nationalValue && !compact && (
            <Phone className="w-4 h-4 text-[hsl(var(--muted-foreground))]/50 mr-3 shrink-0 pointer-events-none" />
          )}
        </div>
      </div>

      {dropdownOpen && (
        <div
          className="absolute left-0 right-0 mt-1.5 z-50 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--popover,var(--background)))] shadow-xl overflow-hidden"
          role="listbox"
        >
          <div className="p-2 border-b border-[hsl(var(--border))] bg-[hsl(var(--muted))]/20 flex items-center gap-2">
            <Search className="w-4 h-4 text-[hsl(var(--muted-foreground))] shrink-0" />
            <input
              type="text"
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                lang === "hy"
                  ? "Որոնել երկիր կամ կոդ (+1, +7, Հայաստան...)"
                  : lang === "ru"
                  ? "Поиск страны или кода (+1, +7, Армения...)"
                  : "Search country or code (+1, +7, Armenia...)"
              }
              className="w-full bg-transparent text-sm outline-none text-[hsl(var(--foreground))] placeholder:text-[hsl(var(--muted-foreground))]"
            />
          </div>

          <div className="max-h-60 overflow-y-auto py-1">
            {filteredCountries.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-[hsl(var(--muted-foreground))]">
                {lang === "hy"
                  ? "Երկիր չի գտնվել"
                  : lang === "ru"
                  ? "Страна не найдена"
                  : "No countries matched"}
              </div>
            ) : (
              filteredCountries.map((country) => {
                const isSelected = country.iso === activeCountry.iso;
                const shownCode = country.iso === "KZ" ? "+7" : country.dialCode;
                return (
                  <button
                    key={country.iso}
                    type="button"
                    onClick={() => handleCountrySelect(country)}
                    className={`w-full flex items-center justify-between px-3 py-2 text-sm text-left hover:bg-emerald-500/10 transition-colors ${
                      isSelected ? "bg-emerald-500/15 font-semibold text-emerald-700 dark:text-emerald-300" : "text-[hsl(var(--foreground))]"
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <span className="text-base">{country.flag}</span>
                      <span className="truncate">{country.names[lang]}</span>
                    </span>
                    <span className="font-mono text-xs text-[hsl(var(--muted-foreground))] ml-2 shrink-0">
                      {shownCode}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      {error && (
        <p className="mt-1 text-xs text-rose-500 font-medium">{error}</p>
      )}
    </div>
  );
}
