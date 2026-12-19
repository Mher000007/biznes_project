"use client";
import { useState, useEffect, useRef } from "react";
import { Play, Pause } from "lucide-react";
import axios from "axios";
import { getApiUrl, isHeroVideoUrl } from "@/lib/utils";

interface SlideItem {
  src: string;
  alt: string;
  isVideo: boolean;
}

export default function HeroSection() {
  const [slides, setSlides] = useState<SlideItem[]>([]);
  const [current, setCurrent] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [videoDurations, setVideoDurations] = useState<Record<number, number>>({});
  const activeRef = useRef<HTMLButtonElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRefs = useRef<Record<number, HTMLVideoElement | null>>({});
  const prevSlideIndexRef = useRef<number>(-1);
  const hasSlidesRef = useRef(false);
  hasSlidesRef.current = slides.length > 0;

  useEffect(() => {
    if (activeRef.current && containerRef.current) {
      const container = containerRef.current;
      const activeEl = activeRef.current;

      const scrollPos = activeEl.offsetTop - (container.clientHeight / 2) + (activeEl.clientHeight / 2);

      container.scrollTo({
        top: scrollPos,
        behavior: "smooth"
      });
    }
  }, [current]);

  // Fetch admin-configured hero media (images & videos) first, then fallback to premium businesses
  useEffect(() => {
    const fetchHeroImages = async () => {
      try {
        const API = getApiUrl();
        // Try admin-configured hero media first
        const heroRes = await axios.get(`${API}/hero-images`);
        if (heroRes.data?.success && heroRes.data?.data && heroRes.data.data.length > 0) {
          const loadedSlides: SlideItem[] = heroRes.data.data
            .filter((url: unknown) => typeof url === "string" && url.trim() && !url.includes("/images/editorial/"))
            .map((url: string, idx: number) => {
              const isVideo = isHeroVideoUrl(url);
              return {
                src: url,
                alt: isVideo ? `Hero video ${idx + 1}` : `Hero image ${idx + 1}`,
                isVideo,
              };
            });
          if (loadedSlides.length > 0) {
            setSlides(loadedSlides);
            return;
          }
        }

        // Fallback: premium businesses with valid images
        const isAllowedMedia = (url: unknown): url is string =>
          typeof url === "string" && url.trim().length > 0 && !url.includes("/images/editorial/");
        const res = await axios.get(`${API}/businesses?premiumOnly=true`);
        if (res.data?.success && res.data?.data && res.data.data.length > 0) {
          const loadedSlides: SlideItem[] = [];
          res.data.data.forEach((biz: any) => {
            let img = "";
            if (Array.isArray(biz.metadata?.coverUrl)) {
              img = biz.metadata.coverUrl.find(isAllowedMedia) || "";
            } else if (isAllowedMedia(biz.metadata?.coverUrl)) {
              img = biz.metadata.coverUrl;
            }
            if (!img && Array.isArray(biz.images)) {
              img = biz.images.find(isAllowedMedia) || "";
            }
            if (!img && isAllowedMedia(biz.logo)) {
              img = biz.logo;
            }

            if (img) {
              loadedSlides.push({ src: img, alt: biz.name, isVideo: isHeroVideoUrl(img) });
            }
          });
          setSlides(loadedSlides);
        } else {
          setSlides([]);
        }
      } catch (err: any) {
        console.log("Failed to load hero images:", err?.message || "Error");
        setSlides([]);
      }
    };
    fetchHeroImages();

    const handleOnlineOrFocus = () => {
      if (!hasSlidesRef.current) {
        void fetchHeroImages();
      }
    };
    window.addEventListener("online", handleOnlineOrFocus);
    window.addEventListener("focus", handleOnlineOrFocus);
    return () => {
      window.removeEventListener("online", handleOnlineOrFocus);
      window.removeEventListener("focus", handleOnlineOrFocus);
    };
  }, []);

  // Synchronize active/inactive HTML5 video playback cleanly with play/pause state
  useEffect(() => {
    const switchedSlide = prevSlideIndexRef.current !== current;
    prevSlideIndexRef.current = current;

    slides.forEach((slide, idx) => {
      const videoEl = videoRefs.current[idx];
      if (!slide.isVideo || !videoEl) return;

      if (idx === current) {
        videoEl.muted = true;
        videoEl.defaultMuted = true;
        if (switchedSlide && slides.length > 1) {
          try {
            videoEl.currentTime = 0;
          } catch {
            // Ignore seek if metadata is still loading
          }
        }
        if (isPlaying) {
          const playPromise = videoEl.play();
          if (playPromise && typeof playPromise.catch === "function") {
            playPromise.catch(() => {});
          }
        } else {
          videoEl.pause();
        }
      } else {
        videoEl.pause();
      }
    });
  }, [current, isPlaying, slides]);

  // Image slides auto-advance after 5s; video slides finish naturally and advance via onEnded
  useEffect(() => {
    if (slides.length > 0 && current >= slides.length) {
      setCurrent(0);
    }
  }, [slides.length, current]);

  useEffect(() => {
    if (slides.length <= 1 || !isPlaying) return;
    if (slides[current]?.isVideo) return;

    const timer = setInterval(() => {
      setCurrent((prev) => (prev + 1) % slides.length);
    }, 5000);
    return () => clearInterval(timer);
  }, [slides, current, isPlaying]);

  const activeSlide = slides[current];
  const indicatorDurationSec = activeSlide?.isVideo
    ? Math.max(2, Math.min(120, Math.round(videoDurations[current] || 8)))
    : 5;

  return (
    <section className="hero-section pt-16 pb-12 sm:pt-32 sm:pb-24 relative overflow-hidden h-[350px] sm:min-h-[500px] lg:min-h-[580px] flex items-center bg-[#15171a]">
      {/* Background Slideshow */}
      <div className="absolute inset-0 z-0">
        {slides.map((slide, i) => {
          const isAdjacent = slides.length > 1 && i === (current + 1) % slides.length;
          return (
            <div
              key={`${slide.src}-${i}`}
              className="absolute inset-0 transition-opacity duration-1000 ease-in-out"
              style={{ opacity: i === current ? 1 : 0, zIndex: i === current ? 1 : 0 }}
            >
              {slide.isVideo ? (
                <video
                  ref={(el) => {
                    videoRefs.current[i] = el;
                  }}
                  src={slide.src}
                  autoPlay={i === current && isPlaying}
                  muted
                  playsInline
                  disablePictureInPicture
                  loop={slides.length === 1}
                  preload={i === current || isAdjacent ? "auto" : "metadata"}
                  onLoadedMetadata={(e) => {
                    const dur = e.currentTarget.duration;
                    if (Number.isFinite(dur) && dur > 0) {
                      setVideoDurations((prev) =>
                        prev[i] === dur ? prev : { ...prev, [i]: dur }
                      );
                    }
                  }}
                  onEnded={() => {
                    if (slides.length > 1 && i === current && isPlaying) {
                      setCurrent((prev) => (prev + 1) % slides.length);
                    }
                  }}
                  onError={() => {
                    if (slides.length > 1 && i === current && isPlaying) {
                      setCurrent((prev) => (prev + 1) % slides.length);
                    }
                  }}
                  className="w-full h-full object-cover object-center pointer-events-none"
                />
              ) : (
                <img
                  src={slide.src}
                  alt={slide.alt}
                  onError={() => {
                    setSlides((prev) => prev.filter((item) => item.src !== slide.src));
                  }}
                  className="w-full h-full object-cover object-center"
                />
              )}
            </div>
          );
        })}
      </div>

      {/* Dark gradient overlay blending with header */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent pointer-events-none z-10" />

      <style>{`
        @keyframes fillDown {
          0% { height: 0%; }
          100% { height: 100%; }
        }
        .hide-scroll::-webkit-scrollbar {
          display: none;
        }
      `}</style>

      {/* Yelp-style Pagination Indicators (Vertical Left) */}
      {slides.length > 0 && (
      <div className="absolute left-6 sm:left-10 top-1/2 -translate-y-1/2 z-20 flex flex-col items-center gap-2.5">
        
        {/* Scrollable Container for Indicators */}
        <div 
          ref={containerRef}
          className="flex flex-col items-center gap-2.5 overflow-y-auto hide-scroll py-2"
          style={{ maxHeight: "35vh", scrollbarWidth: "none", msOverflowStyle: "none" }}
        >
          {slides.map((_, idx) => (
            <button
              key={idx}
              ref={idx === current ? activeRef : null}
              onClick={() => {
                setCurrent(idx);
                setIsPlaying(true); // Auto-resume when manually selecting
              }}
              className="group flex items-center justify-center bg-transparent border-none px-2 py-1.5 cursor-pointer outline-none"
              aria-label={`Select slide ${idx + 1}`}
            >
              <span
                className={`block w-1.5 rounded-full transition-all duration-500 ease-[cubic-bezier(0.25,1,0.5,1)] relative overflow-hidden ${
                  idx === current
                    ? "h-10 sm:h-12 bg-white/20 opacity-100"
                    : "h-4 sm:h-5 bg-[#EBEBEB] opacity-40 group-hover:opacity-100 group-hover:h-6 group-hover:bg-white"
                }`}
              >
                {idx === current && (
                  <span
                    className="absolute top-0 left-0 w-full bg-white rounded-full"
                    style={{
                      animationName: "fillDown",
                      animationDuration: `${indicatorDurationSec}s`,
                      animationTimingFunction: "linear",
                      animationFillMode:
                        slides.length === 1 && activeSlide?.isVideo ? "none" : "forwards",
                      animationIterationCount:
                        slides.length === 1 && activeSlide?.isVideo ? "infinite" : 1,
                      animationPlayState: isPlaying ? "running" : "paused",
                    }}
                  />
                )}
              </span>
            </button>
          ))}
        </div>

        {/* Play / Pause Toggle */}
        <button
          onClick={() => setIsPlaying(!isPlaying)}
          className="group flex items-center justify-center bg-transparent border-none px-2 py-1.5 cursor-pointer outline-none mt-1"
          aria-label={isPlaying ? "Pause slideshow" : "Play slideshow"}
        >
          {isPlaying ? (
            <Pause strokeWidth={1.5} className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#EBEBEB] opacity-50 group-hover:opacity-100 group-hover:text-white transition-all duration-500" />
          ) : (
            <Play strokeWidth={1.5} className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#EBEBEB] opacity-50 group-hover:opacity-100 group-hover:text-white transition-all duration-500 fill-current" />
          )}
        </button>
      </div>
      )}
    </section>
  );
}