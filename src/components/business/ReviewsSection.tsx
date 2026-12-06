"use client";
import React, { useState, useEffect, useCallback } from "react";
import api from "@/lib/api";
import { Star, ThumbsUp, MessageSquare, CheckCircle, AlertCircle, Loader2, User, Camera, X, Upload, MapPin } from "lucide-react";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { getApiUrl } from "@/lib/utils";
import { useI18n } from "@/i18n";
import styles from "./ReviewsSection.module.scss";

interface Review {
  _id: string;
  author: { _id: string; name: string; avatar?: string } | null;
  authorName: string;
  location?: { _id: string; name: string; address?: string; city?: string } | null;
  rating: number;
  comment: string;
  isVerified: boolean;
  helpfulCount: number;
  createdAt: string;
  image?: string;
  images?: string[];
  videos?: string[];
}

interface ReviewsSectionProps {
  businessId: string;              // MongoDB ObjectId (24-char hex)
  businessSlug: string;            // used for localStorage fallback
  initialRating?: number;
  initialReviewCount?: number;
  locations?: any[];
  selectedLocationId?: string;
  onRatingUpdate?: (rating: number, reviewCount: number) => void;
}

// ─── Star display helper ──────────────────────────────────────────────────────
function StarRow({ value, size = 16 }: { value: number; size?: number }) {
  return (
    <span className={styles.starRow}>
      {[1, 2, 3, 4, 5].map((s) => (
        <Star
          key={s}
          style={{ width: size, height: size }}
          className={s <= Math.round(value) ? styles.starFilled : styles.starEmpty}
        />
      ))}
    </span>
  );
}

// ─── Relative time ────────────────────────────────────────────────────────────
function timeAgo(iso?: string, locale: string = "hy"): string {
  if (!iso) return locale === "hy" ? "Հենց նոր" : locale === "ru" ? "Только что" : "Just now";
  const dateObj = new Date(iso);
  const timeMs = dateObj.getTime();
  if (isNaN(timeMs)) return locale === "hy" ? "Հենց նոր" : locale === "ru" ? "Только что" : "Just now";

  const diffMs = Date.now() - timeMs;
  if (diffMs < 0) return locale === "hy" ? "Հենց նոր" : locale === "ru" ? "Только что" : "Just now";

  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) {
    return locale === "hy" ? "Հենց նոր" : locale === "ru" ? "Только что" : "Just now";
  }
  if (mins < 60) {
    return locale === "hy"
      ? `${mins} ր առաջ`
      : locale === "ru"
      ? `${mins} мин. назад`
      : `${mins}m ago`;
  }
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) {
    return locale === "hy"
      ? `${hrs} ժ առաջ`
      : locale === "ru"
      ? `${hrs} ч. назад`
      : `${hrs}h ago`;
  }
  const days = Math.floor(hrs / 24);
  if (days < 30) {
    return locale === "hy"
      ? `${days} օր առաջ`
      : locale === "ru"
      ? `${days} дն. назад`
      : `${days}d ago`;
  }
  const dateStr = dateObj.toLocaleDateString(locale === "hy" ? "hy-AM" : locale === "ru" ? "ru-RU" : "en-US", {
    day: "numeric",
    month: "short",
    year: "numeric"
  });
  const timeStr = dateObj.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  return `${dateStr} • ${timeStr}`;
}

// ─── Avatar initials ──────────────────────────────────────────────────────────
function Avatar({ name }: { name: string }) {
  const initials = name
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
  return <div className={styles.avatar}>{initials || <User size={14} />}</div>;
}

// ─── Rating distribution bar ──────────────────────────────────────────────────
function RatingBar({ count, total }: { count: number; total: number }) {
  const pct = total > 0 ? (count / total) * 100 : 0;
  return (
    <div className={styles.ratingBar}>
      <div className={styles.ratingBarFill} style={{ width: `${pct}%` }} />
    </div>
  );
}

// ─── Mathematical rating distributor helper ──────────────────────────────────
function computeDistribution(reviewList: Review[]): Record<number, number> {
  const dist: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  reviewList.forEach((r) => {
    if (r.rating >= 1 && r.rating <= 5) {
      dist[r.rating] = (dist[r.rating] || 0) + 1;
    }
  });
  return dist;
}

// ─── Main Component ───────────────────────────────────────────────────────────
export default function ReviewsSection({
  businessId,
  businessSlug,
  initialRating = 0,
  initialReviewCount = 0,
  locations = [],
  selectedLocationId,
  onRatingUpdate
}: ReviewsSectionProps) {
  const { currentUser } = useAuth();
  const { showToast } = useToast();
  const { t, locale } = useI18n();
  const isBackend = /^[0-9a-fA-F]{24}$/.test(businessId);

  // ── state ──
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [hoverRating, setHoverRating] = useState(0);
  const [selectedRating, setSelectedRating] = useState(0);
  const [comment, setComment] = useState("");
  const [commentLength, setCommentLength] = useState(0);
  const MAX_CHARS = 1000;

  const [submitting, setSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [submitError, setSubmitError] = useState("");

  const [helpfulSet, setHelpfulSet] = useState<Set<string>>(new Set());
  const [mediaFiles, setMediaFiles] = useState<{ url: string; type: 'image' }[]>([]);
  const [imageUploading, setImageUploading] = useState(false);
  const [guestName, setGuestName] = useState(currentUser?.name || currentUser?.username || "");
  const [branchSummaries, setBranchSummaries] = useState<any[]>(locations);
  const [branchFilterId, setBranchFilterId] = useState<string>(selectedLocationId || "all");
  const [reviewBranchId, setReviewBranchId] = useState<string>(selectedLocationId || locations[0]?._id || "");

  useEffect(() => {
    if (Array.isArray(locations) && locations.length > 0 && branchSummaries.length === 0) {
      setBranchSummaries(locations);
      if (!reviewBranchId) {
        setReviewBranchId(selectedLocationId || locations[0]._id || "");
      }
    }
  }, [locations, branchSummaries.length, selectedLocationId, reviewBranchId]);

  useEffect(() => {
    if (selectedLocationId) {
      setBranchFilterId(selectedLocationId);
      setReviewBranchId(selectedLocationId);
    }
  }, [selectedLocationId]);

  // Update guestName if currentUser loads asynchronously
  useEffect(() => {
    const userDisplayName = currentUser?.name || currentUser?.username;
    if (userDisplayName && guestName !== userDisplayName) {
      setGuestName(userDisplayName);
    }
  }, [currentUser, guestName]);

  const handleMediaChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    if (mediaFiles.length + files.length > 5) {
      setSubmitError("You can upload a maximum of 5 files.");
      return;
    }

    setImageUploading(true);

    try {
      const newMedia: { url: string; type: 'image' }[] = [];
      for (const file of files) {
        if (!file.type.startsWith('image/')) {
          throw new Error("Only images are allowed");
        }
        if (file.size > 15 * 1024 * 1024) {
          throw new Error("Image size must be less than 15MB");
        }

        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = (event) => {
            const img = new Image();
            img.onload = () => {
              const canvas = document.createElement('canvas');
              let width = img.width;
              let height = img.height;
              const max_size = 1024;
              
              if (width > height && width > max_size) {
                height *= max_size / width;
                width = max_size;
              } else if (height > max_size) {
                width *= max_size / height;
                height = max_size;
              }
              
              canvas.width = width;
              canvas.height = height;
              const ctx = canvas.getContext('2d');
              ctx?.drawImage(img, 0, 0, width, height);
              resolve(canvas.toDataURL('image/jpeg', 0.7));
            };
            img.onerror = () => reject(new Error("Failed to process image"));
            if (event.target?.result) {
              img.src = event.target.result as string;
            }
          };
          reader.onerror = () => reject(new Error("Failed to read file"));
          reader.readAsDataURL(file);
        });

        newMedia.push({
          url: dataUrl,
          type: 'image'
        });
      }

      setMediaFiles(prev => [...prev, ...newMedia]);
      setSubmitError("");
    } catch (err: any) {
      setSubmitError(err.message || "Failed to process files");
    } finally {
      setImageUploading(false);
      e.target.value = '';
    }
  };

  const removeMedia = (index: number) => {
    setMediaFiles(prev => prev.filter((_, i) => i !== index));
  };

  // rating summary
  const [avgRating, setAvgRating] = useState(initialRating);
  const [reviewCount, setReviewCount] = useState(initialReviewCount);
  const [distribution, setDistribution] = useState<Record<number, number>>({
    1: 0, 2: 0, 3: 0, 4: 0, 5: 0,
  });

  // ── fetch reviews ──
  const fetchReviews = useCallback(async (p = 1, activeLocFilter = branchFilterId) => {
    if (!isBackend) return;
    setLoading(true);
    try {
      const locParam = activeLocFilter && activeLocFilter !== "all" ? `&locationId=${encodeURIComponent(activeLocFilter)}` : "";
      const res = await api.get(
        `/businesses/${businessId}/reviews?page=${p}&limit=4${locParam}`
      );
      if (res.data?.success) {
        setReviews(res.data.data);
        setTotalPages(res.data.pagination?.total ?? 1);
        setPage(p);

        if (res.data.distribution) {
          setDistribution(res.data.distribution);
        }
        if (Array.isArray(res.data.branchSummaries)) {
          setBranchSummaries(res.data.branchSummaries);
          if (!reviewBranchId && res.data.branchSummaries.length > 0) {
            setReviewBranchId(selectedLocationId || res.data.branchSummaries[0]._id);
          }
          if (activeLocFilter && activeLocFilter !== "all") {
            const matchedBranch = res.data.branchSummaries.find((b: any) => String(b._id) === String(activeLocFilter));
            if (matchedBranch) {
              setAvgRating(matchedBranch.rating || 0);
              setReviewCount(matchedBranch.reviewCount || 0);
            }
          } else {
            const totalReviewsAcrossAll = res.data.pagination?.total_count ?? initialReviewCount;
            setReviewCount(totalReviewsAcrossAll);
            const sumWeighted = res.data.branchSummaries.reduce(
              (acc: number, b: any) => acc + (Number(b.rating || 0) * Number(b.reviewCount || 0)),
              0
            );
            const sumCounts = res.data.branchSummaries.reduce((acc: number, b: any) => acc + Number(b.reviewCount || 0), 0);
            if (sumCounts > 0) {
              setAvgRating(Math.round((sumWeighted / sumCounts) * 10) / 10);
            } else {
              setAvgRating(initialRating);
            }
          }
        }
      }
    } catch (err) {
      console.warn("Could not load reviews", err);
    } finally {
      setLoading(false);
    }
  }, [businessId, isBackend, branchFilterId, initialRating, initialReviewCount, selectedLocationId, reviewBranchId]);

  // Fallback localStorage reviews for local businesses
  const loadLocalReviews = useCallback(() => {
    try {
      const raw = localStorage.getItem(`armbiz-reviews-${businessSlug}`);
      const parsed: Review[] = raw ? JSON.parse(raw) : [];

      setReviews(parsed);

      const totalCount = parsed.length;
      let calculatedAvg = 0;
      if (totalCount > 0) {
        const sum = parsed.reduce((acc, r) => acc + (r.rating || 0), 0);
        calculatedAvg = Math.round((sum / totalCount) * 10) / 10;
      }

      setAvgRating(calculatedAvg);
      setReviewCount(totalCount);
      onRatingUpdate?.(calculatedAvg, totalCount);

      setDistribution(computeDistribution(parsed));
      setTotalPages(Math.ceil(parsed.length / 3) || 1);
    } catch { /* ignore */ }
  }, [businessSlug, onRatingUpdate]);

  useEffect(() => {
    if (isBackend) {
      fetchReviews(1, branchFilterId);
    } else {
      loadLocalReviews();
      setPage(1);
    }
  }, [businessId, isBackend, branchFilterId, fetchReviews, loadLocalReviews]);

  // Sync initial counts when props change
  useEffect(() => { setAvgRating(initialRating); }, [initialRating]);
  useEffect(() => { setReviewCount(initialReviewCount); }, [initialReviewCount]);

  // ── submit review ──
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError("");
    if (!selectedRating) { setSubmitError("Please choose a star rating."); return; }
    if (comment.trim().length < 10) { setSubmitError("Comment must be at least 10 characters."); return; }
    // Note: photos are optional — don't block submission if no files uploaded

    setSubmitting(true);

    if (isBackend) {
      try {
        if (!currentUser) {
          setSubmitError(
            locale === "hy"
              ? "Գնահատական թողնելու համար անհրաժեշտ է մուտք գործել Ձեր հաշիվ։"
              : "Please sign in to submit a review."
          );
          setSubmitting(false);
          return;
        }

        const images = mediaFiles
          .filter(m => m.type === 'image')
          .map(m => m.url);
        const videos = mediaFiles
          .filter(m => (m as any).type === 'video')
          .map(m => m.url);

        const res = await api.post(
          `/businesses/${businessId}/reviews`,
          {
            rating: selectedRating,
            comment: comment.trim(),
            locationId: reviewBranchId || undefined,
            images: images.length > 0 ? images : undefined,
            videos: videos.length > 0 ? videos : undefined,
          }
        );

        if (res.data?.success) {
          await fetchReviews(1, branchFilterId);
          window.dispatchEvent(new Event("reviewsUpdated"));

          // Fetch updated aggregate for parent display
          try {
            const bizRes = await api.get(`/businesses/${businessId}`);
            if (bizRes.data?.success && bizRes.data.data) {
              onRatingUpdate?.(bizRes.data.data.rating || 0, bizRes.data.data.reviewCount || 0);
            }
          } catch { /* ignore */ }

          setSubmitSuccess(true);
          setSelectedRating(0);
          setComment("");
          setCommentLength(0);
          setMediaFiles([]);
          setTimeout(() => setSubmitSuccess(false), 3500);
        }
      } catch (err: any) {
        const msg = err.response?.data?.message || "Something went wrong. Please try again.";
        setSubmitError(msg);
      }
    } else {
      // localStorage fallback for mock businesses
      const images = mediaFiles.filter(m => m.type === 'image').map(m => m.url);
      const videos = mediaFiles.filter(m => (m as any).type === 'video').map(m => m.url);

      const newReview: Review & { userUsername?: string; userEmail?: string; businessSlug?: string; businessName?: string } = {
        _id: `local-${Date.now()}`,
        author: currentUser ? { _id: String((currentUser as any)._id || (currentUser as any).id || "user"), name: currentUser.name || currentUser.username || "Anonymous" } : null,
        authorName: currentUser?.name || currentUser?.username || guestName.trim() || "Anonymous",
        userUsername: currentUser?.username || "",
        userEmail: currentUser?.email || "",
        businessSlug: businessSlug,
        rating: selectedRating,
        comment: comment.trim(),
        isVerified: false,
        helpfulCount: 0,
        createdAt: new Date().toISOString(),
        images: images.length > 0 ? images : undefined,
        videos: videos.length > 0 ? videos : undefined,
      };
      let updated: Review[] = [];
      const existingIdx = reviews.findIndex(
        (r) =>
          r._id.startsWith("local-") &&
          (r.authorName === newReview.authorName ||
            (newReview.userUsername && (r as any).userUsername === newReview.userUsername))
      );

      if (existingIdx !== -1) {
        updated = [...reviews];
        updated[existingIdx] = {
          ...updated[existingIdx],
          ...newReview,
          _id: updated[existingIdx]._id,
        };
      } else {
        updated = [newReview, ...reviews];
      }

      setReviews(updated);
      try {
        localStorage.setItem(`armbiz-reviews-${businessSlug}`, JSON.stringify(updated));
        if (currentUser) {
          const userReviewsStr = localStorage.getItem("armbiz_user_reviews");
          let userReviews: any[] = userReviewsStr ? JSON.parse(userReviewsStr) : [];
          const uIdx = userReviews.findIndex((r) => r.businessSlug === businessSlug);
          if (uIdx !== -1) {
            userReviews[uIdx] = { ...userReviews[uIdx], ...newReview, _id: userReviews[uIdx]._id };
          } else {
            userReviews.unshift(newReview);
          }
          localStorage.setItem("armbiz_user_reviews", JSON.stringify(userReviews));
        }
        window.dispatchEvent(new Event("reviewsUpdated"));
      } catch { /* ignore */ }

      // Recalculate based on all user-added reviews
      const userAdded = updated.filter(r => r._id.startsWith("local-"));
      const userCount = userAdded.length;
      let rounded = 0;
      if (userCount > 0) {
        const userSum = userAdded.reduce((sum, r) => sum + r.rating, 0);
        rounded = Math.round((userSum / userCount) * 10) / 10;
      }

      setAvgRating(rounded);
      setReviewCount(userCount);
      onRatingUpdate?.(rounded, userCount);

      // Update distribution
      setDistribution(computeDistribution(updated));

      setSubmitSuccess(true);
      setSelectedRating(0);
      setComment("");
      setCommentLength(0);
      setMediaFiles([]);
      setTimeout(() => setSubmitSuccess(false), 3500);
    }

    setSubmitting(false);
  };

  // ── helpful ──
  const handleHelpful = async (reviewId: string) => {
    if (!currentUser) {
      showToast();
      return;
    }
    if (helpfulSet.has(reviewId)) return;
    setHelpfulSet((prev) => new Set([...prev, reviewId]));
    setReviews((prev) =>
      prev.map((r) => (r._id === reviewId ? { ...r, helpfulCount: r.helpfulCount + 1 } : r))
    );

    if (isBackend) {
      try {
        await api.post(`/businesses/${businessId}/reviews/${reviewId}/helpful`);
      } catch { /* optimistic – ignore error */ }
    }
  };


  return (
    <section className={styles.section}>
      {/* ── Header ── */}
      <div className={styles.header}>
        <MessageSquare className={styles.headerIcon} />
        <h2 className={styles.title}>{t.reviewsSection?.title || "Reviews & Ratings"}</h2>
      </div>

      {/* ── Summary ── */}
      <div className={styles.summary}>
        <div className={styles.summaryLeft}>
          <span className={styles.bigRating}>{avgRating > 0 ? avgRating.toFixed(1) : "–"}</span>
          <StarRow value={avgRating} size={22} />
          <span className={styles.reviewMeta}>
            {reviewCount} {t.business?.reviews || "reviews"}
          </span>
        </div>
        <div className={styles.summaryRight}>
          {[5, 4, 3, 2, 1].map((star) => (
            <div key={star} className={styles.distRow}>
              <span className={styles.distLabel}>{star}</span>
              <Star size={12} className={styles.distStar} />
              <RatingBar count={distribution[star] ?? 0} total={reviewCount} />
              <span className={styles.distCount}>{distribution[star] ?? 0}</span>
            </div>
          ))}
        </div>
      </div>

      {/* ── Branch Rating Filter Pills (when multiple branches exist) ── */}
      {isBackend && branchSummaries.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 mb-5">
          <button
            type="button"
            onClick={() => {
              setBranchFilterId("all");
              fetchReviews(1, "all");
            }}
            className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
              branchFilterId === "all"
                ? "bg-emerald-600 text-white border-emerald-600"
                : "border-[hsl(var(--border))] bg-[hsl(var(--card))] text-[hsl(var(--foreground))] hover:bg-[hsl(var(--muted))]"
            }`}
          >
            {locale === "hy" ? "Բոլոր մասնաճյուղերը" : locale === "ru" ? "Все филиалы" : "All Branches"}
          </button>
          {branchSummaries.map((loc: any) => {
            const active = String(branchFilterId) === String(loc._id);
            return (
              <button
                key={loc._id}
                type="button"
                onClick={() => {
                  setBranchFilterId(String(loc._id));
                  setReviewBranchId(String(loc._id));
                  fetchReviews(1, String(loc._id));
                }}
                className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                  active
                    ? "bg-emerald-600 text-white border-emerald-600"
                    : "border-[hsl(var(--border))] bg-[hsl(var(--card))] text-[hsl(var(--foreground))] hover:bg-[hsl(var(--muted))]"
                }`}
              >
                <MapPin className="w-3 h-3" />
                <span>{loc.name}</span>
                <span className="opacity-85">★ {(loc.rating || 0).toFixed(1)} ({loc.reviewCount || 0})</span>
              </button>
            );
          })}
        </div>
      )}

      <div className={styles.contentWrapper}>
        {/* ── Write Review Form ── */}
        <div className={styles.formColumn}>
          <div className={styles.formCard}>
            <h3 className={styles.formTitle}>{t.reviewsSection?.writeReview || "Write a Review"}</h3>

            {!currentUser && isBackend ? (
              <div className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--muted))]/30 p-4 text-center space-y-3">
                <p className="text-xs text-[hsl(var(--muted-foreground))] leading-relaxed">
                  {locale === "hy"
                    ? "Արդար վարկանիշ ապահովելու համար կարծիք և գնահատական կարող են թողնել միայն մուտք գործած օգտատերերը։"
                    : locale === "ru"
                    ? "Чтобы оценки оставались честными, отзывы доступны только авторизованным пользователям."
                    : "To keep ratings fair, only signed-in users can submit a review."}
                </p>
                <Link
                  href="/signin"
                  className="inline-flex items-center justify-center px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
                >
                  {locale === "hy" ? "Մուտք գործել" : locale === "ru" ? "Войти" : "Sign In"}
                </Link>
              </div>
            ) : submitSuccess ? (
              <div className={styles.successBanner}>
                <CheckCircle size={18} />
                Your review has been submitted! Thank you for your feedback.
              </div>
            ) : (
              <form onSubmit={handleSubmit} className={styles.form} noValidate>
                {branchSummaries.length > 0 && (
                  <div className={styles.guestNameField}>
                    <label className={styles.label} htmlFor="review-branch-select">
                      {locale === "hy" ? "Ընտրեք մասնաճյուղը *" : locale === "ru" ? "Выберите филиал *" : "Select Branch *"}
                    </label>
                    <select
                      id="review-branch-select"
                      value={reviewBranchId}
                      onChange={(e) => setReviewBranchId(e.target.value)}
                      className={styles.inputField}
                      required
                    >
                      {branchSummaries.map((loc: any) => (
                        <option key={loc._id} value={loc._id}>
                          {loc.name} ({loc.address}, {loc.city})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className={styles.guestNameField}>
                  <label className={styles.label} htmlFor="guest-name">
                    {t.reviewsSection?.yourName || "Your Name *"}
                    {currentUser && (
                      <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-normal ml-2">
                        ({locale === "hy" ? "Մուտք գործված հաշիվ" : locale === "ru" ? "Авторизоваն" : "Logged in"})
                      </span>
                    )}
                  </label>
                  <input
                    type="text"
                    id="guest-name"
                    value={guestName}
                    placeholder={t.reviewsSection?.enterName || "Enter your name"}
                    onChange={(e) => setGuestName(e.target.value)}
                    className={`${styles.inputField} ${
                      currentUser ? "opacity-80 cursor-not-allowed bg-[hsl(var(--muted))]/50" : ""
                    }`}
                    disabled={Boolean(currentUser)}
                    readOnly={Boolean(currentUser)}
                    required
                  />
                </div>

                {/* Star selector */}
                <div className={styles.starSelector}>
                  <label className={styles.label}>{t.reviewsSection?.yourRating || "Your Rating *"}</label>
                  <div className={styles.starButtons}>
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        className={styles.starBtn}
                        onMouseEnter={() => setHoverRating(star)}
                        onMouseLeave={() => setHoverRating(0)}
                        onClick={() => setSelectedRating(star)}
                        aria-label={`Rate ${star} star${star > 1 ? "s" : ""}`}
                      >
                        <Star
                          size={28}
                          className={`${styles.starIcon} ${star <= (hoverRating || selectedRating)
                            ? styles.starActive
                            : styles.starInactive
                            }`}
                        />
                      </button>
                    ))}
                    {selectedRating > 0 && (
                      <span className={styles.ratingLabel}>
                        {["", "Poor", "Fair", "Good", "Very Good", "Excellent"][selectedRating]}
                      </span>
                    )}
                  </div>
                </div>

                {/* Comment textarea */}
                <div className={styles.commentField}>
                  <label className={styles.label} htmlFor="review-comment">
                    {t.reviewsSection?.yourReview || "Your Review *"}
                  </label>
                  <textarea
                    id="review-comment"
                    rows={4}
                    value={comment}
                    maxLength={MAX_CHARS}
                    placeholder={t.reviewsSection?.reviewPlaceholder || "Share your honest experience with this business. What did you like? What could be improved? (minimum 10 characters)"}
                    onChange={(e) => {
                      setComment(e.target.value);
                      setCommentLength(e.target.value.length);
                    }}
                    className={styles.textarea}
                    required
                  />
                  <div className={styles.charCount}>
                    <span className={commentLength > MAX_CHARS * 0.9 ? styles.charWarn : ""}>
                      {commentLength}
                    </span>
                    /{MAX_CHARS}
                  </div>
                </div>

                {/* Image/Video upload */}
                <div className={styles.imageUploadField}>
                  <label className={styles.label}>{t.reviewsSection?.addPhoto || "Add Photo * (Required, Max 5)"}</label>
                  <div className={styles.fileInputWrapper} style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                    {/* Take Photo Button */}
                    <label className={styles.uploadTriggerBtn} style={{ flex: 1, justifyContent: 'center' }}>
                      <Camera size={16} />
                      {imageUploading ? "Processing..." : "Take Photo"}
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        onChange={handleMediaChange}
                        className={styles.fileInputHidden}
                        disabled={imageUploading || mediaFiles.length >= 5}
                      />
                    </label>

                    {/* Upload from Gallery Button */}
                    <label className={styles.uploadTriggerBtn} style={{ flex: 1, justifyContent: 'center' }}>
                      <Upload size={16} />
                      {imageUploading ? "Processing..." : "Upload Gallery"}
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        onChange={handleMediaChange}
                        className={styles.fileInputHidden}
                        disabled={imageUploading || mediaFiles.length >= 5}
                      />
                    </label>

                    {mediaFiles.length > 0 && (
                      <div className={styles.mediaPreviewGrid} style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginTop: '16px' }}>
                        {mediaFiles.map((media, index) => (
                          <div key={index} className={styles.imagePreviewContainer} style={{ position: 'relative', width: '80px', height: '80px', borderRadius: '8px', border: '1px solid hsl(var(--border))' }}>
                            {(media as any).type === 'video' ? (
                              <video src={media.url} className={styles.previewImage} style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '8px' }} />
                            ) : (
                              <img src={media.url} alt={`Preview ${index}`} className={styles.previewImage} style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '8px' }} />
                            )}
                            <button
                              type="button"
                              onClick={() => removeMedia(index)}
                              className={styles.removePreviewBtn}
                              title="Remove photo"
                              style={{ position: 'absolute', top: '-8px', right: '-8px', background: '#ef4444', color: '#ffffff', borderRadius: '50%', border: '2px solid #ffffff', padding: '4px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 4px rgba(0,0,0,0.2)', zIndex: 10 }}
                            >
                              <X size={12} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Error */}
                {submitError && (
                  <div className={styles.errorBanner}>
                    <AlertCircle size={16} />
                    {submitError}
                  </div>
                )}

                {/* Submit */}
                <button
                  type="submit"
                  disabled={submitting}
                  className={styles.submitBtn}
                  id="submit-review-btn"
                >
                  {submitting ? (
                    <>
                      <Loader2 size={16} className={styles.spin} />
                      Submitting…
                    </>
                  ) : (
                    <>
                      <Star size={16} />
                      {t.reviewsSection?.submitReview || "Submit Review"}
                    </>
                  )}
                </button>
              </form>
            )}
          </div>
        </div>

        {/* ── Review List ── */}
        <div className={styles.listColumn}>
          <div className={styles.list}>
            {loading && (
              <div className={styles.loadingRow}>
                <Loader2 size={20} className={styles.spin} />
                {locale === 'hy' ? "Բեռնվում են կարծիքները..." : "Loading reviews…"}
              </div>
            )}

            {!loading && reviews.length === 0 && (
              <div className={styles.emptyState}>
                <MessageSquare size={40} className={styles.emptyIcon} />
                <p>{locale === 'hy' ? "Կարծիքներ դեռ չկան: Եղեք առաջինը, ով կկիսվի իր տպավորություններով:" : "No reviews yet. Be the first to share your experience!"}</p>
              </div>
            )}

            {(!isBackend ? reviews.slice((page - 1) * 3, page * 3) : reviews).map((review, idx) => (
              <div
                key={review._id ? `${review._id}-${idx}` : `rev-${idx}`}
                className={styles.reviewCard}
                style={{ animationDelay: `${idx * 0.06}s` }}
              >
                <div className={styles.reviewHeader}>
                  <Avatar name={review.author?.name || review.authorName} />
                  <div className={styles.reviewMeta2}>
                    <span className={styles.reviewAuthor}>
                      {review.author?.name || review.authorName}
                    </span>
                    {review.isVerified && (
                      <span className={styles.verifiedBadge}>
                        <CheckCircle size={11} /> {locale === "hy" ? "Հաստատված այցելություն" : "Verified"}
                      </span>
                    )}
                    {review.location?.name && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                        <MapPin size={10} /> {review.location.name}
                      </span>
                    )}
                    <span className={styles.reviewTime}>{timeAgo(review.createdAt, locale)}</span>
                  </div>
                  <StarRow value={review.rating} size={14} />
                </div>

                <p className={styles.reviewComment}>{review.comment}</p>

                {/* Media Gallery */}
                {(review.image || (review.images && review.images.length > 0) || (review.videos && review.videos.length > 0)) && (
                  <div className={styles.reviewMediaGallery} style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '12px' }}>
                    {/* Fallback for legacy image */}
                    {review.image && !review.images?.length && (
                      <div className={styles.reviewImageContainer} style={{ width: '120px', height: '120px' }}>
                        <img src={review.image} alt="Review upload" className={styles.reviewImage} style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '8px' }} />
                      </div>
                    )}
                    {/* Multiple images */}
                    {review.images?.map((imgUrl, i) => (
                      <div key={`img-${i}`} className={styles.reviewImageContainer} style={{ width: '120px', height: '120px' }}>
                        <img src={imgUrl} alt="Review upload" className={styles.reviewImage} style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '8px', cursor: 'pointer' }} onClick={() => window.open(imgUrl, '_blank')} />
                      </div>
                    ))}
                    {/* Multiple videos */}
                    {review.videos?.map((vidUrl, i) => (
                      <div key={`vid-${i}`} className={styles.reviewImageContainer} style={{ width: '120px', height: '120px' }}>
                        <video src={vidUrl} controls className={styles.reviewVideo} style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '8px' }} />
                      </div>
                    ))}
                  </div>
                )}

                <div className={styles.reviewFooter}>
                  <button
                    className={`${styles.helpfulBtn} ${helpfulSet.has(review._id) ? styles.helpfulActive : ""}`}
                    onClick={() => handleHelpful(review._id)}
                    disabled={helpfulSet.has(review._id)}
                    aria-label="Mark as helpful"
                  >
                    <ThumbsUp size={13} />
                    {t.reviewsSection?.helpful || "Helpful"} {review.helpfulCount > 0 && `(${review.helpfulCount})`}
                  </button>
                </div>
              </div>
            ))}

            {/* Pagination */}
            {totalPages > 1 && (
              <div className={styles.pagination}>
                <button
                  className={styles.pageBtn}
                  onClick={() => {
                    if (isBackend) fetchReviews(page - 1);
                    else setPage(page - 1);
                  }}
                  disabled={page <= 1 || loading}
                >
                  ← Prev
                </button>
                <span className={styles.pageInfo}>
                  {page} / {totalPages}
                </span>
                <button
                  className={styles.pageBtn}
                  onClick={() => {
                    if (isBackend) fetchReviews(page + 1);
                    else setPage(page + 1);
                  }}
                  disabled={page >= totalPages || loading}
                >
                  Next →
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
