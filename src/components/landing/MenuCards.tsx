"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { BookOpen, ChevronLeft, ChevronRight } from "lucide-react";
import { useI18n } from "@/i18n";
import StatusRibbon, {
  resolveFeaturedStatusDisplay,
  type FeaturedBadgeInfo,
} from "@/components/common/StatusRibbon";
import { trackAdClick } from "@/lib/adTracker";
import styles from "./MenuCards.module.scss";

export interface MenuCardItem {
  id?: string;
  slug: string;
  name: string;
  offers?: number;
  image?: string | null;
  plan?: string;
  featuredSlider?: FeaturedBadgeInfo | null;
  menuShowcase?: FeaturedBadgeInfo | null;
  hasMenuShowcasePromo?: boolean;
  hasMenuCardBadge?: boolean;
  hasPaidPromo?: boolean;
}

export interface MenuCardsProps {
  data: MenuCardItem[];
  viewMenuLabel?: string;
}

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

function measureCarousel(el: HTMLDivElement, totalItems: number) {
  const cs = getComputedStyle(el);
  const padLeft = parseFloat(cs.paddingLeft || "0") || 0;
  const padRight = parseFloat(cs.paddingRight || "0") || 0;
  const gap = parseFloat(cs.columnGap || cs.gap || "16") || 16;
  const viewportW = Math.max(1, el.clientWidth - padLeft - padRight);
  const firstCard = el.firstElementChild as HTMLElement | null;
  const cardW = firstCard ? firstCard.getBoundingClientRect().width : viewportW;
  const itemStep = Math.max(1, cardW + gap);
  const visibleCards = Math.max(1, Math.floor((viewportW + gap + 4) / itemStep));
  const totalPages = Math.max(1, Math.ceil(totalItems / visibleCards));
  const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
  return { padLeft, visibleCards, totalPages, maxScroll };
}

/**
 * Single business menu card.
 * Performance & hover stability architecture:
 * - Outer <a> stays stationary so translateY(-5px) never moves the hit-test box out from under the cursor.
 * - Base & hover borders/shadows cross-fade via GPU opacity layers behind content.
 * - Cursor spotlight translates a pre-painted gradient layer with GPU translate3d via requestAnimationFrame.
 */
function MenuTicketCard({
  item,
  viewMenuText,
  locale,
  scrollable = false,
}: {
  item: MenuCardItem;
  viewMenuText: string;
  locale: string;
  scrollable?: boolean;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const spotlightRef = useRef<HTMLSpanElement>(null);
  const cardRef = useRef<HTMLAnchorElement>(null);
  const rafRef = useRef<number | null>(null);
  const pendingClientRef = useRef<{ clientX: number; clientY: number } | null>(null);

  const hasImage = Boolean(item.image && failedSrc !== item.image);
  const initial = Array.from(item.name.trim())[0]?.toUpperCase() || "?";
  const hasPaidPackage = item.plan === "standard" || item.plan === "premium";
  const hasMenuShowcase = Boolean(
    item.menuShowcase?.active || item.hasMenuShowcasePromo || item.hasMenuCardBadge
  );
  const menuShowcaseBadge = hasMenuShowcase
    ? resolveFeaturedStatusDisplay(item.menuShowcase, locale, true)
    : null;
  const adminBadge = hasPaidPackage
    ? resolveFeaturedStatusDisplay(item.featuredSlider, locale, false)
    : null;
  const packageRibbon =
    menuShowcaseBadge ||
    adminBadge ||
    (hasPaidPackage
      ? {
          label: item.plan === "premium" ? "PREMIUM" : "PRO",
          bgColor: "#00c85373",
          foldColor: "#00963f66",
        }
      : null);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const applySpotlight = (clientX: number, clientY: number) => {
    const card = cardRef.current;
    const spotlight = spotlightRef.current;
    if (!card || !spotlight) return;
    const rect = card.getBoundingClientRect();
    spotlight.style.setProperty("--mx", `${(clientX - rect.left).toFixed(1)}px`);
    spotlight.style.setProperty("--my", `${(clientY - rect.top).toFixed(1)}px`);
  };

  const handleMouseEnter = (e: React.MouseEvent<HTMLAnchorElement>) => {
    // Apply immediately on enter so the spotlight fades in at the cursor without jumping.
    applySpotlight(e.clientX, e.clientY);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLAnchorElement>) => {
    pendingClientRef.current = { clientX: e.clientX, clientY: e.clientY };
    if (rafRef.current !== null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      const latest = pendingClientRef.current;
      if (!latest) return;
      applySpotlight(latest.clientX, latest.clientY);
    });
  };

  const handleMouseLeave = () => {
    pendingClientRef.current = null;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  };

  return (
    <Link
      ref={cardRef}
      href={`/menus/${item.slug}`}
      aria-label={`${item.name}. ${viewMenuText}`}
      onClick={() => {
        if (item.id && (item.hasMenuShowcasePromo || item.hasMenuCardBadge || item.hasPaidPromo)) {
          trackAdClick({
            businessId: item.id,
            type: item.hasMenuShowcasePromo ? "menu_showcase_logo" : "menu_dish_ad",
          });
        }
      }}
      onMouseEnter={handleMouseEnter}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={
        scrollable
          ? `${styles.card} ${styles.cardScroll} group`
          : `${styles.card} group`
      }
    >
      {/* Inner visual wrapper translates on hover while <a> hit target remains stationary */}
      <span className={styles.lift}>
        {/* Folded 3D colored ribbon shown ONLY for businesses with an active paid package */}
        {packageRibbon && (
          <StatusRibbon
            label={packageRibbon.label}
            bgColor={packageRibbon.bgColor}
            foldColor={packageRibbon.foldColor}
          />
        )}

        {/* Static card shell & hover emerald glow shell cross-fade via GPU opacity */}
        <span aria-hidden="true" className={`${styles.shell} ${styles.shellBase}`} />
        <span aria-hidden="true" className={`${styles.shell} ${styles.shellHover}`} />

        {/* Foreground interactive surface clipped cleanly to rounded corners */}
        <span className={styles.surface}>
          {/* GPU-translated radial spotlight glow (zero background-gradient repaint on move) */}
          <span aria-hidden="true" ref={spotlightRef} className={styles.spotlight} />

          {/* Always-visible top-right "menu" badge + leftward hover/focus tooltip */}
          <span aria-hidden="true" className={styles.badgeAnchor}>
            <span className={`${styles.tooltip} ${styles.fontMontserrat}`}>
              {viewMenuText}
            </span>
            <span className={styles.badge}>
              <span className={styles.badgeFill} />
              <BookOpen className={`${styles.badgeIcon} w-4 h-4`} strokeWidth={1.5} />
            </span>
          </span>

          {/* Card body: circular logo plate + 2-line business name */}
          <span className={styles.top}>
            <span className={styles.plateWrap}>
              {/* Plate with double rim (5px card + 1px border) & inner shadow */}
              <span className={styles.plate}>
                {hasImage ? (
                  <img
                    src={item.image as string}
                    alt={item.name}
                    decoding="async"
                    onError={() => setFailedSrc(item.image || null)}
                    className={styles.plateImg}
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className={`${styles.initial} ${styles.fontMontserrat}`}
                  >
                    {initial}
                  </span>
                )}
                <span aria-hidden="true" className={styles.plateInset} />
              </span>
            </span>

            <span className={styles.nameWrap}>
              <span className={`${styles.name} ${styles.fontMontserrat}`}>
                {item.name}
              </span>
            </span>
          </span>
        </span>
      </span>
    </Link>
  );
}

export default function MenuCards({ data, viewMenuLabel }: MenuCardsProps) {
  const { t, locale } = useI18n();
  const resolvedViewMenuText = viewMenuLabel || t.menuCards.viewMenu;
  const isScrollable = data.length > 3;
  const dataSignature = data.map((item) => item.slug).join("|");
  const scrollRef = useRef<HTMLDivElement>(null);
  const [scrollState, setScrollState] = useState({
    canPrev: false,
    canNext: false,
    ratio: 0,
    activePage: 1,
    totalPages: 1,
  });

  const navLabels =
    locale === "hy"
      ? { prev: "Նախորդ", next: "Հաջորդ" }
      : locale === "ru"
        ? { prev: "Назад", next: "Вперёд" }
        : { prev: "Previous", next: "Next" };

  const updateScrollState = useCallback(() => {
    const el = scrollRef.current;
    if (!el || !isScrollable) {
      setScrollState({
        canPrev: false,
        canNext: false,
        ratio: 0,
        activePage: 1,
        totalPages: 1,
      });
      return;
    }

    const { totalPages, maxScroll } = measureCarousel(el, data.length);
    const canPrev = el.scrollLeft > 4;
    const canNext = el.scrollLeft < maxScroll - 4;
    const ratio = maxScroll > 0 ? Math.min(1, Math.max(0, el.scrollLeft / maxScroll)) : 0;
    const activePage =
      maxScroll <= 4 ? 1 : Math.min(totalPages, Math.round(ratio * (totalPages - 1)) + 1);

    setScrollState((prev) => {
      if (
        prev.canPrev === canPrev &&
        prev.canNext === canNext &&
        prev.activePage === activePage &&
        prev.totalPages === totalPages &&
        Math.abs(prev.ratio - ratio) < 0.002
      ) {
        return prev;
      }
      return { canPrev, canNext, ratio, activePage, totalPages };
    });
  }, [data.length, isScrollable]);

  useIsomorphicLayoutEffect(() => {
    if (!isScrollable) {
      setScrollState({
        canPrev: false,
        canNext: false,
        ratio: 0,
        activePage: 1,
        totalPages: 1,
      });
      return;
    }

    const el = scrollRef.current;
    if (!el) return;

    el.scrollLeft = 0;
    updateScrollState();
    const rafId = requestAnimationFrame(updateScrollState);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(updateScrollState);
      observer.observe(el);
    }
    window.addEventListener("resize", updateScrollState);

    return () => {
      cancelAnimationFrame(rafId);
      observer?.disconnect();
      window.removeEventListener("resize", updateScrollState);
    };
  }, [isScrollable, dataSignature, updateScrollState]);

  const handleScroll = (direction: "prev" | "next") => {
    const el = scrollRef.current;
    if (!el) return;
    const cards = Array.from(el.children) as HTMLElement[];
    if (cards.length === 0) return;

    const { visibleCards, maxScroll } = measureCarousel(el, cards.length);
    if (maxScroll <= 0) return;

    const baseLeft = cards[0].offsetLeft;
    const maxStartIndex = Math.max(0, cards.length - visibleCards);

    let currentIdx = 0;
    let bestDiff = Infinity;
    for (let i = 0; i < cards.length; i++) {
      const cardLeft = Math.min(maxScroll, Math.max(0, cards[i].offsetLeft - baseLeft));
      const diff = Math.abs(el.scrollLeft - cardLeft);
      if (diff < bestDiff) {
        bestDiff = diff;
        currentIdx = i;
      }
    }

    const delta = direction === "next" ? visibleCards : -visibleCards;
    const targetIdx = Math.min(maxStartIndex, Math.max(0, currentIdx + delta));
    const targetLeft =
      targetIdx >= maxStartIndex
        ? maxScroll
        : Math.max(0, Math.min(maxScroll, cards[targetIdx].offsetLeft - baseLeft));

    el.scrollTo({
      left: targetLeft,
      behavior: "smooth",
    });
  };

  const thumbWidthPct = 100 / Math.max(1, scrollState.totalPages);
  const thumbOffsetPct = scrollState.ratio * (100 - thumbWidthPct);

  return (
    <div className={styles.root}>
      {isScrollable && (scrollState.canPrev || scrollState.canNext) && (
        <div className={styles.controlsBar}>
          <div className={styles.progressWrap}>
            <div className={styles.progressTrack} aria-hidden="true">
              <div
                className={styles.progressThumb}
                style={{
                  width: `${thumbWidthPct}%`,
                  left: `${thumbOffsetPct}%`,
                }}
              />
            </div>
          </div>

          <div className={styles.navGroup}>
            <button
              type="button"
              onClick={() => handleScroll("prev")}
              disabled={!scrollState.canPrev}
              aria-label={navLabels.prev}
              className={styles.navBtn}
            >
              <ChevronLeft className="w-4 h-4" strokeWidth={1.5} />
            </button>
            <button
              type="button"
              onClick={() => handleScroll("next")}
              disabled={!scrollState.canNext}
              aria-label={navLabels.next}
              className={styles.navBtn}
            >
              <ChevronRight className="w-4 h-4" strokeWidth={1.5} />
            </button>
          </div>
        </div>
      )}

      <div
        ref={isScrollable ? scrollRef : undefined}
        onScroll={isScrollable ? updateScrollState : undefined}
        className={
          isScrollable
            ? styles.scrollTrack
            : "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5"
        }
      >
        {data.map((item, idx) => (
          <MenuTicketCard
            key={item.slug || `${item.name}-${idx}`}
            item={item}
            viewMenuText={resolvedViewMenuText}
            locale={locale}
            scrollable={isScrollable}
          />
        ))}
      </div>
    </div>
  );
}
