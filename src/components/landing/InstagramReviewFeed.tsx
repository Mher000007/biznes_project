"use client";
import React, { useEffect, useState, useRef } from "react";
import Link from "next/link";
import axios from "axios";
import { Heart, Loader2, ChevronLeft, ChevronRight, Volume2, VolumeX, ArrowLeft, MapPin, Star } from "lucide-react";
import { getApiUrl } from "@/lib/utils";
import { useI18n } from "@/i18n";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";

interface UserProfile {
  name: string;
  initials: string;
}

interface BizProfile {
  name: string;
  slug: string;
  address: string;
  city: string;
  images?: string[];
}

export interface ReviewMedia {
  url: string;
  type: 'image' | 'video';
}

interface ReviewCardData {
  id: string;
  user: UserProfile;
  biz: BizProfile;
  time: string;
  media: ReviewMedia[];
  rating: number;
  likes: number;
  caption: string;
  businessId: string;
  createdAt?: string;
}



function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  return `${Math.floor(months / 12)}y ago`;
}

function getInitials(name: string): string {
  return name
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
}

export default function InstagramReviewFeed() {
  const { currentUser } = useAuth();
  const { showToast } = useToast();
  const [reviews, setReviews] = useState<ReviewCardData[]>([]);
  const [loading, setLoading] = useState(true);
  const [likedMap, setLikedMap] = useState<Record<string, { liked: boolean; count: number }>>({});
  const [animateMap, setAnimateMap] = useState<Record<string, boolean>>({});
  const [heartPopMap, setHeartPopMap] = useState<Record<string, boolean>>({});
  const [mediaIndexMap, setMediaIndexMap] = useState<Record<string, number>>({});
  const [unmutedMap, setUnmutedMap] = useState<Record<string, boolean>>({});
  const { t, locale } = useI18n();
  const [showAll, setShowAll] = useState(false);
  const [filterRating, setFilterRating] = useState<number | null>(null);
  const lastTapRef = useRef<Record<string, number>>({});

  const handleDoubleTapAction = (reviewId: string, businessId: string) => {
    if (!currentUser) {
      showToast();
      return;
    }
    setHeartPopMap((prev) => ({ ...prev, [reviewId]: true }));
    setTimeout(() => {
      setHeartPopMap((prev) => ({ ...prev, [reviewId]: false }));
    }, 800);

    const isLiked = likedMap[reviewId]?.liked;
    if (!isLiked) {
      handleLike(reviewId, businessId);
    }
  };

  useEffect(() => {
    async function loadReviews() {
      let backendReviews: ReviewCardData[] = [];
      try {
        const api = getApiUrl();
        // corrected double-path bug (removed extra '/api')
        const res = await axios.get(`${api}/reviews/all?limit=12`);
        if (res.data?.success && res.data.data?.length > 0) {
          backendReviews = res.data.data.map((r: any) => {
            const mediaList: ReviewMedia[] = [];
            if (r.videos && r.videos.length > 0) {
              r.videos.forEach((v: string) => mediaList.push({ url: v, type: 'video' }));
            }
            if (r.images && r.images.length > 0) {
              r.images.forEach((img: string) => mediaList.push({ url: img, type: 'image' }));
            }
            if (mediaList.length === 0 && r.image) {
              mediaList.push({ url: r.image, type: 'image' });
            }
            if (mediaList.length === 0 && r.business?.images && r.business.images.length > 0) {
              r.business.images.slice(0, 3).forEach((img: string) => mediaList.push({ url: img, type: 'image' }));
            }
            if (mediaList.length === 0 && r.business?.logo) {
              mediaList.push({ url: r.business.logo, type: 'image' });
            }

            const authorName = r.author?.name || r.authorName || "Anonymous User";

            return {
              id: r._id || r.id,
              user: {
                name: authorName,
                initials: getInitials(authorName),
              },
              biz: {
                name: r.business?.name || "Local Business",
                slug: r.business?.slug || "#",
                address: r.business?.address || "Armenia",
                city: r.business?.city || "",
              },
              time: timeAgo(r.createdAt),
              createdAt: r.createdAt,
              media: mediaList,
              rating: r.rating || 5,
              likes: r.helpfulCount || 0,
              caption: r.comment || "",
              businessId: r.business?._id || "",
            };
          });
        }
      } catch (err: any) {
        console.log("Failed to load reviews from backend", err?.message || err);
      }

      // Load local storage reviews
      const localReviews: ReviewCardData[] = [];
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (key && key.startsWith("armbiz-reviews-")) {
            const slug = key.replace("armbiz-reviews-", "");
            const raw = localStorage.getItem(key);
            if (raw) {
              const parsed = JSON.parse(raw);
              if (Array.isArray(parsed)) {
                parsed.forEach((r: any) => {
                  if (r._id && r._id.startsWith("local-")) {
                    const mediaList: ReviewMedia[] = [];
                    if (r.videos && r.videos.length > 0) {
                      r.videos.forEach((v: string) => mediaList.push({ url: v, type: 'video' }));
                    }
                    if (r.images && r.images.length > 0) {
                      r.images.forEach((img: string) => mediaList.push({ url: img, type: 'image' }));
                    }
                    if (mediaList.length === 0 && r.image) {
                      mediaList.push({ url: r.image, type: 'image' });
                    }

                    localReviews.push({
                      id: r._id,
                      user: {
                        name: r.authorName || "Anonymous User",
                        initials: getInitials(r.authorName || "Anonymous User"),
                      },
                      biz: {
                        name: r.businessName || "Local Business",
                        slug: slug,
                        address: r.businessAddress || "Armenia",
                        city: r.businessCity || "",
                      },
                      time: timeAgo(r.createdAt),
                      createdAt: r.createdAt,
                      media: mediaList,
                      rating: r.rating || 5,
                      likes: r.helpfulCount || 0,
                      caption: r.comment || "",
                      businessId: r.businessId || slug,
                    });
                  }
                });
              }
            }
          }
        }
      } catch (err: any) {
        console.log("Failed to load local storage reviews", err?.message || err);
      }

      // Combine and sort user-written reviews by date
      const userReviews = [...backendReviews, ...localReviews];
      userReviews.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());

      setReviews(userReviews);

      // initialize liked map
      const initialLikedMap: Record<string, { liked: boolean; count: number }> = {};
      userReviews.forEach((r) => {
        initialLikedMap[r.id] = { liked: false, count: r.likes };
      });
      setLikedMap(initialLikedMap);
      setLoading(false);
    }

    loadReviews();
  }, []);

  const handleLike = async (reviewId: string, businessId: string) => {
    if (!currentUser) {
      showToast();
      return;
    }

    const isLiked = likedMap[reviewId]?.liked;
    const currentCount = likedMap[reviewId]?.count ?? 0;

    // Toggle state locally
    setLikedMap((prev) => ({
      ...prev,
      [reviewId]: {
        liked: !isLiked,
        count: isLiked ? currentCount - 1 : currentCount + 1,
      },
    }));

    // Trigger scale animation
    setAnimateMap((prev) => ({ ...prev, [reviewId]: true }));
    setTimeout(() => {
      setAnimateMap((prev) => ({ ...prev, [reviewId]: false }));
    }, 300);

    // Call API helper endpoint (only if it's a real backend business)
    if (businessId && !businessId.startsWith("mock-")) {
      try {
        const api = getApiUrl();
        await axios.post(`${api}/businesses/${businessId}/reviews/${reviewId}/helpful`);
      } catch (err) {
        // Optimistic update - ignore error
      }
    }
  };

  if (loading) {
    return (
      <section className="py-16 sm:py-24 border-t border-[hsl(var(--border))]">
        <div className="mx-auto max-w-6xl px-5 sm:px-8 text-center">
          <div className="flex flex-col items-center justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-[hsl(var(--muted-foreground))] mb-3" />
            <p className="text-sm text-[hsl(var(--muted-foreground))]">{t.reviewsFeed?.loading || "Loading reviews feed..."}</p>
          </div>
        </div>
      </section>
    );
  }

  const filteredReviews = filterRating === null ? reviews : reviews.filter(r => r.rating === filterRating);

  return (
    <section className="py-20 sm:py-28 border-t border-[hsl(var(--border))]">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <div className="mb-14">
          <h2 className="text-2xl sm:text-3xl font-semibold mb-2 text-[hsl(var(--foreground))]">{t.reviewsFeed?.title || "Reviews"}</h2>
          <p className="text-base text-[hsl(var(--muted-foreground))]">{t.reviewsFeed?.subtitle || "Explore feedback and photos shared by customers in Armenia"}</p>

          <div className="flex flex-wrap items-center gap-2 mt-6">
            <span className="text-sm font-medium text-[hsl(var(--muted-foreground))]">{locale === 'hy' ? "Ֆիլտրել ըստ գնահատականի:" : "Filter by rating:"}</span>
            {[5, 4, 3, 2, 1].map(star => (
              <button
                key={star}
                onClick={() => {
                  setFilterRating(filterRating === star ? null : star);
                  setShowAll(false);
                }}
                className={`flex items-center gap-1 px-3.5 py-1.5 rounded-full text-sm font-medium transition-all duration-400 border ${filterRating === star
                    ? "bg-[hsl(var(--foreground))] text-[hsl(var(--background))] border-[hsl(var(--foreground))]"
                    : "bg-[hsl(var(--card))] text-[hsl(var(--foreground))] border-[hsl(var(--border))] hover:bg-[hsl(var(--muted))]/60"
                  }`}
              >
                {star} <span style={{ color: "#F4B942" }}>★</span>
              </button>
            ))}
            {filterRating !== null && (
              <button
                onClick={() => {
                  setFilterRating(null);
                  setShowAll(false);
                }}
                className="text-xs text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] underline ml-2"
              >
                {locale === 'hy' ? "Մաքրել ֆիլտրը" : "Clear Filter"}
              </button>
            )}
          </div>
        </div>

        {filteredReviews.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 px-4 text-center max-w-2xl mx-auto">
            <Star className="w-9 h-9 text-[hsl(var(--muted-foreground))]/50 mb-4" strokeWidth={1.5} />
            <h3 className="text-lg font-semibold text-[hsl(var(--foreground))]">
              Ոչ մի արդյունք
            </h3>
            <p className="text-sm text-[hsl(var(--muted-foreground))] mt-1.5 max-w-sm">
              Այս պահին {filterRating} աստղանի գնահատականով կարծիքներ չկան:
            </p>
            <button
              onClick={() => {
                setFilterRating(null);
                setShowAll(false);
              }}
              className="mt-6 px-5 py-2.5 bg-[hsl(var(--foreground))] text-[hsl(var(--background))] rounded-full text-sm font-medium hover:opacity-90 transition-opacity flex items-center justify-center gap-2"
            >
              <ArrowLeft className="w-4 h-4" strokeWidth={1.5} /> Հետ
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8 justify-items-center">
            {(showAll ? filteredReviews : filteredReviews.slice(0, 6)).map((review) => {
              const reviewLiked = likedMap[review.id]?.liked ?? false;
              const reviewLikesCount = likedMap[review.id]?.count ?? review.likes;
              const isAnimating = animateMap[review.id] ?? false;
              const isHeartPopping = heartPopMap[review.id] ?? false;
              const currentMediaIndex = mediaIndexMap[review.id] ?? 0;
              const isUnmuted = unmutedMap[review.id] ?? false;

              return (
                <div
                  key={review.id}
                  className="w-full max-w-[360px] bg-[hsl(var(--card))] border border-[hsl(var(--border))] rounded-2xl flex flex-col overflow-hidden transition-all duration-500 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-black/5"
                >
                  {/* Header */}
                  <div className="flex items-center gap-3 p-3.5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[hsl(var(--muted))] text-[11px] font-bold text-[hsl(var(--foreground))] uppercase border border-[hsl(var(--border))]">
                      {review.user.initials || "U"}
                    </div>
                    <div className="min-w-0 flex-1 flex flex-col text-left">
                      <span className="text-[13px] font-bold text-[hsl(var(--foreground))] truncate leading-tight">
                        {review.user.name}
                      </span>
                      <Link
                        href={`/business/${review.biz.slug}`}
                        className="text-[11px] text-[hsl(var(--muted-foreground))] truncate leading-tight hover:underline hover:text-[hsl(var(--foreground))]"
                      >
                        {review.biz.name} {review.biz.city ? `(${review.biz.city})` : ""}
                      </Link>
                    </div>
                    <span className="text-[11px] text-[hsl(var(--muted-foreground))] self-start mt-0.5 shrink-0 ml-auto">
                      {review.time}
                    </span>
                  </div>

                  {/* Main 1:1 Photo / Carousel */}
                  <div
                    className="relative w-full aspect-square bg-[hsl(var(--muted))] overflow-hidden border-y border-[hsl(var(--border))] cursor-pointer group"
                    style={{ touchAction: 'manipulation' }}
                    onDoubleClick={() => handleDoubleTapAction(review.id, review.businessId)}
                    onTouchEnd={(e) => {
                      const now = Date.now();
                      const lastTap = lastTapRef.current[review.id] || 0;
                      if (now - lastTap < 300) {
                        e.preventDefault();
                        handleDoubleTapAction(review.id, review.businessId);
                      }
                      lastTapRef.current[review.id] = now;
                    }}
                  >
                    {review.media.length > 0 ? (
                      <>
                        <div
                          className="flex w-full h-full transition-transform duration-300 ease-in-out"
                          style={{ transform: `translateX(-${currentMediaIndex * 100}%)` }}
                        >
                          {review.media.map((item, idx) => (
                            <div key={idx} className="w-full h-full shrink-0 relative">
                              {item.type === 'video' ? (
                                <video
                                  src={item.url}
                                  className="w-full h-full object-cover select-none transition-transform duration-500 group-active:scale-95"
                                  autoPlay
                                  loop
                                  muted={!isUnmuted}
                                  playsInline
                                />
                              ) : (
                                <img
                                  src={item.url}
                                  alt={`${review.biz.name} review`}
                                  className="w-full h-full object-cover select-none transition-transform duration-500 group-active:scale-95"
                                  loading="lazy"
                                />
                              )}
                              {/* Video Mute Toggle */}
                              {item.type === 'video' && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setUnmutedMap((prev) => ({ ...prev, [review.id]: !isUnmuted }));
                                  }}
                                  className="absolute bottom-3 right-3 p-1.5 rounded-full bg-black/50 text-white hover:bg-black/70 transition-colors z-20"
                                >
                                  {isUnmuted ? <Volume2 size={16} /> : <VolumeX size={16} />}
                                </button>
                              )}
                            </div>
                          ))}
                        </div>

                        {/* Carousel Controls */}
                        {review.media.length > 1 && (
                          <>
                            {currentMediaIndex > 0 && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setMediaIndexMap((prev) => ({ ...prev, [review.id]: currentMediaIndex - 1 }));
                                }}
                                className="absolute left-2 top-1/2 -translate-y-1/2 p-1 rounded-full bg-white/70 hover:bg-white text-black shadow-sm z-20 transition-all opacity-0 group-hover:opacity-100"
                              >
                                <ChevronLeft size={20} />
                              </button>
                            )}
                            {currentMediaIndex < review.media.length - 1 && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setMediaIndexMap((prev) => ({ ...prev, [review.id]: currentMediaIndex + 1 }));
                                }}
                                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-full bg-white/70 hover:bg-white text-black shadow-sm z-20 transition-all opacity-0 group-hover:opacity-100"
                              >
                                <ChevronRight size={20} />
                              </button>
                            )}
                            {/* Dots */}
                            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex gap-1.5 z-20 px-2.5 py-1 rounded-full bg-black/25 backdrop-blur-sm">
                              {review.media.map((_, idx) => (
                                <div
                                  key={idx}
                                  className={`w-1.5 h-1.5 rounded-full transition-all duration-400 ${idx === currentMediaIndex ? "bg-emerald-400 scale-110" : "bg-white/75 hover:bg-white"
                                    }`}
                                />
                              ))}
                            </div>
                          </>
                        )}
                      </>
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-[hsl(var(--muted))] to-[hsl(var(--background))] border border-[hsl(var(--border))]">
                        <img
                          src="/logo1.png"
                          alt="Quote Mark"
                          className="opacity-40 mb-4 object-contain grayscale"
                          /* Դուք կարող եք կառավարել չափերը՝ փոխելով ներքևի 160px արժեքները */
                          style={{ width: "160px", height: "160px" }}
                        />
                      </div>
                    )}

                    {/* Heart pop animation */}
                    <div
                      className={`absolute inset-0 flex items-center justify-center pointer-events-none z-30 transition-all duration-500 ease-out ${isHeartPopping ? "opacity-90 scale-125" : "opacity-0 scale-50"
                        }`}
                    >
                      <Heart
                        className="text-white fill-white drop-shadow-[0_0_15px_rgba(0,0,0,0.5)]"
                        size={96}
                      />
                    </div>
                  </div>

                  {/* Footer Interactions & Stars */}
                  <div className="p-3.5 flex flex-col gap-2.5">
                    {/* Actions Bar */}
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => handleLike(review.id, review.businessId)}
                          className={`p-1 select-none transition-transform duration-200 ${isAnimating ? "scale-125" : "active:scale-90"
                            }`}
                          aria-label={reviewLiked ? "Unlike" : "Like"}
                        >
                          <Heart
                            strokeWidth={1.5}
                            className={`h-5 w-5 transition-colors duration-400 ${reviewLiked
                              ? "fill-rose-500 text-rose-500"
                              : "text-[hsl(var(--foreground))]"
                              }`}
                          />
                        </button>
                        <span className="text-[13px] font-semibold text-[hsl(var(--foreground))] ml-1">
                          {reviewLikesCount} {reviewLikesCount === 1 ? "like" : "likes"}
                        </span>
                      </div>

                      {/* Gold Star rating (gold colored #F4B942) */}
                      <div className="flex gap-0.5 text-[15px] select-none leading-none">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <span
                            key={star}
                            style={{
                              color: star <= review.rating ? "#F4B942" : "#e2e8f0",
                            }}
                          >
                            ★
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Caption */}
                    <div className="text-left">
                      <p className="text-[13px] text-[hsl(var(--foreground))] leading-normal line-clamp-3">
                        <span className="font-bold mr-1.5">{review.user.name}</span>
                        {review.caption}
                      </p>
                    </div>

                    <div className="text-left text-[11px] text-[hsl(var(--muted-foreground))] border-t border-[hsl(var(--border))] pt-2.5 mt-1 flex items-center gap-1.5 truncate">
                      <MapPin className="w-3 h-3 shrink-0 opacity-70" strokeWidth={1.5} />
                      <span className="truncate">{review.biz.address}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {filteredReviews.length > 6 && !showAll && (
          <div className="flex justify-center mt-14 animate-fade-in">
            <button
              onClick={() => setShowAll(true)}
              className="px-6 py-3 border border-[hsl(var(--border))] bg-[hsl(var(--card))] rounded-full text-sm font-medium text-[hsl(var(--foreground))] hover:bg-[hsl(var(--muted))]/60 transition-all duration-400"
            >
              {t.reviewsFeed?.showMore || "Show More"}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
