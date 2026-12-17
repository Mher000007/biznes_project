"use client";
import { useState, useEffect, useMemo } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Building2,
  CheckCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coins,
  Eye,
  EyeOff,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { CATEGORIES } from "@/lib/constants";
import { ARMENIA_LOCATIONS } from "@/data/locations";
import { LocationSelect } from "@/components/ui/LocationSelect";
import { InternationalPhoneInput } from "@/components/ui/InternationalPhoneInput";
import { isValidInternationalPhone } from "@/lib/phone";
import {
  VENUE_SUBTYPE_ORDER,
  VENUE_LOYALTY_CONFIGS,
  getVenueLoyaltyConfig,
  clampMenuCoinsPercent,
  calculateMenuCoins,
  formatCoinsPercent,
  getLocalizedText,
  type VenueSubtype,
} from "@/lib/menuLoyalty";
import { useAuth } from "@/context/AuthContext";
import { useI18n } from "@/i18n";
import api from "@/lib/api";
import styles from "./Register.module.scss";

const CURRENT_YEAR = new Date().getFullYear();

const LocationPicker = dynamic(() => import("@/components/map/LocationPicker"), {
  ssr: false,
  loading: () => <div className="h-[250px] rounded-xl bg-[hsl(var(--muted))] animate-pulse" />,
});

interface HorecaSearchCandidate {
  id: string;
  externalPlaceId?: string;
  name: string;
  slug?: string;
  city?: string;
  address?: string;
  website?: string;
  category?: string;
  rawCategory?: string;
  lat?: number;
  lng?: number;
  alreadyRegistered?: boolean;
  sourceType?: "registered_business" | "external_place";
}

function resolveArmenianCityName(rawCity?: string): string {
  const input = String(rawCity || "").trim();
  if (!input) return "Yerevan";
  const lower = input.toLowerCase();
  if (lower.includes("yerevan") || lower.includes("երևան") || lower.includes("ереван")) {
    return "Yerevan";
  }
  for (const marz of ARMENIA_LOCATIONS) {
    if (marz.name.toLowerCase() === lower) return marz.name;
    for (const comm of marz.communities || []) {
      if (comm.name.toLowerCase() === lower) return comm.name;
      for (const v of comm.villages || []) {
        if (v.toLowerCase() === lower) return v;
      }
      for (const d of comm.districts || []) {
        if (d.toLowerCase() === lower) return `${d} (${marz.name})`;
      }
    }
  }
  return "Yerevan";
}

export default function RegisterBusinessPage() {
  const router = useRouter();
  const { currentUser, register, refreshUser } = useAuth();
  const { t, locale } = useI18n();
  const lang: "hy" | "en" | "ru" = locale === "en" || locale === "ru" ? locale : "hy";

  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Account fields (if creating a new owner account inline)
  const [username, setUsername] = useState("");
  const [accountEmail, setAccountEmail] = useState("");
  const [accountPassword, setAccountPassword] = useState("");
  const [confirmAccountPassword, setConfirmAccountPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [usernameTaken, setUsernameTaken] = useState(false);
  const [emailTaken, setEmailTaken] = useState(false);

  // Map Auto-Fill Search
  const [placeSearchQuery, setPlaceSearchQuery] = useState("");
  const [placeSearchResults, setPlaceSearchResults] = useState<HorecaSearchCandidate[]>([]);
  const [searchingPlaces, setSearchingPlaces] = useState(false);
  const [selectedAutoFill, setSelectedAutoFill] = useState<HorecaSearchCandidate | null>(null);

  // Business Details
  const [name, setName] = useState("");
  const [category, setCategory] = useState("horeca");
  const [venueSubtype, setVenueSubtype] = useState<VenueSubtype>("restaurant");
  const [menuCoinsPercent, setMenuCoinsPercent] = useState<number>(
    VENUE_LOYALTY_CONFIGS.restaurant.recommendedPercent
  );
  const [shortDesc, setShortDesc] = useState("");
  const [foundedYear, setFoundedYear] = useState("");

  // Location & Contact
  const [city, setCity] = useState("Yerevan");
  const [address, setAddress] = useState("");
  const [lat, setLat] = useState(40.1772);
  const [lng, setLng] = useState(44.5034);
  const [phone, setPhone] = useState(currentUser?.phone || "");
  const [phoneCountry, setPhoneCountry] = useState((currentUser as any)?.phoneCountry || "AM");
  const [phoneValid, setPhoneValid] = useState(
    currentUser?.phone ? isValidInternationalPhone(currentUser.phone) : false
  );
  const [email, setEmail] = useState(currentUser?.email || "");
  const [website, setWebsite] = useState("");

  // Step OTP Phone Verification
  const [otpCode, setOtpCode] = useState("");
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [otpSentToPhone, setOtpSentToPhone] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [phoneVerificationToken, setPhoneVerificationToken] = useState<string>("");
  const [phoneOtpVerified, setPhoneOtpVerified] = useState(false);
  const [otpFeedback, setOtpFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Post-Submit Pending State (Email Verification + Waiting for Admin)
  const [submittedResult, setSubmittedResult] = useState<{
    businessId: string;
    businessName: string;
    email: string;
    phone: string;
    onboardingStatus: string;
  } | null>(null);
  const [resendingEmail, setResendingEmail] = useState(false);
  const [checkingEmail, setCheckingEmail] = useState(false);
  const [emailNotice, setEmailNotice] = useState<string | null>(null);

  useEffect(() => {
    if (currentUser?.email && !email) setEmail(currentUser.email);
    if (currentUser?.phone && !phone) {
      setPhone(currentUser.phone);
      setPhoneValid(isValidInternationalPhone(currentUser.phone));
    }
  }, [currentUser, email, phone]);

  // Countdown for SMS resend button
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  // Check username uniqueness (only when inline creating account)
  useEffect(() => {
    if (currentUser || !username.trim()) {
      setUsernameTaken(false);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await api.get(`/auth/check-availability?username=${encodeURIComponent(username.trim())}`);
        setUsernameTaken(Boolean(res.data?.usernameTaken));
      } catch {
        setUsernameTaken(false);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [username, currentUser]);

  // Check email uniqueness (only when inline creating account)
  useEffect(() => {
    if (currentUser || !accountEmail.trim() || !accountEmail.includes("@")) {
      setEmailTaken(false);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await api.get(`/auth/check-availability?email=${encodeURIComponent(accountEmail.trim())}`);
        setEmailTaken(Boolean(res.data?.emailTaken));
      } catch {
        setEmailTaken(false);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [accountEmail, currentUser]);

  // Search HoReCa places for auto-fill
  useEffect(() => {
    const q = placeSearchQuery.trim();
    if (q.length < 2) {
      setPlaceSearchResults([]);
      return;
    }
    let active = true;
    const timer = setTimeout(async () => {
      setSearchingPlaces(true);
      try {
        const res = await api.get(`/locations/horeca/search?q=${encodeURIComponent(q)}`);
        if (active && res.data?.success && Array.isArray(res.data.results)) {
          setPlaceSearchResults(res.data.results);
        }
      } catch {
        if (active) setPlaceSearchResults([]);
      } finally {
        if (active) setSearchingPlaces(false);
      }
    }, 350);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [placeSearchQuery]);

  const stepsList = useMemo(() => {
    const verificationStepLabel =
      lang === "hy"
        ? "Հեռախոսի հաստատում"
        : lang === "ru"
        ? "Подтверждение телефона"
        : "Phone Verification";
    if (!currentUser) {
      return [t.register.accountSetup, t.register.businessDetails, t.register.contactAddress, verificationStepLabel];
    }
    return [t.register.businessDetails, t.register.contactAddress, verificationStepLabel];
  }, [currentUser, lang, t]);

  const isPasswordValid = (pw: string) =>
    pw.length >= 8 && /[A-Z]/.test(pw) && /\d/.test(pw) && /[^A-Za-z0-9]/.test(pw);

  const isAccountStep = !currentUser && step === 0;
  const isDetailsStep = (!currentUser && step === 1) || (currentUser && step === 0);
  const isContactStep = (!currentUser && step === 2) || (currentUser && step === 1);
  const isVerifyStep = (!currentUser && step === 3) || (currentUser && step === 2);

  const canProceed = () => {
    if (isAccountStep) {
      return (
        username.trim().length >= 3 &&
        !usernameTaken &&
        accountEmail.includes("@") &&
        !emailTaken &&
        isPasswordValid(accountPassword) &&
        accountPassword === confirmAccountPassword
      );
    }
    if (isDetailsStep) {
      return name.trim().length >= 2 && Boolean(category) && shortDesc.trim().length >= 5;
    }
    if (isContactStep) {
      const targetEmail = (email || accountEmail || currentUser?.email || "").trim();
      return Boolean(city.trim() && address.trim() && phone && (phoneValid || isValidInternationalPhone(phone)) && targetEmail.includes("@"));
    }
    return phoneOtpVerified && Boolean(phoneVerificationToken);
  };

  const handleSelectAutoFillPlace = (candidate: HorecaSearchCandidate) => {
    if (candidate.alreadyRegistered) return;
    setSelectedAutoFill(candidate);
    setName(candidate.name);
    setCategory("horeca");
    setCity(resolveArmenianCityName(candidate.city));
    if (candidate.address) setAddress(candidate.address);
    if (typeof candidate.lat === "number" && Number.isFinite(candidate.lat)) setLat(candidate.lat);
    if (typeof candidate.lng === "number" && Number.isFinite(candidate.lng)) setLng(candidate.lng);
    if (candidate.website) setWebsite(candidate.website);
    setPlaceSearchResults([]);
    setPlaceSearchQuery("");
  };

  const handleClearAutoFill = () => {
    setSelectedAutoFill(null);
  };

  const handleNext = () => {
    setError(null);
    if (isAccountStep && !email && accountEmail) {
      setEmail(accountEmail);
    }
    if (step < stepsList.length - 1) {
      setStep((s) => s + 1);
    }
  };

  const handleSendOtp = async () => {
    if (!phone || (!phoneValid && !isValidInternationalPhone(phone))) {
      setOtpFeedback({
        type: "error",
        text:
          lang === "hy"
            ? "Մուտքագրեք վավեր միջազգային հեռախոսահամար։"
            : lang === "ru"
            ? "Введите корректный международный номер телефона."
            : "Please enter a valid international phone number.",
      });
      return;
    }
    setSendingOtp(true);
    setOtpFeedback(null);
    try {
      const res = await api.post("/auth/send-phone-otp", {
        phone,
        purpose: "business_register",
        locale: lang,
      });
      if (res.data?.success) {
        setOtpSentToPhone(res.data.phone || phone);
        setResendCooldown(60);
        setOtpFeedback({
          type: "success",
          text: res.data.mock
            ? lang === "hy"
              ? `Նույնականացման կոդն ուղարկված է (${res.data.phone})։ Մշակման ռեժիմում ստուգեք սերվերի տերմինալը։`
              : lang === "ru"
              ? `Код отправлен на ${res.data.phone} (в dev-режиме см. консоль сервера).`
              : `Verification code sent to ${res.data.phone} (check server terminal in dev mode).`
            : lang === "hy"
            ? `6-նիշանոց նույնականացման կոդն ուղարկված է ${res.data.phone} համարին։`
            : lang === "ru"
            ? `6-значный код подтверждения отправлен на ${res.data.phone}.`
            : `6-digit verification code sent to ${res.data.phone}.`,
        });
      }
    } catch (err: any) {
      setOtpFeedback({
        type: "error",
        text: err.response?.data?.message || "Failed to send SMS code.",
      });
    } finally {
      setSendingOtp(false);
    }
  };

  const handleVerifyOtp = async () => {
    const clean = otpCode.replace(/\D/g, "");
    if (clean.length !== 6) {
      setOtpFeedback({
        type: "error",
        text:
          lang === "hy"
            ? "Կոդը պետք է լինի 6 թվանշան։"
            : lang === "ru"
            ? "Код должен состоять из 6 цифр."
            : "Code must be 6 digits.",
      });
      return;
    }
    setVerifyingOtp(true);
    setOtpFeedback(null);
    try {
      const res = await api.post("/auth/verify-phone-otp", {
        phone,
        code: clean,
        phoneCountry,
        purpose: "business_register",
      });
      if (res.data?.success && res.data.phoneVerificationToken) {
        setPhoneVerificationToken(res.data.phoneVerificationToken);
        setPhoneOtpVerified(true);
        setOtpFeedback({
          type: "success",
          text:
            lang === "hy"
              ? "Հեռախոսահամարը հաջողությամբ հաստատվեց։ Այժմ կարող եք ուղարկել հայտը։"
              : lang === "ru"
              ? "Номер телефона подтвержден. Теперь отправьте заявку."
              : "Phone number verified. You can now submit your business application.",
        });
      }
    } catch (err: any) {
      setOtpFeedback({
        type: "error",
        text: err.response?.data?.message || "Invalid verification code.",
      });
    } finally {
      setVerifyingOtp(false);
    }
  };

  const handleSubmit = async () => {
    setError(null);
    if (!phoneOtpVerified || !phoneVerificationToken) {
      setError(
        lang === "hy"
          ? "Առաջ շարժվելու համար նախ հաստատեք հեռախոսահամարը SMS կոդով։"
          : "Please verify your phone number via SMS first."
      );
      return;
    }

    setLoading(true);
    try {
      const targetEmail = (email || accountEmail || currentUser?.email || "").trim();

      if (!currentUser) {
        const regRes = await register({
          username: username.trim(),
          displayName: name.trim(),
          email: accountEmail.trim(),
          phone,
          phoneCountry,
          phoneVerificationToken,
          password: accountPassword,
          accountType: "business",
          contactEmail: targetEmail,
          locale: lang,
        });

        if (!regRes.success) {
          setError(regRes.error || "Unable to create owner account.");
          setLoading(false);
          return;
        }
      }

      const payload: Record<string, any> = {
        name: name.trim(),
        description: shortDesc.trim(),
        category,
        ...(category === "horeca"
          ? {
              venueSubtype,
              menuCoinsPercent: clampMenuCoinsPercent(menuCoinsPercent, venueSubtype),
            }
          : {}),
        email: targetEmail,
        phone,
        phoneVerificationToken,
        address: address.trim(),
        city: city.trim(),
        country: "Armenia",
        website: website.trim() || undefined,
        coordinates: { latitude: lat, longitude: lng },
        ...(selectedAutoFill?.externalPlaceId ? { requestedExternalPlaceId: selectedAutoFill.externalPlaceId } : {}),
        metadata: {
          foundedYear: foundedYear ? Number(foundedYear) : undefined,
        },
      };

      const onboardRes = await api.post("/businesses/onboard", payload);
      const createdBiz = onboardRes.data?.data;

      setSubmittedResult({
        businessId: createdBiz?._id || "",
        businessName: createdBiz?.name || name.trim(),
        email: accountEmail.trim() || currentUser?.email || targetEmail,
        phone,
        onboardingStatus: createdBiz?.onboardingStatus || "awaiting_email",
      });
    } catch (err: any) {
      setError(
        err.response?.data?.message ||
          (lang === "hy"
            ? "Չհաջողվեց ուղարկել բիզնեսի հայտը։ Ստուգեք տվյալները և կրկին փորձեք։"
            : "Failed to submit business onboarding. Please check details and try again.")
      );
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerificationEmail = async () => {
    setResendingEmail(true);
    setEmailNotice(null);
    try {
      const res = await api.post("/auth/send-verification", { locale: lang });
      if (res.data?.success) {
        setEmailNotice(
          lang === "hy"
            ? "Հաստատման հղումը կրկին ուղարկվել է Ձեր էլ. հասցեին։"
            : lang === "ru"
            ? "Письмо со ссылкой подтверждения отправлено повторно."
            : "Verification link sent to your email."
        );
      }
    } catch (err: any) {
      setEmailNotice(err.response?.data?.message || "Failed to send email.");
    } finally {
      setResendingEmail(false);
    }
  };

  const handleCheckVerificationStatus = async () => {
    setCheckingEmail(true);
    setEmailNotice(null);
    try {
      await refreshUser();
    } finally {
      setCheckingEmail(false);
    }
  };

  // ─── Post-Submission Email Verification & Moderation Waiting Screen ─────────
  if (submittedResult) {
    const emailIsVerified = Boolean(currentUser?.verified);
    return (
      <div className={styles.container}>
        <div className={styles.card}>
          <div className="space-y-5 text-center sm:text-left">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                {emailIsVerified ? <Clock className="w-6 h-6" /> : <Mail className="w-6 h-6" />}
              </div>
              <div>
                <h2 className="text-lg font-extrabold text-[hsl(var(--foreground))]">
                  {emailIsVerified
                    ? lang === "hy"
                      ? "Հայտը հաստատված է և ուղարկված է ադմինիստրատորին"
                      : lang === "ru"
                      ? "Заявка отправлена и ожидает проверки администратора"
                      : "Application Submitted — Pending Admin Approval"
                    : lang === "hy"
                    ? "Մնաց վերջին քայլը՝ հաստատեք Ձեր էլ. հասցեն"
                    : lang === "ru"
                    ? "Остался последний шаг — подтвердите ваш Email"
                    : "Final Step: Verify Your Email Link"}
                </h2>
                <p className="text-xs text-[hsl(var(--muted-foreground))]">
                  {submittedResult.businessName} • {submittedResult.phone}
                </p>
              </div>
            </div>

            <div className="space-y-2.5 text-left">
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs flex items-center gap-2.5 text-emerald-700 dark:text-emerald-300 font-semibold">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  {lang === "hy"
                    ? `1. Հեռախոսահամարը հաստատված է (${submittedResult.phone})`
                    : lang === "ru"
                    ? `1. Телефон подтвержден (${submittedResult.phone})`
                    : `1. Phone verified (${submittedResult.phone})`}
                </span>
              </div>

              <div
                className={`rounded-xl border px-4 py-3 text-xs flex items-center justify-between gap-2.5 font-semibold ${
                  emailIsVerified
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                    : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  {emailIsVerified ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <Clock className="w-4 h-4 shrink-0" />}
                  <span>
                    {emailIsVerified
                      ? lang === "hy"
                        ? `2. Էլ. հասցեն հաստատված է (${submittedResult.email})`
                        : `2. Email verified (${submittedResult.email})`
                      : lang === "hy"
                      ? `2. Սեղմեք Ձեր էլ. հասցեին ուղարկված հղմանը (${submittedResult.email})`
                      : lang === "ru"
                      ? `2. Перейдите по ссылке из письма на ${submittedResult.email}`
                      : `2. Click the verification link sent to ${submittedResult.email}`}
                  </span>
                </div>
              </div>

              <div className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--muted))]/40 px-4 py-3 text-xs flex items-start gap-2.5 text-[hsl(var(--foreground))]">
                <ShieldCheck className="w-4 h-4 text-sky-500 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">
                    {lang === "hy"
                      ? "3. Սպասում է ադմինիստրատորի կապմանը և հաստատմանը"
                      : lang === "ru"
                      ? "3. Ожидает связи с командой и одобрения администратора"
                      : "3. Waiting for Treeo team contact & admin approval"}
                  </p>
                  <p className="text-[11px] text-[hsl(var(--muted-foreground))] mt-0.5">
                    {lang === "hy"
                      ? "Ադմինիստրատորը կստուգի տվյալները, կապ կհաստատի Ձեզ հետ և կկապի հաստատությունը քարտեզի վրա։"
                      : "Our team will review your listing, contact you, and connect your official business profile on the map."}
                  </p>
                </div>
              </div>
            </div>

            {emailNotice && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
                {emailNotice}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              {!emailIsVerified && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={resendingEmail}
                    onClick={handleResendVerificationEmail}
                    className="px-4 py-2 rounded-xl border border-[hsl(var(--border))] text-xs font-semibold hover:bg-[hsl(var(--muted))] transition-colors disabled:opacity-50"
                  >
                    {resendingEmail
                      ? "..."
                      : lang === "hy"
                      ? "Կրկին ուղարկել էլ. նամակը"
                      : lang === "ru"
                      ? "Отправить письмо еще раз"
                      : "Resend verification email"}
                  </button>
                  <button
                    type="button"
                    disabled={checkingEmail}
                    onClick={handleCheckVerificationStatus}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors disabled:opacity-50"
                  >
                    {checkingEmail
                      ? "..."
                      : lang === "hy"
                      ? "Ստուգել կարգավիճակը"
                      : lang === "ru"
                      ? "Проверить статус"
                      : "I verified my email"}
                  </button>
                </div>
              )}

              <div className="flex items-center gap-2 ml-auto">
                <Link
                  href="/discover"
                  className="px-4 py-2 rounded-xl border border-[hsl(var(--border))] text-xs font-semibold hover:bg-[hsl(var(--muted))] transition-colors"
                >
                  {lang === "hy" ? "Վերադառնալ քարտեզ" : lang === "ru" ? "На карту" : "Back to Map"}
                </Link>
                {emailIsVerified && (
                  <Link
                    href="/dashboard/publish"
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
                  >
                    {lang === "hy" ? "Տեսնել կարգավիճակը" : "View Status"}
                  </Link>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <div className={styles.iconWrapper}>
          <Building2 className="h-7 w-7 text-primary" />
        </div>
        <h1>{t.register.partnerOnboarding}</h1>
        <p>{t.register.onboardingSub}</p>
      </div>

      {/* Stepper */}
      <div className={styles.progressContainer}>
        <div className={styles.progressBar}>
          {stepsList.map((s, i) => (
            <div key={s} className={styles.progressStep}>
              <div
                className={`${styles.stepCircle} ${i < step ? styles.completed : i === step ? styles.active : ""}`}
              >
                {i < step ? <CheckCircle className="h-4 w-4" /> : i + 1}
              </div>
              <div className={`${styles.stepLabel} ${i === step ? styles.active : ""}`}>{s}</div>
            </div>
          ))}
        </div>
      </div>

      <div className={styles.card}>
        {error && (
          <div className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs sm:text-sm text-rose-600 dark:text-rose-400 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Step: Account Credentials */}
        {isAccountStep && (
          <div className="space-y-4">
            <div className={styles.formGroup}>
              <label>{t.register.selectUsername}</label>
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                type="text"
                placeholder={t.register.usernamePlaceholder}
              />
              {usernameTaken && (
                <p className="text-xs text-rose-500 mt-1 font-medium">
                  {(t.auth as any).usernameTaken || "This username is already taken"}
                </p>
              )}
            </div>

            <div className={styles.formGroup}>
              <label>{t.register.accountEmail}</label>
              <input
                value={accountEmail}
                onChange={(e) => setAccountEmail(e.target.value)}
                type="email"
                placeholder={t.register.emailPlaceholder}
              />
              {emailTaken && (
                <p className="text-xs text-rose-500 mt-1 font-medium">
                  {(t.auth as any).emailTaken || "An account with this email already exists"}
                </p>
              )}
            </div>

            <div className={styles.formGroup}>
              <label>{t.register.accountPassword}</label>
              <div className="relative">
                <input
                  value={accountPassword}
                  onChange={(e) => setAccountPassword(e.target.value)}
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="••••••••"
                  className="w-full pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              <div className="flex flex-wrap gap-2 mt-3">
                {[
                  { label: t.auth.pwdMinLength, met: accountPassword.length >= 8 },
                  { label: t.auth.pwdUpper, met: /[A-Z]/.test(accountPassword) },
                  { label: t.auth.pwdNumber, met: /\d/.test(accountPassword) },
                  { label: t.auth.pwdSymbol, met: /[^A-Za-z0-9]/.test(accountPassword) },
                ].map((req, i) => (
                  <div
                    key={i}
                    className={`flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1.5 rounded-md border ${
                      req.met
                        ? "bg-green-500/10 border-green-500/30 text-green-600 dark:text-green-400"
                        : "bg-[hsl(var(--muted))] border-transparent text-[hsl(var(--muted-foreground))]"
                    }`}
                  >
                    {req.met ? <CheckCircle className="w-3 h-3" /> : <div className="w-1.5 h-1.5 rounded-full bg-current mx-0.5" />}
                    {req.label}
                  </div>
                ))}
              </div>
            </div>

            <div className={styles.formGroup}>
              <label>{t.register.confirmPassword}</label>
              <div className="relative">
                <input
                  value={confirmAccountPassword}
                  onChange={(e) => setConfirmAccountPassword(e.target.value)}
                  type={showConfirmPassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="••••••••"
                  className="w-full pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]"
                  aria-label="Toggle confirm password visibility"
                >
                  {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {confirmAccountPassword.length > 0 && accountPassword !== confirmAccountPassword && (
                <p className="text-red-500 text-[11px] mt-1.5 font-medium ml-1">{t.auth.passwordsDoNotMatch}</p>
              )}
            </div>
          </div>
        )}

        {/* Step: Business Details + Map Auto-Fill Search */}
        {isDetailsStep && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/5 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4" />
                  {lang === "hy"
                    ? "Գտեք Ձեր հաստատությունը քարտեզից (Ավտոմատ լրացում)"
                    : lang === "ru"
                    ? "Найти ваше заведение на карте (Автозаполнение)"
                    : "Find your venue on the map (Auto-fill)"}
                </label>
                {selectedAutoFill && (
                  <button
                    type="button"
                    onClick={handleClearAutoFill}
                    className="text-[11px] text-rose-500 hover:underline flex items-center gap-1"
                  >
                    <X className="w-3 h-3" />
                    {lang === "hy" ? "Մաքրել" : "Clear"}
                  </button>
                )}
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-[hsl(var(--muted-foreground))] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={placeSearchQuery}
                  onChange={(e) => setPlaceSearchQuery(e.target.value)}
                  placeholder={
                    lang === "hy"
                      ? "Օրինակ՝ Lavash, Tavern Yerevan, Green Bean..."
                      : lang === "ru"
                      ? "Например: Lavash, Tavern Yerevan..."
                      : "Search e.g. Lavash, Tavern Yerevan..."
                  }
                  className="w-full rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] pl-9 pr-9 py-2.5 text-sm outline-none focus:border-emerald-500"
                />
                {searchingPlaces && (
                  <Loader2 className="w-4 h-4 animate-spin text-emerald-500 absolute right-3 top-1/2 -translate-y-1/2" />
                )}
              </div>

              {selectedAutoFill && (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    {lang === "hy"
                      ? `Ավտոմատ լրացված է՝ «${selectedAutoFill.name}» (${selectedAutoFill.address || selectedAutoFill.city})`
                      : `Auto-filled from map: "${selectedAutoFill.name}" (${selectedAutoFill.address || selectedAutoFill.city})`}
                  </span>
                </div>
              )}

              {placeSearchResults.length > 0 && (
                <div className="max-h-56 overflow-y-auto rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] divide-y divide-[hsl(var(--border))]">
                  {placeSearchResults.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      disabled={item.alreadyRegistered}
                      onClick={() => handleSelectAutoFillPlace(item)}
                      className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors ${
                        item.alreadyRegistered
                          ? "opacity-55 cursor-not-allowed bg-[hsl(var(--muted))]/30"
                          : "hover:bg-emerald-500/10 cursor-pointer"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-bold text-[hsl(var(--foreground))] truncate">
                          {item.name}
                        </p>
                        <p className="text-[11px] text-[hsl(var(--muted-foreground))] truncate flex items-center gap-1">
                          <MapPin className="w-3 h-3 shrink-0" />
                          {item.address || item.city || "Armenia"} • {item.category || "HoReCa"}
                        </p>
                      </div>
                      {item.alreadyRegistered ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-500/15 text-slate-600 dark:text-slate-300 shrink-0">
                          {lang === "hy" ? "Արդեն ցանցում է" : lang === "ru" ? "Уже в сети" : "Already in network"}
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 shrink-0">
                          {lang === "hy" ? "Ընտրել" : "Auto-fill"}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className={styles.formGroup}>
              <label>{t.register.businessNameLabel}</label>
              <input value={name} onChange={(e) => setName(e.target.value)} type="text" placeholder={t.register.businessNamePlaceholder} />
            </div>
            <div className={styles.formGroup}>
              <label>{t.register.industryCategory}</label>
              <select value={category} onChange={(e) => setCategory(e.target.value)}>
                {CATEGORIES.filter((c) => c.slug === "horeca").map((c) => (
                  <option key={c.id} value={c.slug}>{c.name}</option>
                ))}
              </select>
            </div>

            {category === "horeca" && (() => {
              const activeLoyaltyCfg = getVenueLoyaltyConfig(venueSubtype);
              const clampedPercent = clampMenuCoinsPercent(menuCoinsPercent, venueSubtype);
              const sampleCoins = calculateMenuCoins(activeLoyaltyCfg.sampleCheckAmd, clampedPercent);
              return (
                <div className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-4 sm:p-5 space-y-4">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-xs font-bold text-[hsl(var(--foreground))]">
                        {lang === "hy"
                          ? "Արդյո՞ք սա հանդիսության սրահ է"
                          : lang === "ru"
                          ? "Формат заведения (банкетный зал или ресторан)"
                          : "Venue Format (Restaurant or Banquet Hall)"}
                      </span>
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                        <Coins className="w-3 h-3" />
                        {getLocalizedText(activeLoyaltyCfg.shortTag, lang)}
                      </span>
                    </div>
                    <p className="text-xs text-[hsl(var(--muted-foreground))] leading-relaxed">
                      {lang === "hy"
                        ? "Եթե հաստատությունը միայն հանդիսության սրահ է, մեծ արժեքների պատճառով գործում է ավելի քիչ տոկոսային սանդղակ (մինչև 1.5%), որպեսզի հաճախորդը ստանա տպավորիչ միավորներ՝ առանց ավելորդ ծախսի:"
                        : lang === "ru"
                        ? "Если заведение — исключительно банкетный зал, из-за высоких чеков действует сниженная шкала (до 1.5%), сохраняющая вашу маржу."
                        : "Banquet-only venues use a lower Coins cap (up to 1.5%) suited for large event bills, keeping margins safe."}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {VENUE_SUBTYPE_ORDER.map((subtypeId) => {
                      const opt = VENUE_LOYALTY_CONFIGS[subtypeId];
                      const selected = venueSubtype === subtypeId;
                      return (
                        <button
                          key={subtypeId}
                          type="button"
                          onClick={() => {
                            setVenueSubtype(subtypeId);
                            setMenuCoinsPercent(opt.recommendedPercent);
                          }}
                          className={`text-left rounded-xl border p-3 transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                            selected
                              ? "border-emerald-600 bg-emerald-500/8 dark:bg-emerald-500/12 ring-1 ring-emerald-600/30"
                              : "border-[hsl(var(--border))] bg-[hsl(var(--background))]/50 hover:border-[hsl(var(--foreground))]/30"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-xs font-bold text-[hsl(var(--foreground))] leading-snug">
                              {getLocalizedText(opt.label, lang)}
                            </span>
                            {selected && (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            )}
                          </div>
                          <div className="space-y-1">
                            <span className="inline-block text-[10px] font-semibold px-2 py-0.5 rounded-md bg-[hsl(var(--muted))] text-[hsl(var(--foreground))]/80">
                              {getLocalizedText(opt.shortTag, lang)}
                            </span>
                            <p className="text-[11px] text-[hsl(var(--muted-foreground))] leading-snug">
                              {getLocalizedText(opt.description, lang)}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Starting Menu Loyalty Rate */}
                  <div className="pt-3 border-t border-[hsl(var(--border))] space-y-2.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-xs font-bold text-[hsl(var(--foreground))]">
                        {lang === "hy"
                          ? "Մենյուի արժեքից միավորների կուտակման տոկոսը"
                          : lang === "ru"
                          ? "Процент кешбэка от суммы меню"
                          : "Menu Coins Reward Rate"}
                      </span>
                      <span className="text-xs font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
                        {formatCoinsPercent(clampedPercent)}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {activeLoyaltyCfg.presets.map((preset) => {
                        const isSelected = clampedPercent === preset.percent;
                        return (
                          <button
                            key={preset.percent}
                            type="button"
                            onClick={() => setMenuCoinsPercent(preset.percent)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer flex items-center gap-1.5 ${
                              isSelected
                                ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                                : "bg-[hsl(var(--background))] text-[hsl(var(--foreground))] border-[hsl(var(--border))] hover:border-emerald-500/50"
                            }`}
                          >
                            <span className="tabular-nums">{formatCoinsPercent(preset.percent)}</span>
                            {preset.isRecommended && (
                              <span
                                className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
                                  isSelected
                                    ? "bg-white/20 text-white"
                                    : "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                                }`}
                              >
                                {lang === "hy" ? "Խորհուրդ" : lang === "ru" ? "Оптим." : "Best"}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    <div className="rounded-xl bg-[hsl(var(--muted))]/40 border border-[hsl(var(--border))]/70 px-3.5 py-2.5 text-[11px] text-[hsl(var(--muted-foreground))] space-y-1">
                      <p className="leading-relaxed">
                        {getLocalizedText(activeLoyaltyCfg.salesManagerAdvice, lang)}
                      </p>
                      <p className="font-semibold text-[hsl(var(--foreground))] tabular-nums">
                        {lang === "hy"
                          ? `Օրինակ՝ ${activeLoyaltyCfg.sampleCheckAmd.toLocaleString()} AMD մենյուից հաճախորդը կստանա ${sampleCoins.toLocaleString()} միավոր։ Կարող եք փոխել նաև Dashboard-ից:`
                          : lang === "ru"
                          ? `Пример: с меню на ${activeLoyaltyCfg.sampleCheckAmd.toLocaleString()} AMD гость получит ${sampleCoins.toLocaleString()} Coin. Можно изменить в Dashboard.`
                          : `Example: a ${activeLoyaltyCfg.sampleCheckAmd.toLocaleString()} AMD menu earns ${sampleCoins.toLocaleString()} Coins. Editable anytime in Dashboard.`}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })()}
            <div className={styles.formGroup}>
              <label>{t.register.businessDescLabel}</label>
              <textarea
                value={shortDesc}
                onChange={(e) => setShortDesc(e.target.value)}
                placeholder={t.register.businessDescPlaceholder}
                rows={3}
                required
              />
            </div>
            <div className={styles.formGroup}>
              <label>{t.register.foundedYearText}</label>
              <input
                value={foundedYear}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === "") {
                    setFoundedYear("");
                    return;
                  }
                  const numericVal = parseInt(val, 10);
                  if (!isNaN(numericVal)) {
                    setFoundedYear(numericVal > CURRENT_YEAR ? CURRENT_YEAR.toString() : val);
                  }
                }}
                type="number"
                min="1900"
                max={CURRENT_YEAR}
                placeholder={`e.g., ${CURRENT_YEAR - 10}`}
              />
            </div>
          </div>
        )}

        {/* Step: Location & International Contact */}
        {isContactStep && (
          <div className="space-y-4">
            <div className={styles.formGroup}>
              <label>{t.register.cityLabel}</label>
              <LocationSelect
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Select Region/City/Village"
              />
            </div>
            <div className={styles.formGroup}>
              <label>{t.register.mapPicker}</label>
              <LocationPicker
                lat={lat}
                lng={lng}
                onLocationChange={(newLat, newLng, addr, extractedCity) => {
                  setLat(newLat);
                  setLng(newLng);
                  setAddress(addr.split(",").slice(0, 2).join(",").trim());
                  if (extractedCity) {
                    setCity(extractedCity);
                  }
                }}
              />
            </div>
            <div className={styles.formGroup}>
              <label>{t.register.addressDetails}</label>
              <input value={address} onChange={(e) => setAddress(e.target.value)} type="text" placeholder={t.register.addressPlaceholder} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className={styles.formGroup}>
                <label>{t.register.contactPhone}</label>
                <InternationalPhoneInput
                  value={phone}
                  onChange={(e164, meta) => {
                    if (e164 !== phone) {
                      setPhoneOtpVerified(false);
                      setPhoneVerificationToken("");
                    }
                    setPhone(e164);
                    setPhoneCountry(meta.countryIso);
                    setPhoneValid(meta.isValid);
                  }}
                  required
                />
              </div>
              <div className={styles.formGroup}>
                <label>{t.register.contactEmailLabel}</label>
                <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" placeholder="vendor@domain.am" />
              </div>
            </div>
            <div className={styles.formGroup}>
              <label>{t.register.websiteOptional}</label>
              <input value={website} onChange={(e) => setWebsite(e.target.value)} type="url" placeholder="https://website.am" />
            </div>
          </div>
        )}

        {/* Step: Phone OTP Verification & Review */}
        {isVerifyStep && (
          <div className="space-y-5">
            <div className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--muted))]/30 p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-sm text-[hsl(var(--foreground))]">{name}</span>
                {selectedAutoFill && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                    {lang === "hy" ? "Կապված քարտեզին" : "Map linked"}
                  </span>
                )}
              </div>
              <p className="text-[hsl(var(--muted-foreground))]">
                {city} • {address}
              </p>
              <p className="text-[hsl(var(--muted-foreground))] font-mono">
                {phone} • {email || accountEmail || currentUser?.email}
              </p>
            </div>

            <div className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--background))] p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-[hsl(var(--foreground))] flex items-center gap-2">
                    <Phone className="w-4 h-4 text-emerald-500" />
                    {lang === "hy"
                      ? "Հեռախոսահամարի SMS նույնականացում"
                      : lang === "ru"
                      ? "SMS-подтверждение номера"
                      : "SMS Phone Verification"}
                  </h3>
                  <p className="text-xs text-[hsl(var(--muted-foreground))] mt-1">
                    {lang === "hy"
                      ? `Հաստատման կոդը կուղարկվի ${phone} համարին։ Հաջորդ փուլում հաստատման հղումը կուղարկվի նաև Ձեր էլ. հասցեին։`
                      : `A 6-digit verification code will be sent to ${phone}. Next, an activation link will be sent to your email.`}
                  </p>
                </div>
                {phoneOtpVerified && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 shrink-0">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {lang === "hy" ? "Հաստատված" : "Verified"}
                  </span>
                )}
              </div>

              {!phoneOtpVerified && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={sendingOtp || resendCooldown > 0}
                      onClick={handleSendOtp}
                      className="px-4 py-2 rounded-xl bg-[hsl(var(--foreground))] text-[hsl(var(--background))] text-xs font-bold hover:opacity-90 disabled:opacity-50 transition-all cursor-pointer"
                    >
                      {sendingOtp
                        ? "..."
                        : resendCooldown > 0
                        ? `${lang === "hy" ? "Կրկին ուղարկել" : "Resend"} (${resendCooldown}s)`
                        : otpSentToPhone
                        ? lang === "hy"
                          ? "Ուղարկել նոր կոդ"
                          : "Resend SMS Code"
                        : lang === "hy"
                        ? "Ուղարկել SMS կոդը"
                        : "Send SMS Code"}
                    </button>
                  </div>

                  {otpSentToPhone && (
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                        placeholder="123456"
                        className="w-40 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] px-3.5 py-2 text-center font-mono text-base font-bold tracking-widest outline-none focus:border-emerald-500"
                      />
                      <button
                        type="button"
                        disabled={verifyingOtp || otpCode.length !== 6}
                        onClick={handleVerifyOtp}
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50 transition-colors"
                      >
                        {verifyingOtp
                          ? "..."
                          : lang === "hy"
                          ? "Հաստատել կոդը"
                          : lang === "ru"
                          ? "Подтвердить код"
                          : "Verify Code"}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {otpFeedback && (
                <div
                  className={`rounded-xl px-3.5 py-2.5 text-xs font-medium border ${
                    otpFeedback.type === "success"
                      ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
                      : "bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-rose-400"
                  }`}
                >
                  {otpFeedback.text}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Navigation Buttons */}
        <div className={styles.navigation}>
          <button
            type="button"
            onClick={() => {
              if (step > 0) setStep((s) => s - 1);
              else router.push("/signin");
            }}
            className={styles.btnBack}
          >
            <ChevronLeft className="h-4 w-4" /> {t.register.back}
          </button>

          {step < stepsList.length - 1 ? (
            <button
              type="button"
              onClick={handleNext}
              disabled={!canProceed()}
              className={styles.btnNext}
            >
              {t.register.nextStep} <ChevronRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSubmit}
              disabled={loading || !phoneOtpVerified}
              className={`${styles.btnNext} bg-green-600 hover:bg-green-700 shadow-green-500/20 disabled:opacity-50`}
            >
              {loading ? t.register.registering : t.register.completeActivate}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
