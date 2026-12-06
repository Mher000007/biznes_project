"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { BookOpen } from "lucide-react";
import { useI18n } from "@/i18n";
import StatusRibbon, {
  resolveFeaturedStatusDisplay,
  type FeaturedBadgeInfo,
} from "@/components/common/StatusRibbon";

export interface MenuCardItem {
  slug: string;
  name: string;
  offers?: number;
  image?: string | null;
  plan?: string;
  featuredSlider?: FeaturedBadgeInfo | null;
  hasPaidPromo?: boolean;
}

export interface MenuCardsProps {
  data: MenuCardItem[];
  viewMenuLabel?: string;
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
}: {
  item: MenuCardItem;
  viewMenuText: string;
  locale: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const spotlightRef = useRef<HTMLSpanElement>(null);
  const cardRef = useRef<HTMLAnchorElement>(null);
  const rafRef = useRef<number | null>(null);
  const pendingClientRef = useRef<{ clientX: number; clientY: number } | null>(null);

  const hasImage = Boolean(item.image && failedSrc !== item.image);
  const initial = Array.from(item.name.trim())[0]?.toUpperCase() || "?";
  const hasPaidPackage = item.plan === "standard" || item.plan === "premium";
  const adminBadge = hasPaidPackage
    ? resolveFeaturedStatusDisplay(item.featuredSlider, locale, false)
    : null;
  const packageRibbon = hasPaidPackage
    ? adminBadge || {
      label: item.plan === "premium" ? "PREMIUM" : "PRO",
      bgColor: "#6d28d9",
      foldColor: "#3e1c96",
    }
    : null;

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
      onMouseEnter={handleMouseEnter}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="menu-ticket-card group"
    >
      {/* Inner visual wrapper translates on hover while <a> hit target remains stationary */}
      <span className="menu-ticket-lift">
        {/* Folded 3D colored ribbon shown ONLY for businesses with an active paid package */}
        {packageRibbon && (
          <StatusRibbon
            label={packageRibbon.label}
            bgColor={packageRibbon.bgColor}
            foldColor={packageRibbon.foldColor}
          />
        )}

        {/* Static card shell & hover emerald glow shell cross-fade via GPU opacity */}
        <span aria-hidden="true" className="menu-ticket-shell menu-ticket-shell--base" />
        <span aria-hidden="true" className="menu-ticket-shell menu-ticket-shell--hover" />

        {/* Foreground interactive surface clipped cleanly to rounded corners */}
        <span className="menu-ticket-surface">
          {/* GPU-translated radial spotlight glow (zero background-gradient repaint on move) */}
          <span aria-hidden="true" ref={spotlightRef} className="menu-ticket-spotlight" />

          {/* Always-visible top-right "menu" badge + leftward hover/focus tooltip */}
          <span aria-hidden="true" className="menu-ticket-badge-anchor">
            <span className="menu-ticket-tooltip ticket-font-montserrat">
              {viewMenuText}
            </span>
            <span className="menu-ticket-badge">
              <span className="menu-ticket-badge-fill" />
              <BookOpen className="menu-ticket-badge-icon w-4 h-4" strokeWidth={2} />
            </span>
          </span>

          {/* Card body: circular logo plate + 2-line business name */}
          <span className="menu-ticket-top">
            <span className="menu-ticket-plate-wrap">
              {/* 104px plate with double rim (5px card + 1px border) & inner shadow */}
              <span className="menu-ticket-plate">
                {hasImage ? (
                  <img
                    src={item.image as string}
                    alt={item.name}
                    decoding="async"
                    onError={() => setFailedSrc(item.image || null)}
                    className="w-full h-full object-cover rounded-full"
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className="ticket-font-montserrat text-[42px] font-extrabold leading-none select-none text-[hsl(var(--ticket-accent))]"
                  >
                    {initial}
                  </span>
                )}
                <span aria-hidden="true" className="menu-ticket-plate-inset" />
              </span>
            </span>

            <span className="menu-ticket-name-wrap">
              <span className="menu-ticket-name ticket-font-montserrat">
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

  return (
    <div className="menu-ticket-root">
      {/* Scoped typography, rounded card styling, and GPU-only transitions */}
      <style>{`
        .menu-ticket-root {
          /* Matches Treeo site emerald brand tokens in light & dark themes */
          --ticket-accent: 158 84% 36%;
          --ticket-accent-fill: 160 84% 37%;
        }

        .dark .menu-ticket-root {
          --ticket-accent: 156 80% 48%;
          --ticket-accent-fill: 160 84% 36%;
        }

        .ticket-font-montserrat {
          font-family: "Montserrat", var(--font-montserrat), system-ui, sans-serif;
        }

        /* Outer hit-test container stays completely stationary to prevent bottom-edge flicker */
        .menu-ticket-card {
          position: relative;
          display: flex;
          flex-direction: column;
          height: 100%;
          border-radius: 18px;
          text-decoration: none;
          contain: layout style;
        }

        .menu-ticket-card:focus-visible {
          outline: 2px solid hsl(var(--ticket-accent));
          outline-offset: 3px;
        }

        /* Visual wrapper lifts cleanly via GPU transform without shifting pointer hit-testing */
        .menu-ticket-lift {
          position: relative;
          display: flex;
          flex-direction: column;
          width: 100%;
          flex: 1 1 auto;
          border-radius: 18px;
          transform: translate3d(0, 0, 0);
          transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1);
          will-change: transform;
        }

        .menu-ticket-card:hover .menu-ticket-lift,
        .menu-ticket-card:focus-visible .menu-ticket-lift {
          transform: translate3d(0, -5px, 0);
        }

        /* Clean card borders & shadows (base + opacity-faded emerald hover layer) */
        .menu-ticket-shell {
          position: absolute;
          inset: 0;
          border-radius: 18px;
          background-color: hsl(var(--card));
          pointer-events: none;
        }

        .menu-ticket-shell--base {
          z-index: 0;
          border: 1px solid hsl(var(--border));
          box-shadow: 0 6px 14px rgb(0 0 0 / 0.06);
        }

        .dark .menu-ticket-shell--base {
          box-shadow: 0 8px 16px rgb(0 0 0 / 0.32);
        }

        .menu-ticket-shell--hover {
          z-index: 1;
          opacity: 0;
          border: 1px solid hsl(var(--ticket-accent) / 0.85);
          box-shadow: 0 16px 22px hsl(var(--ticket-accent) / 0.18);
          transition: opacity 0.24s ease;
          will-change: opacity;
        }

        .menu-ticket-card:hover .menu-ticket-shell--hover,
        .menu-ticket-card:focus-visible .menu-ticket-shell--hover {
          opacity: 1;
        }

        /* Foreground masked surface holds spotlight, badge, plate, and title */
        .menu-ticket-surface {
          position: relative;
          z-index: 2;
          display: flex;
          flex-direction: column;
          width: 100%;
          flex: 1 1 auto;
          border-radius: 18px;
          overflow: hidden;
        }

        /* Pre-rendered circular spotlight moved purely by GPU translate3d */
        .menu-ticket-spotlight {
          --mx: 140px;
          --my: 110px;
          position: absolute;
          top: -240px;
          left: -240px;
          width: 480px;
          height: 480px;
          border-radius: 9999px;
          pointer-events: none;
          opacity: 0;
          z-index: 1;
          background: radial-gradient(
            circle closest-side,
            hsl(var(--ticket-accent) / 0.15),
            transparent 100%
          );
          transform: translate3d(var(--mx), var(--my), 0);
          transition: opacity 0.22s ease;
          will-change: transform, opacity;
        }

        .menu-ticket-card:hover .menu-ticket-spotlight {
          opacity: 1;
        }

        /* Top-right circular menu badge & dark leftward hover tooltip */
        .menu-ticket-badge-anchor {
          position: absolute;
          top: 14px;
          right: 14px;
          z-index: 20;
          display: inline-flex;
          align-items: center;
        }

        .menu-ticket-tooltip {
          position: absolute;
          right: calc(100% + 8px);
          top: 50%;
          white-space: nowrap;
          padding: 4px 10px;
          border-radius: 9999px;
          background-color: hsl(var(--foreground));
          color: hsl(var(--background));
          border: 1px solid rgb(255 255 255 / 0.12);
          font-size: 11px;
          font-weight: 600;
          line-height: 1.25;
          pointer-events: none;
          opacity: 0;
          transform: translate3d(8px, -50%, 0);
          transition: opacity 0.2s ease, transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);
          will-change: transform, opacity;
        }

        .dark .menu-ticket-tooltip {
          background-color: hsl(var(--muted));
          color: hsl(var(--foreground));
          border-color: hsl(var(--ticket-accent) / 0.35);
        }

        .menu-ticket-card:hover .menu-ticket-tooltip,
        .menu-ticket-card:focus-visible .menu-ticket-tooltip {
          opacity: 1;
          transform: translate3d(0, -50%, 0);
        }

        .menu-ticket-badge {
          position: relative;
          width: 36px;
          height: 36px;
          border-radius: 9999px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          overflow: hidden;
          color: hsl(var(--ticket-accent));
          background-color: hsl(var(--ticket-accent) / 0.1);
          border: 1px solid hsl(var(--ticket-accent) / 0.35);
          transform: scale(1);
          transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);
          will-change: transform;
        }

        .menu-ticket-badge-fill {
          position: absolute;
          inset: 0;
          border-radius: 9999px;
          background-color: hsl(var(--ticket-accent-fill));
          opacity: 0;
          transition: opacity 0.2s ease;
        }

        .menu-ticket-badge-icon {
          position: relative;
          z-index: 2;
          transform: rotate(0deg);
          transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);
        }

        .menu-ticket-card:hover .menu-ticket-badge,
        .menu-ticket-card:focus-visible .menu-ticket-badge {
          color: #ffffff;
          border-color: hsl(var(--ticket-accent-fill));
          transform: scale(1.08);
        }

        .menu-ticket-card:hover .menu-ticket-badge-fill,
        .menu-ticket-card:focus-visible .menu-ticket-badge-fill {
          opacity: 1;
        }

        .menu-ticket-card:hover .menu-ticket-badge-icon,
        .menu-ticket-card:focus-visible .menu-ticket-badge-icon {
          transform: rotate(-8deg);
        }

        /* Card content area (plate + name) */
        .menu-ticket-top {
          position: relative;
          z-index: 2;
          flex: 1 1 auto;
          display: flex;
          flex-direction: column;
          align-items: center;
          padding: 42px 20px 26px;
          text-align: center;
        }

        .menu-ticket-plate-wrap {
          position: relative;
          width: 104px;
          height: 104px;
          margin-bottom: 18px;
          flex-shrink: 0;
        }

        .menu-ticket-plate {
          position: relative;
          width: 104px;
          height: 104px;
          border-radius: 9999px;
          display: flex;
          align-items: center;
          justify-content: center;
          overflow: hidden;
          background-color: hsl(var(--card));
          transform: translateZ(0);
          box-shadow:
            0 0 0 5px hsl(var(--card)),
            0 0 0 6px hsl(var(--border));
        }

        .menu-ticket-plate-inset {
          position: absolute;
          inset: 0;
          border-radius: 9999px;
          pointer-events: none;
          box-shadow: inset 0 2px 7px rgb(0 0 0 / 0.14);
        }

        .menu-ticket-name-wrap {
          width: 100%;
          min-height: 52px;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .menu-ticket-name {
          display: -webkit-box;
          -webkit-box-orient: vertical;
          -webkit-line-clamp: 2;
          overflow: hidden;
          font-size: 20px;
          font-weight: 800;
          line-height: 1.3;
          letter-spacing: -0.02em;
          color: hsl(var(--foreground));
          text-align: center;
        }

        /* Accessibility: disable lift and icon/tooltip motion when reduced */
        @media (prefers-reduced-motion: reduce) {
          .menu-ticket-lift,
          .menu-ticket-card:hover .menu-ticket-lift,
          .menu-ticket-card:focus-visible .menu-ticket-lift {
            transform: none !important;
          }
          .menu-ticket-badge,
          .menu-ticket-card:hover .menu-ticket-badge,
          .menu-ticket-card:focus-visible .menu-ticket-badge,
          .menu-ticket-badge-icon,
          .menu-ticket-card:hover .menu-ticket-badge-icon,
          .menu-ticket-card:focus-visible .menu-ticket-badge-icon {
            transform: none !important;
          }
          .menu-ticket-tooltip,
          .menu-ticket-card:hover .menu-ticket-tooltip,
          .menu-ticket-card:focus-visible .menu-ticket-tooltip {
            transform: translate3d(0, -50%, 0) !important;
          }
        }
      `}</style>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {data.map((item) => (
          <MenuTicketCard
            key={item.slug}
            item={item}
            viewMenuText={resolvedViewMenuText}
            locale={locale}
          />
        ))}
      </div>
    </div>
  );
}
