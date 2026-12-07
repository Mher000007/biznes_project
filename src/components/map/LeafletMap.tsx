"use client";
import React, { useEffect, useRef, useState, useCallback } from "react";
import L from "leaflet";
import { Maximize2, Minimize2, Bookmark, Navigation, Radar, X, Search, ChevronDown, Phone, Mail, Globe, Clock, MapPin, ExternalLink } from "lucide-react";
import { useRouter } from "next/navigation";
import { useI18n } from "@/i18n";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";

// Resolve default marker icon asset path issues in Webpack/Vite bundlers
if (typeof window !== "undefined") {
  delete (L.Icon.Default.prototype as any)._getIconUrl;
  L.Icon.Default.mergeOptions({
    iconRetinaUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png",
    iconUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png",
    shadowUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png",
  });
}

// ─── Utility: Haversine distance ────────────────────────────────────────────
function getDistance(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c * 1000;
}

function escapeHtml(str: string): string {
  if (!str) return '';
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export function isHorecaCategory(category?: string): boolean {
  if (!category) return false;
  const c = category.toLowerCase();
  return (
    c.includes('horeca') ||
    c.includes('restaurant') ||
    c.includes('cafe') ||
    c.includes('coffee') ||
    c.includes('ռեստորան') ||
    c.includes('սրճարան') ||
    c.includes('սնունդ') ||
    c.includes('սրահ') ||
    c.includes('արագ') ||
    c.includes('հանդիսություն') ||
    c.includes('food') ||
    c.includes('bar') ||
    c.includes('bakery') ||
    c.includes('pub')
  );
}

/** Verify a Leaflet map still has live DOM panes before calling methods that read `_leaflet_pos`. */
function isMapAlive(map: L.Map | null | undefined): map is L.Map {
  if (!map) return false;
  const m = map as any;
  return Boolean(m._loaded && m._mapPane && m._container && m._container.isConnected);
}

// ─── Icon builders ────────────────────────────────────────────────────────────

function isExternalMarker(m?: Partial<LeafletMarkerItem>): boolean {
  if (!m) return false;
  return Boolean(m.isExternal || String(m.id ?? "").startsWith("horeca-"));
}

const REGISTERED_ICON_CACHE: Record<"open" | "closed", L.DivIcon | null> = {
  open: null,
  closed: null,
};
const EXTERNAL_ICON_CACHE: Record<"open" | "closed", L.DivIcon | null> = {
  open: null,
  closed: null,
};
const PROMOTED_ICON_CACHE: Record<"open" | "closed", L.DivIcon | null> = {
  open: null,
  closed: null,
};
let HOVERED_ICON_CACHE: L.DivIcon | null = null;
const CLUSTER_ICON_CACHE = new Map<string, L.DivIcon>();

function buildRegisteredIcon(isOpen: boolean = true): L.DivIcon {
  const key = isOpen ? "open" : "closed";
  if (REGISTERED_ICON_CACHE[key]) return REGISTERED_ICON_CACHE[key]!;
  const fillColor = "#10b981";
  const badgeColor = "#047857";

  const icon = L.divIcon({
    html: `
      <svg width="34" height="42" viewBox="0 0 34 42" fill="none" xmlns="http://www.w3.org/2000/svg"
           style="display:block;">
        <ellipse cx="16" cy="40.4" rx="5.5" ry="1.6" fill="rgba(15,23,42,0.22)"/>
        <g transform="translate(2, 5)">
          <path d="M14 0C6.268 0 0 6.268 0 14c0 9.5 14 22 14 22S28 23.5 28 14C28 6.268 21.732 0 14 0z"
                fill="${fillColor}" stroke="#ffffff" stroke-width="1.8"/>
          <circle cx="14" cy="14" r="6.5" fill="#ffffff" fill-opacity="0.96"/>
          <rect x="10" y="10" width="8" height="8" rx="0.8" fill="${fillColor}"/>
          <rect x="12" y="14" width="2" height="4" fill="#ffffff"/>
          <rect x="11" y="11" width="2.2" height="2.2" fill="#ffffff" fill-opacity="0.75"/>
          <rect x="14.8" y="11" width="2.2" height="2.2" fill="#ffffff" fill-opacity="0.75"/>
        </g>
        <circle cx="25.5" cy="9" r="6.2" fill="${badgeColor}" stroke="#ffffff" stroke-width="1.6"/>
        <path d="M22.7 9.1l1.9 1.9 3.6-3.7" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
    `,
    className: `leaflet-custom-pin-icon leaflet-registered-pin-icon ${isOpen ? '' : 'is-closed-pin'}`,
    iconSize: [34, 42],
    iconAnchor: [16, 41],
    popupAnchor: [0, -40],
    tooltipAnchor: [16, -20],
  });
  REGISTERED_ICON_CACHE[key] = icon;
  return icon;
}

function buildExternalHorecaIcon(isOpen: boolean = true): L.DivIcon {
  const key = isOpen ? "open" : "closed";
  if (EXTERNAL_ICON_CACHE[key]) return EXTERNAL_ICON_CACHE[key]!;
  const fillColor = isOpen ? "#64748b" : "#94a3b8";

  const icon = L.divIcon({
    html: `
      <svg width="24" height="32" viewBox="0 0 24 32" fill="none" xmlns="http://www.w3.org/2000/svg"
           style="display:block;">
        <ellipse cx="12" cy="30.5" rx="4.2" ry="1.3" fill="rgba(15,23,42,0.18)"/>
        <path d="M12 1C5.925 1 1 5.925 1 12c0 8.1 11 18.5 11 18.5S23 20.1 23 12C23 5.925 18.075 1 12 1z"
              fill="${fillColor}" stroke="#ffffff" stroke-width="1.2"/>
        <circle cx="12" cy="11.5" r="4.8" fill="#ffffff" fill-opacity="0.92"/>
        <circle cx="12" cy="11.5" r="2.2" fill="${fillColor}"/>
      </svg>
    `,
    className: `leaflet-custom-pin-icon leaflet-external-pin-icon ${isOpen ? '' : 'is-closed-pin'}`,
    iconSize: [24, 32],
    iconAnchor: [12, 31],
    popupAnchor: [0, -30],
    tooltipAnchor: [13, -15],
  });
  EXTERNAL_ICON_CACHE[key] = icon;
  return icon;
}

function buildPromotedIcon(isOpen: boolean = true): L.DivIcon {
  const key = isOpen ? "open" : "closed";
  if (PROMOTED_ICON_CACHE[key]) return PROMOTED_ICON_CACHE[key]!;

  const icon = L.divIcon({
    html: `
      <div style="position:relative;width:36px;height:46px;opacity:1;">
        <span style="position:absolute;left:50%;bottom:0;transform:translateX(-50%);width:22px;height:10px;border-radius:9999px;background:radial-gradient(circle,rgba(245,158,11,0.42) 0%,rgba(245,158,11,0) 72%);"></span>
        <svg width="36" height="44" viewBox="0 0 36 44" fill="none" xmlns="http://www.w3.org/2000/svg"
             style="position:relative;display:block;">
          <defs>
            <linearGradient id="treeoPromoGrad" x1="0" y1="0" x2="36" y2="44" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stop-color="#fbbf24"/>
              <stop offset="55%" stop-color="#f59e0b"/>
              <stop offset="100%" stop-color="#ea580c"/>
            </linearGradient>
          </defs>
          <path d="M18 0C8.059 0 0 8.059 0 18c0 12.2 18 26 18 26s18-13.8 18-26C36 8.059 27.941 0 18 0z"
                fill="url(#treeoPromoGrad)" stroke="#ffffff" stroke-width="2"/>
          <circle cx="18" cy="17.5" r="8.5" fill="#ffffff" fill-opacity="0.96"/>
          <path d="M18 11.8l1.65 3.35 3.7.54-2.67 2.6.63 3.68L18 20.23l-3.31 1.74.63-3.68-2.67-2.6 3.7-.54L18 11.8z"
                fill="#f59e0b"/>
        </svg>
      </div>
    `,
    className: `leaflet-custom-pin-icon leaflet-promoted-pin-icon ${isOpen ? '' : 'is-closed-pin'}`,
    iconSize: [36, 46],
    iconAnchor: [18, 44],
    popupAnchor: [0, -42],
    tooltipAnchor: [18, -22],
  });
  PROMOTED_ICON_CACHE[key] = icon;
  return icon;
}

function buildHoveredIcon(): L.DivIcon {
  if (HOVERED_ICON_CACHE) return HOVERED_ICON_CACHE;
  HOVERED_ICON_CACHE = L.divIcon({
    html: `
      <div class="pulsing-marker-wrapper">
        <div class="pulsing-marker-dot"></div>
        <div class="pulsing-marker-pulse"></div>
      </div>
    `,
    className: "leaflet-pulsing-marker-container",
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    tooltipAnchor: [14, 0],
  });
  return HOVERED_ICON_CACHE;
}

function getMarkerIcon(m?: Partial<LeafletMarkerItem>): L.DivIcon {
  const isOpen = m?.isOpen ?? true;
  if (m?.isPromoted) {
    return buildPromotedIcon(isOpen);
  }
  if (isExternalMarker(m)) {
    return buildExternalHorecaIcon(isOpen);
  }
  return buildRegisteredIcon(isOpen);
}

function buildClusterIcon(count: number): L.DivIcon {
  const label = count > 99 ? "99+" : String(count);
  const cached = CLUSTER_ICON_CACHE.get(label);
  if (cached) return cached;
  const icon = L.divIcon({
    html: `<div style="display:flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:9999px;background:rgba(71,85,105,0.92);color:#ffffff;border:2.5px solid #ffffff;box-shadow:0 3px 8px rgba(15,23,42,0.22);font-weight:700;font-size:12px;">${label}</div>`,
    className: "leaflet-cluster-marker-container",
    iconSize: [36, 36],
    iconAnchor: [18, 18],
  });
  CLUSTER_ICON_CACHE.set(label, icon);
  return icon;
}

function getMarkerZIndexOffset(m?: Partial<LeafletMarkerItem>): number {
  if (m?.isPromoted) return 600;
  if (isExternalMarker(m)) return -100;
  if (m?.plan === "premium") return 400;
  return 250;
}

// ─── Types ───────────────────────────────────────────────────────────────────

export interface ExternalSocialLink {
  platform: 'instagram' | 'facebook' | 'telegram' | 'tiktok' | 'whatsapp' | 'tripadvisor' | 'booking';
  label: string;
  url: string;
}

export interface ExternalPlaceDetails {
  id: string;
  name: string;
  category?: string;
  subCategory?: string;
  address?: string;
  city?: string;
  phone?: string;
  website?: string;
  email?: string;
  openingHours?: string;
  cuisine?: string;
  socials?: ExternalSocialLink[];
  rating?: number | null;
  reviewCount?: number;
  lat: number;
  lng: number;
  isOpen?: boolean;
}

export interface LeafletMarkerItem {
  id: string | number;
  companyId?: string | number;
  locationId?: string;
  lat: number;
  lng: number;
  popupContent?: string;
  draggable?: boolean;
  slug?: string;
  name?: string;
  category?: string;
  addressDetails?: string;
  rating?: number;
  reviewCount?: number;
  plan?: 'starter' | 'standard' | 'premium' | string;
  isPromoted?: boolean;
  adTier?: string;
  isExternal?: boolean;
  isOpen?: boolean;
  image?: string;
  externalPlace?: ExternalPlaceDetails;
}

export interface LeafletMapProps {
  center: [number, number];
  zoom: number;
  markers?: LeafletMarkerItem[];
  height?: string;
  scrollWheelZoom?: boolean;
  zoomControl?: boolean;
  className?: string;
  onMapClick?: (lat: number, lng: number) => void;
  onMarkerDragEnd?: (id: string | number, lat: number, lng: number) => void;
  tileLayerUrl?: string;
  tileLayerAttribution?: string;
  readonly?: boolean;
  fitAllBounds?: boolean;
  hoveredLocationId?: string | number | null;
  hideFullscreenControl?: boolean;
  onMapMoveEnd?: (lat: number, lng: number) => void;
  fixedCenterMarker?: boolean;
  hideRadarControl?: boolean;
  showHorecaPlaces?: boolean;
}

// ─── Subcomponents ──────────────────────────────────────────────────────────

function MapSaveButton({ business }: { business: LeafletMarkerItem }) {
  const { currentUser } = useAuth();
  const { showToast } = useToast();
  const isBusinessUser = currentUser?.role === "business_owner" || currentUser?.accountType === "business";

  const [isFavorited, setIsFavorited] = useState(false);

  useEffect(() => {
    if (!currentUser || isBusinessUser || !business) {
      setIsFavorited(false);
      return;
    }
    if (typeof window !== "undefined") {
      try {
        const uKey = currentUser.username || currentUser.email || (currentUser as any).id || (currentUser as any)._id || "";
        const userFavsKey = `armbiz_favorites_${uKey}`;
        const favsStr = localStorage.getItem(userFavsKey);
        if (favsStr) {
          const favs: string[] = JSON.parse(favsStr);
          if (favs.includes(String(business.id)) || (business.slug && favs.includes(business.slug))) {
            setIsFavorited(true);
          } else {
            setIsFavorited(false);
          }
        } else {
          setIsFavorited(false);
        }
      } catch (e) { }
    }
  }, [business.id, business.slug, currentUser, isBusinessUser]);

  const toggleFavorite = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (isBusinessUser) return;

    if (!currentUser) {
      showToast();
      return;
    }

    if (typeof window === "undefined") return;

    try {
      const uKey = currentUser.username || currentUser.email || (currentUser as any).id || (currentUser as any)._id || "";
      if (!uKey) return;
      const userFavsKey = `armbiz_favorites_${uKey}`;
      const userItemsKey = `armbiz_favorites_items_${uKey}`;

      const favsStr = localStorage.getItem(userFavsKey);
      const itemsStr = localStorage.getItem(userItemsKey);

      let favs: string[] = favsStr ? JSON.parse(favsStr) : [];
      let itemsMap: Record<string, any> = itemsStr ? JSON.parse(itemsStr) : {};

      const key = business.slug || String(business.id);
      const isCurrentlyFav = favs.includes(String(business.id)) || (business.slug && favs.includes(business.slug));

      if (isCurrentlyFav) {
        favs = favs.filter((id) => id !== String(business.id) && id !== business.slug);
        delete itemsMap[String(business.id)];
        if (business.slug) delete itemsMap[business.slug];
        setIsFavorited(false);
      } else {
        if (key && !favs.includes(key)) favs.push(key);
        itemsMap[key] = {
          id: String(business.id),
          slug: business.slug || String(business.id),
          name: business.name ? String(business.name).slice(0, 100) : "",
          city: "Yerevan",
          category: business.category,
          ratingAvg: business.rating || 5.0,
          logo: business.image || "",
          logoUrl: business.image || ""
        };
        setIsFavorited(true);

        const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
        const startX = rect.left + rect.width / 2;
        const startY = rect.top + rect.height / 2;

        const event = new CustomEvent("fly-to-bookmark", {
          detail: { x: startX, y: startY },
        });
        window.dispatchEvent(event);
      }

      localStorage.setItem(userFavsKey, JSON.stringify(favs));
      localStorage.setItem(userItemsKey, JSON.stringify(itemsMap));
      window.dispatchEvent(new Event("favoritesUpdated"));
    } catch (e) {
      console.error("Failed to update favorites:", e);
    }
  };

  return (
    <button className={`save-btn ${isFavorited ? 'active' : ''}`} aria-label="Save" onClick={toggleFavorite}>
      <Bookmark size={14} className={isFavorited ? 'fill-current text-[#F59E0B]' : ''} color={isFavorited ? '#F59E0B' : 'currentColor'} />
    </button>
  );
}

// ─── Component ───────────────────────────────────────────────────────────────

export default function LeafletMap({
  center = [40.1872, 44.5152],
  zoom = 13,
  markers = [],
  height = "100%",
  scrollWheelZoom = false,
  zoomControl = true,
  className = "",
  onMapClick,
  onMarkerDragEnd,
  tileLayerUrl = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
  tileLayerAttribution = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  readonly = false,
  fitAllBounds = false,
  hoveredLocationId = null,
  hideFullscreenControl = false,
  onMapMoveEnd,
  fixedCenterMarker = false,
  hideRadarControl = false,
  showHorecaPlaces = true,
}: LeafletMapProps) {
  const router = useRouter();
  const { locale, t } = useI18n();
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const markersGroupRef = useRef<L.LayerGroup | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showNearbyRestaurants, setShowNearbyRestaurants] = useState(false);
  const [isSearchingNearby, setIsSearchingNearby] = useState(false);
  const [hasSearchedNearby, setHasSearchedNearby] = useState(false);
  const [searchRadius, setSearchRadius] = useState<number>(1000);
  const [userLocation, setUserLocation] = useState<[number, number] | null>(null);
  const [isRadiusPanelExpanded, setIsRadiusPanelExpanded] = useState(true);
  const [activeNearbyId, setActiveNearbyId] = useState<string | number | null>(null);
  const cardsContainerRef = useRef<HTMLDivElement>(null);
  const blockFitBoundsRef = useRef(false);

  const shouldLoadHoreca = Boolean(showHorecaPlaces && !readonly && !fixedCenterMarker);

  // Dynamic HoReCa places (restaurants, cafes, banquet halls, fast food)
  const [horecaMarkers, setHorecaMarkers] = useState<LeafletMarkerItem[]>([]);
  const [selectedExternalPlace, setSelectedExternalPlace] = useState<ExternalPlaceDetails | null>(null);
  const [currentZoom, setCurrentZoom] = useState<number>(zoom);
  const roundedZoom = Math.round(currentZoom);
  const clusterZoomBucket = roundedZoom <= 11 ? roundedZoom : 12;
  const lastHorecaFetchRef = useRef<[number, number] | null>(null);
  const lastHorecaViewportKeyRef = useRef<string>("");
  const horecaAbortRef = useRef<AbortController | null>(null);
  const isMountedRef = useRef(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      horecaAbortRef.current?.abort();
    };
  }, []);

  const fetchHorecaPlaces = useCallback(
    async (
      cLat: number,
      cLng: number,
      radius = 4500,
      bounds?: { minLat: number; maxLat: number; minLng: number; maxLng: number },
      zoomLevel = 13
    ) => {
      if (!shouldLoadHoreca) return;
      horecaAbortRef.current?.abort();
      const controller = new AbortController();
      horecaAbortRef.current = controller;
      try {
        const clampedRadius = Math.min(25000, Math.max(500, Math.round(radius)));
        const query = bounds
          ? `minLat=${bounds.minLat}&maxLat=${bounds.maxLat}&minLng=${bounds.minLng}&maxLng=${bounds.maxLng}&zoom=${Math.round(zoomLevel)}`
          : `lat=${cLat}&lng=${cLng}&radius=${clampedRadius}&zoom=${Math.round(zoomLevel)}`;
        const res = await fetch(`/api/places/horeca?${query}`, {
          headers: { 'Accept-Language': locale || 'hy' },
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data = await res.json();
        if (controller.signal.aborted || !Array.isArray(data.places) || !isMountedRef.current) return;

        const mapped: LeafletMarkerItem[] = data.places
          .filter((p: any) => {
            const c = String(p.category || '').trim().toLowerCase();
            const sc = String(p.subCategory || '').trim().toLowerCase();
            return (
              c !== 'hotel' &&
              c !== 'guest_house' &&
              c !== 'guest house' &&
              sc !== 'hotel' &&
              sc !== 'guest_house' &&
              sc !== 'guest house'
            );
          })
          .map((p: any) => ({
          id: `horeca-${p.id}`,
          companyId: `horeca-${p.id}`,
          lat: p.lat,
          lng: p.lng,
          name: p.name,
          category: p.subCategory || 'HoReCa',
          addressDetails: p.address,
          rating: p.rating,
          reviewCount: p.reviewCount,
          isOpen: p.isOpen,
          isExternal: true,
          plan: 'standard',
          externalPlace: {
            id: String(p.externalPlaceId || p.id),
            name: p.name,
            category: p.category,
            subCategory: p.subCategory || 'HoReCa',
            address: p.address || '',
            city: p.city || 'Yerevan',
            phone: p.phone || '',
            website: p.website || '',
            email: p.email || '',
            openingHours: p.openingHours || '',
            cuisine: p.cuisine || '',
            socials: Array.isArray(p.socials) ? p.socials : [],
            rating: typeof p.rating === 'number' ? p.rating : null,
            reviewCount: typeof p.reviewCount === 'number' ? p.reviewCount : 0,
            lat: Number(p.lat),
            lng: Number(p.lng),
            isOpen: typeof p.isOpen === 'boolean' ? p.isOpen : true,
          },
        }));

        if (bounds) {
          // Replace active viewport external places cleanly while bounding DOM marker count
          setHorecaMarkers(mapped.slice(0, 260));
        } else {
          setHorecaMarkers((prev) => {
            const existingIds = new Set(prev.map(item => item.id));
            const combined = [...prev];
            mapped.forEach(m => {
              if (!existingIds.has(m.id)) {
                existingIds.add(m.id);
                combined.push(m);
              }
            });
            return combined.length > 500 ? combined.slice(combined.length - 500) : combined;
          });
        }
        lastHorecaFetchRef.current = [cLat, cLng];
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
        console.warn('Failed to load HoReCa places:', err);
      }
    },
    [shouldLoadHoreca, locale]
  );

  const fetchHorecaPlacesRef = useRef(fetchHorecaPlaces);
  useEffect(() => {
    fetchHorecaPlacesRef.current = fetchHorecaPlaces;
  }, [fetchHorecaPlaces]);

  const shouldLoadHorecaRef = useRef(shouldLoadHoreca);
  useEffect(() => {
    shouldLoadHorecaRef.current = shouldLoadHoreca;
  }, [shouldLoadHoreca]);

  const showNearbyRestaurantsRef = useRef(showNearbyRestaurants);
  useEffect(() => {
    showNearbyRestaurantsRef.current = showNearbyRestaurants;
  }, [showNearbyRestaurants]);

  const pinnedCompanyCardRef = useRef(false);
  const [isPinnedCard, setIsPinnedCard] = useState(false);

  const lastViewportKeyRef = useRef<string>("");

  useEffect(() => {
    if (!shouldLoadHoreca) return;
    const cLat = !isFinite(Number(center[0])) ? 40.1811 : Number(center[0]);
    const cLng = !isFinite(Number(center[1])) ? 44.5136 : Number(center[1]);
    const last = lastHorecaFetchRef.current;
    if (!last || getDistance(last[0], last[1], cLat, cLng) > 1200) {
      fetchHorecaPlaces(cLat, cLng, 4500);
    }
  }, [center, shouldLoadHoreca, fetchHorecaPlaces]);

  // Manage global body class for nearby restaurants state to hide overlapping mobile UI
  useEffect(() => {
    if (showNearbyRestaurants) {
      document.body.classList.add('nearby-restaurants-active');
    } else {
      document.body.classList.remove('nearby-restaurants-active');
      setActiveNearbyId(null);
    }
    return () => {
      document.body.classList.remove('nearby-restaurants-active');
    };
  }, [showNearbyRestaurants]);

  // Keep map viewport above mobile toggle button when external place card is open
  useEffect(() => {
    if (selectedExternalPlace && !readonly) {
      document.body.classList.add('external-place-active');
    } else {
      document.body.classList.remove('external-place-active');
    }
    return () => {
      document.body.classList.remove('external-place-active');
    };
  }, [selectedExternalPlace, readonly]);

  // Update zoom button titles dynamically for English / Armenian / Russian
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const zoomInTitle = locale === 'hy' ? 'Մոտեցնել' : locale === 'ru' ? 'Увеличить' : 'Zoom in';
    const zoomOutTitle = locale === 'hy' ? 'Հեռացնել' : locale === 'ru' ? 'Уменьшить' : 'Zoom out';

    const inBtn = container.querySelector('.leaflet-control-zoom-in');
    const outBtn = container.querySelector('.leaflet-control-zoom-out');
    if (inBtn) {
      inBtn.setAttribute('title', zoomInTitle);
      inBtn.setAttribute('aria-label', zoomInTitle);
    }
    if (outBtn) {
      outBtn.setAttribute('title', zoomOutTitle);
      outBtn.setAttribute('aria-label', zoomOutTitle);
    }
  }, [locale]);

  // Registry: id → Leaflet marker instance (to swap icons without rebuilding)
  const markerRegistryRef = useRef<Map<string | number, L.Marker>>(new Map());
  const markerCompanyRegistryRef = useRef<Map<string | number, string | number>>(new Map());
  const markerDataMapRef = useRef<Map<string | number, LeafletMarkerItem>>(new Map());
  const companyToMarkerIdsRef = useRef<Map<string | number, Set<string | number>>>(new Map());
  const renderedRecordsRef = useRef<
    Map<string, { marker: L.Marker; sig: string; markerId?: string | number }>
  >(new Map());
  const activeHoverMarkerIdsRef = useRef<Set<string | number>>(new Set());

  // Tracks the currently highlighted id so we can restore it on the next hover
  const prevHoveredIdRef = useRef<string | number | null>(null);
  const hoverTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const preHoverViewRef = useRef<{ center: [number, number]; zoom: number } | null>(null);
  const didFlyToHoverRef = useRef(false);

  const [internalHoveredCompanyId, setInternalHoveredCompanyId] = useState<string | number | null>(null);

  // Store latest bounds fn so ResizeObserver / fullscreen can call it
  const fitBoundsFnRef = useRef<((animate: boolean) => void) | null>(null);

  const onMapMoveEndRef = useRef(onMapMoveEnd);
  useEffect(() => { onMapMoveEndRef.current = onMapMoveEnd; }, [onMapMoveEnd]);

  const userMarkerRef = useRef<L.Marker | null>(null);
  const userRadiusCircleRef = useRef<L.Circle | null>(null);
  const userRadiusWaveRef = useRef<L.Circle | null>(null);

  // ── 1. Init map ────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    let isUnmounted = false;
    let moveTimeout: ReturnType<typeof setTimeout> | null = null;
    const markerRegistry = markerRegistryRef.current;
    const markerCompanyRegistry = markerCompanyRegistryRef.current;
    const markerDataMap = markerDataMapRef.current;
    const companyToMarkerIds = companyToMarkerIdsRef.current;
    const renderedRecords = renderedRecordsRef.current;
    const activeHoverMarkerIds = activeHoverMarkerIdsRef.current;

    // Clear any existing leaflet container property to prevent re-initialization error
    const container = containerRef.current as any;
    if (container._leaflet_id) {
      container._leaflet_id = null;
    }

    const safeCenter: [number, number] = [
      !isFinite(Number(center[0])) ? 40.1872 : Number(center[0]),
      !isFinite(Number(center[1])) ? 44.5152 : Number(center[1]),
    ];

    const map = L.map(container, {
      zoomControl: zoomControl && !readonly,
      scrollWheelZoom,
      dragging: !readonly,
      attributionControl: false,
      zoomAnimation: true,
      zoomAnimationThreshold: 8,
      fadeAnimation: true,
      markerZoomAnimation: true,
      zoomSnap: 0.5,
      zoomDelta: 1,
      wheelDebounceTime: 35,
      wheelPxPerZoomLevel: 100,
      inertia: true,
      inertiaDeceleration: 2400,
      inertiaMaxSpeed: 1500,
      easeLinearity: 0.25,
    }).setView(safeCenter, zoom);

    const tileLayer = L.tileLayer(tileLayerUrl, {
      attribution: tileLayerAttribution,
      maxZoom: 19,
      keepBuffer: 4,
      updateWhenIdle: false,
      updateWhenZooming: false,
      updateInterval: 150,
    }).addTo(map);
    tileLayerRef.current = tileLayer;

    if (!readonly) {
      if (!scrollWheelZoom) {
        map.on("focus", () => map.scrollWheelZoom.enable());
        map.on("blur", () => map.scrollWheelZoom.disable());
      }
      map.on("click", () => {
        if (!scrollWheelZoom) {
          map.scrollWheelZoom.enable();
        }
        pinnedCompanyCardRef.current = false;
        setIsPinnedCard(false);
        setInternalHoveredCompanyId(null);
      });
    }

    if (onMapClick && !readonly) {
      map.on("click", (e: L.LeafletMouseEvent) => {
        setSelectedExternalPlace(null);
        onMapClick(e.latlng.lat, e.latlng.lng);
      });
    } else if (!readonly) {
      map.on("click", () => {
        setSelectedExternalPlace(null);
      });
    }

    if (!readonly) {
      map.on("moveend", () => {
        if (isUnmounted || !isMapAlive(map) || mapRef.current !== map) return;
        if (onMapMoveEndRef.current) {
          const currentCenter = map.getCenter();
          onMapMoveEndRef.current(currentCenter.lat, currentCenter.lng);
        }
        if (moveTimeout) clearTimeout(moveTimeout);
        moveTimeout = setTimeout(() => {
          if (isUnmounted || !isMapAlive(map) || mapRef.current !== map) return;
          const z = map.getZoom();
          const nextBucket = Math.round(z) <= 11 ? Math.round(z) : 12;
          setCurrentZoom((prev) => {
            const prevBucket = Math.round(prev) <= 11 ? Math.round(prev) : 12;
            return prevBucket === nextBucket ? prev : z;
          });
          if (!shouldLoadHorecaRef.current || didFlyToHoverRef.current) return;
          const newCenter = map.getCenter();
          const mapBounds = map.getBounds();
          const viewportKey = `${Math.round(z)}:${mapBounds.getSouth().toFixed(3)}:${mapBounds.getWest().toFixed(3)}:${mapBounds.getNorth().toFixed(3)}:${mapBounds.getEast().toFixed(3)}`;
          if (lastHorecaViewportKeyRef.current !== viewportKey) {
            lastHorecaViewportKeyRef.current = viewportKey;
            const ne = mapBounds.getNorthEast();
            const viewportRadius = Math.min(25000, Math.max(2500, Math.round(newCenter.distanceTo(ne))));
            fetchHorecaPlacesRef.current(
              newCenter.lat,
              newCenter.lng,
              viewportRadius,
              {
                minLat: mapBounds.getSouth(),
                maxLat: mapBounds.getNorth(),
                minLng: mapBounds.getWest(),
                maxLng: mapBounds.getEast(),
              },
              z
            );
          }
        }, 400);
      });
    }

    const markersGroup = L.layerGroup().addTo(map);
    markersGroupRef.current = markersGroup;
    mapRef.current = map;

    // Let the browser paint before we call invalidateSize
    const sizeTimer = setTimeout(() => {
      if (!isUnmounted && isMapAlive(map) && mapRef.current === map) {
        map.invalidateSize();
      }
    }, 100);
    return () => {
      isUnmounted = true;
      clearTimeout(sizeTimer);
      if (moveTimeout) {
        clearTimeout(moveTimeout);
        moveTimeout = null;
      }
      if (hoverTimeoutRef.current) {
        clearTimeout(hoverTimeoutRef.current);
        hoverTimeoutRef.current = null;
      }
      if (map) {
        try {
          // Detach listeners before stopping animations so stop() cannot fire moveend into teardown
          map.off();
          map.stop();
          map.remove();
        } catch (e) {
          console.error("Leaflet cleanup error", e);
        }
      }
      mapRef.current = null;
      tileLayerRef.current = null;
      markersGroupRef.current = null;
      userMarkerRef.current = null;
      userRadiusCircleRef.current = null;
      userRadiusWaveRef.current = null;
      lastViewportKeyRef.current = "";
      markerRegistry.clear();
      markerCompanyRegistry.clear();
      markerDataMap.clear();
      companyToMarkerIds.clear();
      renderedRecords.clear();
      activeHoverMarkerIds.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── 1b. Tile layer swap (theme changes) ───────────────────────────────────
  useEffect(() => {
    const map = mapRef.current;
    if (!isMapAlive(map)) return;
    tileLayerRef.current?.remove();
    tileLayerRef.current = L.tileLayer(tileLayerUrl, {
      attribution: tileLayerAttribution,
      maxZoom: 19,
      keepBuffer: 4,
      updateWhenIdle: false,
      updateWhenZooming: false,
      updateInterval: 150,
    }).addTo(map);
  }, [tileLayerUrl, tileLayerAttribution]);

  // ── 1c. User Location marker ──────────────────────────────────────────────
  useEffect(() => {
    const map = mapRef.current;
    if (!isMapAlive(map) || !userLocation) return;

    const buildUserIcon = (isScanning: boolean) => L.divIcon({
      html: `
        <div class="user-pulsing-marker">
          <div class="user-pulsing-dot"></div>
          <div class="user-pulsing-pulse"></div>
          ${isScanning ? `
            <div class="wifi-wave-container">
               <div class="wifi-wave"></div>
               <div class="wifi-wave"></div>
               <div class="wifi-wave"></div>
            </div>
          ` : ''}
        </div>
      `,
      className: "leaflet-user-marker",
      iconSize: [24, 24],
      iconAnchor: [12, 12]
    });

    if (userMarkerRef.current) {
      userMarkerRef.current.setLatLng(userLocation);
      userMarkerRef.current.setIcon(buildUserIcon(showNearbyRestaurants));
    } else {
      userMarkerRef.current = L.marker(userLocation, {
        icon: buildUserIcon(showNearbyRestaurants),
        zIndexOffset: 1000
      }).addTo(map);

      userMarkerRef.current.on('click', () => {
        const currentLatLng = userMarkerRef.current?.getLatLng();
        if (currentLatLng && isMapAlive(mapRef.current)) {
          blockFitBoundsRef.current = true;
          mapRef.current.flyTo(currentLatLng, 17, { animate: true, duration: 1.5, easeLinearity: 0.1 });
          setTimeout(() => { blockFitBoundsRef.current = false; }, 1600);
        }
      });
    }

    if (showNearbyRestaurants) {
      // Static dashed boundary
      if (!isSearchingNearby && !hasSearchedNearby) {
        if (userRadiusCircleRef.current) {
          userRadiusCircleRef.current.setLatLng(userLocation);
          userRadiusCircleRef.current.setRadius(searchRadius);
        } else {
          userRadiusCircleRef.current = L.circle(userLocation, {
            radius: searchRadius,
            color: '#10b981',
            fillColor: '#10b981',
            fillOpacity: 0.05,
            weight: 2,
            dashArray: "4 4",
            interactive: false
          }).addTo(map);
        }
      } else {
        if (userRadiusCircleRef.current) {
          userRadiusCircleRef.current.remove();
          userRadiusCircleRef.current = null;
        }
      }

      // Animated expanding wave
      if (isSearchingNearby) {
        if (userRadiusWaveRef.current) {
          userRadiusWaveRef.current.setLatLng(userLocation);
          userRadiusWaveRef.current.setRadius(searchRadius);
        } else {
          userRadiusWaveRef.current = L.circle(userLocation, {
            radius: searchRadius,
            color: '#10b981',
            fillColor: '#10b981',
            fillOpacity: 0.1,
            weight: 3,
            className: 'radar-zone-wave',
            interactive: false
          }).addTo(map);
        }
      } else {
        if (userRadiusWaveRef.current) {
          userRadiusWaveRef.current.remove();
          userRadiusWaveRef.current = null;
        }
      }
    } else {
      if (userRadiusCircleRef.current) {
        userRadiusCircleRef.current.remove();
        userRadiusCircleRef.current = null;
      }
      if (userRadiusWaveRef.current) {
        userRadiusWaveRef.current.remove();
        userRadiusWaveRef.current = null;
      }
    }
  }, [userLocation, locale, showNearbyRestaurants, searchRadius, isSearchingNearby, hasSearchedNearby]);

  // ── Combine markers from props and dynamic HoReCa places (deduplicated) ───
  const allMarkers = React.useMemo(() => {
    const list: LeafletMarkerItem[] = [...(markers || [])];
    if (!shouldLoadHoreca) return list;

    const seenIds = new Set(list.map((m) => String(m.id)));
    const seenCoords = new Set(
      list.map((m) => `${Number(m.lat).toFixed(4)},${Number(m.lng).toFixed(4)}`)
    );
    const registeredCoordsAndNames = list.map((m) => ({
      lat: Number(m.lat),
      lng: Number(m.lng),
      name: String(m.name || "").trim().toLowerCase(),
    }));

    for (const hm of horecaMarkers) {
      const hmLat = Number(hm.lat);
      const hmLng = Number(hm.lng);
      const coordKey = `${hmLat.toFixed(4)},${hmLng.toFixed(4)}`;
      const hmName = String(hm.name || "").trim().toLowerCase();
      const matchesRegisteredPlace =
        Boolean(hmName) &&
        isFinite(hmLat) &&
        isFinite(hmLng) &&
        registeredCoordsAndNames.some(
          (reg) =>
            (reg.name === hmName ||
              (reg.name.startsWith(`${hmName} -`) || hmName.startsWith(`${reg.name} -`)) ||
              (hmName.length >= 4 && reg.name.includes(hmName))) &&
            isFinite(reg.lat) &&
            isFinite(reg.lng) &&
            getDistance(reg.lat, reg.lng, hmLat, hmLng) < 250
        );

      if (!seenIds.has(String(hm.id)) && !seenCoords.has(coordKey) && !matchesRegisteredPlace) {
        seenIds.add(String(hm.id));
        seenCoords.add(coordKey);
        list.push(hm);
      }
    }
    return list;
  }, [markers, horecaMarkers, shouldLoadHoreca]);

  const allMarkersRef = useRef<LeafletMarkerItem[]>(allMarkers);
  useEffect(() => {
    allMarkersRef.current = allMarkers;
  }, [allMarkers]);

  const nearbyRestaurants = React.useMemo(() => {
    const valid = allMarkers.filter(
      (m) => isFinite(Number(m.lat)) && isFinite(Number(m.lng))
    );
    if (userLocation) {
      const withinRadius = valid
        .map((m) => ({
          ...m,
          _distance: getDistance(userLocation[0], userLocation[1], Number(m.lat), Number(m.lng)),
        }))
        .filter((m: any) => m._distance <= searchRadius)
        .sort((a: any, b: any) => {
          const aExt = isExternalMarker(a) ? 1 : 0;
          const bExt = isExternalMarker(b) ? 1 : 0;
          if (aExt !== bExt) return aExt - bExt; // Partnering businesses first
          return a._distance - b._distance;
        });

      const partners = withinRadius.filter((m) => !isExternalMarker(m));
      const externals = withinRadius.filter((m) => isExternalMarker(m)).slice(0, 40);
      return [...partners, ...externals];
    }
    const partners = valid.filter((m) => !isExternalMarker(m));
    const externals = valid.filter((m) => isExternalMarker(m)).slice(0, 25);
    return [...partners, ...externals].slice(0, 45);
  }, [allMarkers, userLocation, searchRadius]);

  // ── 2. Rebuild markers ONLY when marker data changes (NOT on hover) ───────
  // ── 2. Reconcile markers incrementally (no full clear or flash on pan) ────
  useEffect(() => {
    const map = mapRef.current;
    const markersGroup = markersGroupRef.current;
    if (!isMapAlive(map) || !markersGroup) return;

    const markerRegistry = markerRegistryRef.current;
    const markerCompanyRegistry = markerCompanyRegistryRef.current;
    const markerDataMap = markerDataMapRef.current;
    const companyToMarkerIds = companyToMarkerIdsRef.current;
    const renderedRecords = renderedRecordsRef.current;
    const activeHoverIds = activeHoverMarkerIdsRef.current;

    const bounds = L.latLngBounds([]);
    const validList: [number, number][] = [];

    const propBounds = L.latLngBounds([]);
    const propValidList: [number, number][] = [];
    (markers || []).forEach((m) => {
      const lat = Number(m.lat);
      const lng = Number(m.lng);
      if (isFinite(lat) && isFinite(lng)) {
        propBounds.extend([lat, lng]);
        propValidList.push([lat, lng]);
      }
    });

    let filteredMarkers = allMarkers;
    if (showNearbyRestaurants) {
      if (!hasSearchedNearby) {
        filteredMarkers = [];
      } else {
        filteredMarkers = nearbyRestaurants;
      }
    }

    const nextKeys = new Set<string>();
    companyToMarkerIds.clear();

    const bindMarkerInteractions = (marker: L.Marker, markerId: string | number) => {
      marker.on("click", () => {
        const item = markerDataMapRef.current.get(markerId);
        if (!item) return;

        const wasNearbyMode = showNearbyRestaurantsRef.current;
        if (wasNearbyMode) {
          setShowNearbyRestaurants(false);
          setHasSearchedNearby(false);
          setActiveNearbyId(null);
        }

        if (item.externalPlace) {
          pinnedCompanyCardRef.current = false;
          setIsPinnedCard(false);
          setInternalHoveredCompanyId(null);
          setSelectedExternalPlace(item.externalPlace);
          return;
        }

        setSelectedExternalPlace(null);
        if (item.slug && !readonly) {
          const isMobileOrTouch = typeof window !== "undefined" && (
            window.innerWidth <= 768 ||
            window.matchMedia("(hover: none)").matches ||
            ('ontouchstart' in window) ||
            navigator.maxTouchPoints > 0
          );
          if ((isMobileOrTouch || wasNearbyMode) && (item.id || item.companyId)) {
            if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
            pinnedCompanyCardRef.current = true;
            setIsPinnedCard(true);
            setInternalHoveredCompanyId(item.locationId ? item.id : (item.companyId || item.id));
          } else {
            const targetUrl = item.locationId
              ? `/business/${item.slug}?branch=${encodeURIComponent(String(item.locationId))}`
              : `/business/${item.slug}`;
            router.push(targetUrl);
          }
        } else if (item.popupContent) {
          marker.openPopup();
        }
      });

      marker.on("dragend", () => {
        const item = markerDataMapRef.current.get(markerId);
        if (item?.draggable && !readonly && onMarkerDragEnd) {
          const pos = marker.getLatLng();
          onMarkerDragEnd(item.id, pos.lat, pos.lng);
        }
      });

      marker.on("mouseover", () => {
        const item = markerDataMapRef.current.get(markerId);
        if (!readonly && item?.slug && item?.companyId) {
          if (pinnedCompanyCardRef.current) return;
          if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
          setInternalHoveredCompanyId(item.companyId);
        }
      });

      marker.on("mouseout", () => {
        const item = markerDataMapRef.current.get(markerId);
        if (!readonly && item?.slug && item?.companyId) {
          if (pinnedCompanyCardRef.current) return;
          if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
          hoverTimeoutRef.current = setTimeout(() => {
            setInternalHoveredCompanyId(null);
          }, 260);
        }
      });
    };

    const reconcileSingleMarker = (m: LeafletMarkerItem) => {
      const lat = Number(m.lat);
      const lng = Number(m.lng);
      if (!isFinite(lat) || !isFinite(lng)) return;

      const compId = m.companyId || m.id;
      markerDataMap.set(m.id, m);
      markerCompanyRegistry.set(m.id, compId);
      let compSet = companyToMarkerIds.get(compId);
      if (!compSet) {
        compSet = new Set();
        companyToMarkerIds.set(compId, compSet);
      }
      compSet.add(m.id);

      const recordKey = `pin:${String(m.id)}`;
      nextKeys.add(recordKey);
      bounds.extend([lat, lng]);
      validList.push([lat, lng]);

      const sig = `${lat.toFixed(6)},${lng.toFixed(6)}|${m.isOpen ?? true ? 1 : 0}|${m.isPromoted ? 1 : 0}|${isExternalMarker(m) ? 1 : 0}|${m.plan || ""}|${m.draggable ? 1 : 0}|${m.slug || ""}|${m.name || ""}|${m.popupContent ? m.popupContent.length : 0}`;
      const existing = renderedRecords.get(recordKey);
      const isCurrentlyHovered = activeHoverIds.has(m.id);

      if (existing) {
        markerRegistry.set(m.id, existing.marker);
        if (existing.sig !== sig) {
          existing.marker.setLatLng([lat, lng]);
          if (!isCurrentlyHovered) {
            existing.marker.setIcon(getMarkerIcon(m));
            existing.marker.setZIndexOffset(getMarkerZIndexOffset(m));
          }
          if (m.popupContent) {
            if (existing.marker.getPopup()) {
              existing.marker.setPopupContent(m.popupContent);
            } else {
              existing.marker.bindPopup(m.popupContent, {
                maxWidth: 280,
                className: "custom-leaflet-popup",
              });
            }
          }
          existing.sig = sig;
        }
        return;
      }

      const marker = L.marker([lat, lng], {
        draggable: m.draggable && !readonly,
        icon: isCurrentlyHovered ? buildHoveredIcon() : getMarkerIcon(m),
        zIndexOffset: isCurrentlyHovered ? 1000 : getMarkerZIndexOffset(m),
      });

      if (m.popupContent) {
        marker.bindPopup(m.popupContent, {
          maxWidth: 280,
          className: "custom-leaflet-popup",
        });
      }

      // For external HoReCa markers (without DB business page slug), show clean name tooltip on hover
      if (!m.slug && m.name && !readonly) {
        marker.bindTooltip(
          `<div style="font-weight:600;font-size:12px;">${escapeHtml(m.name)}</div>${m.category ? `<div style="font-size:10px;color:#64748b;">${escapeHtml(m.category)}</div>` : ''}`,
          { direction: "top", offset: [0, -30], opacity: 0.96 }
        );
      }

      bindMarkerInteractions(marker, m.id);
      marker.addTo(markersGroup);
      if (isCurrentlyHovered) {
        marker.getElement()?.classList.add("is-hovered-pin");
      }
      markerRegistry.set(m.id, marker);
      renderedRecords.set(recordKey, { marker, sig, markerId: m.id });
    };

    if (filteredMarkers && filteredMarkers.length > 0) {
      const registeredPins = filteredMarkers.filter((m) => !isExternalMarker(m));
      const externalPins = filteredMarkers.filter((m) => isExternalMarker(m));

      // Registered green Treeo partners are always rendered individually and prominently
      registeredPins.forEach(reconcileSingleMarker);

      // Cluster unregistered slate pins when zoomed out (zoom <= 11) for nationwide clarity
      if (externalPins.length > 0 && clusterZoomBucket <= 11 && !readonly) {
        const gridDeg =
          clusterZoomBucket <= 8 ? 0.25 : clusterZoomBucket <= 9 ? 0.14 : clusterZoomBucket <= 10 ? 0.07 : 0.035;
        const clusters = new Map<string, LeafletMarkerItem[]>();

        externalPins.forEach((m) => {
          const lat = Number(m.lat);
          const lng = Number(m.lng);
          if (!isFinite(lat) || !isFinite(lng)) return;
          const cellKey = `${Math.floor(lat / gridDeg)}:${Math.floor(lng / gridDeg)}`;
          const arr = clusters.get(cellKey);
          if (arr) arr.push(m);
          else clusters.set(cellKey, [m]);
        });

        clusters.forEach((group, cellKey) => {
          if (group.length === 1) {
            reconcileSingleMarker(group[0]);
            return;
          }
          const avgLat = group.reduce((s, item) => s + Number(item.lat), 0) / group.length;
          const avgLng = group.reduce((s, item) => s + Number(item.lng), 0) / group.length;
          const recordKey = `cluster:${cellKey}:${group.length}:${avgLat.toFixed(3)},${avgLng.toFixed(3)}`;
          nextKeys.add(recordKey);
          if (renderedRecords.has(recordKey)) return;

          const clusterMarker = L.marker([avgLat, avgLng], {
            icon: buildClusterIcon(group.length),
            zIndexOffset: -50,
          });
          clusterMarker.on("click", () => {
            if (isMapAlive(map)) {
              const targetZoom = Math.min(14, Math.max(12, Math.round(map.getZoom()) + 3));
              map.setView([avgLat, avgLng], targetZoom, { animate: true });
            }
          });
          clusterMarker.addTo(markersGroup);
          renderedRecords.set(recordKey, { marker: clusterMarker, sig: recordKey });
        });
      } else {
        externalPins.forEach(reconcileSingleMarker);
      }
    }

    // Remove only stale markers/clusters that left the active set
    renderedRecords.forEach((rec, key) => {
      if (nextKeys.has(key)) return;
      markersGroup.removeLayer(rec.marker);
      renderedRecords.delete(key);
      if (rec.markerId !== undefined) {
        markerRegistry.delete(rec.markerId);
        markerCompanyRegistry.delete(rec.markerId);
        markerDataMap.delete(rec.markerId);
        activeHoverIds.delete(rec.markerId);
      }
    });

    const safeCenter: [number, number] = [
      !isFinite(Number(center[0])) ? 40.1811 : Number(center[0]),
      !isFinite(Number(center[1])) ? 44.5136 : Number(center[1]),
    ];

    const doFitBounds = (animate: boolean) => {
      if (blockFitBoundsRef.current) return;
      const m = mapRef.current;
      if (!isMapAlive(m)) return;
      const size = m.getSize();
      if (size.x === 0 || size.y === 0) return; // Prevent NaN errors if container is hidden

      if (fitAllBounds && propValidList.length > 1) {
        m.fitBounds(propBounds, { padding: [40, 40], maxZoom: 14, animate, duration: animate ? 0.5 : undefined });
      } else if (fitAllBounds && propValidList.length === 1) {
        m.setView(propValidList[0], 15, { animate });
      } else if (fitAllBounds && validList.length > 1 && (!markers || markers.length === 0)) {
        m.fitBounds(bounds, { padding: [40, 40], maxZoom: 14, animate, duration: animate ? 0.5 : undefined });
      } else {
        m.setView(safeCenter, zoom, { animate });
      }
    };

    fitBoundsFnRef.current = doFitBounds;

    // Fit viewport only on initial mount or when center/zoom/prop-markers/filter actually changed (not when async HoReCa markers arrive after panning)
    const viewportKey = `${safeCenter[0].toFixed(4)},${safeCenter[1].toFixed(4)}|${zoom}|${fitAllBounds}|${propValidList.length}`;
    if (lastViewportKeyRef.current !== viewportKey && !hoveredLocationId && !internalHoveredCompanyId) {
      lastViewportKeyRef.current = viewportKey;
      preHoverViewRef.current = null;
      didFlyToHoverRef.current = false;
      doFitBounds(true);
    }
    // hoveredLocationId intentionally excluded — handle it in a separate effect
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allMarkers, center, zoom, clusterZoomBucket, readonly, onMarkerDragEnd, fitAllBounds, router, showNearbyRestaurants, hasSearchedNearby, nearbyRestaurants]);

  // ── 3. Handle hover: differential swap on active pins + CSS container dim ─
  useEffect(() => {
    const map = mapRef.current;
    if (!isMapAlive(map)) return;
    const registry = markerRegistryRef.current;
    const companyRegistry = markerCompanyRegistryRef.current;
    const markerDataMap = markerDataMapRef.current;
    const companyToMarkerIds = companyToMarkerIdsRef.current;
    const prevHoverIds = activeHoverMarkerIdsRef.current;

    let activeCompanyId: string | number | null = null;
    let explicitLocationId: string | number | null = null;

    if (activeNearbyId) {
      explicitLocationId = activeNearbyId;
      activeCompanyId = companyRegistry.get(activeNearbyId) || activeNearbyId;
    } else if (internalHoveredCompanyId) {
      activeCompanyId = internalHoveredCompanyId;
    } else if (hoveredLocationId) {
      explicitLocationId = hoveredLocationId;
      if (companyRegistry.has(hoveredLocationId)) {
        activeCompanyId = companyRegistry.get(hoveredLocationId) || null;
      } else if (companyToMarkerIds.has(hoveredLocationId)) {
        activeCompanyId = hoveredLocationId;
      }
    }

    const nextHoverIds = new Set<string | number>();
    if (activeCompanyId !== null) {
      const mappedIds = companyToMarkerIds.get(activeCompanyId);
      if (mappedIds) {
        mappedIds.forEach((id) => nextHoverIds.add(id));
      } else if (registry.has(activeCompanyId)) {
        nextHoverIds.add(activeCompanyId);
      }
    }

    // Restore only previously hovered pins that are no longer hovered
    prevHoverIds.forEach((prevId) => {
      if (nextHoverIds.has(prevId)) return;
      const marker = registry.get(prevId);
      if (marker) {
        const m = markerDataMap.get(prevId);
        marker.setIcon(getMarkerIcon(m));
        marker.setZIndexOffset(getMarkerZIndexOffset(m));
        marker.getElement()?.classList.remove("is-hovered-pin");
      }
    });

    // Highlight only newly hovered pins
    const hoveredIcon = buildHoveredIcon();
    nextHoverIds.forEach((id) => {
      const marker = registry.get(id);
      if (marker && !prevHoverIds.has(id)) {
        marker.setIcon(hoveredIcon);
        marker.setZIndexOffset(1000);
        marker.getElement()?.classList.add("is-hovered-pin");
      }
    });

    activeHoverMarkerIdsRef.current = nextHoverIds;
    map.getContainer().classList.toggle("leaflet-has-active-hover", nextHoverIds.size > 0);

    if (activeCompanyId) {
      // If triggered by external hover (list card or nearby slider), fly cleanly to the markers
      if (explicitLocationId && isMapAlive(map)) {
        if (!preHoverViewRef.current) {
          const curCenter = map.getCenter();
          preHoverViewRef.current = {
            center: [curCenter.lat, curCenter.lng],
            zoom: map.getZoom(),
          };
        }
        didFlyToHoverRef.current = true;
        const size = map.getSize();
        if (size.x > 0 && size.y > 0) {
          const companyMarkersLatLng: [number, number][] = [];
          nextHoverIds.forEach((id) => {
            const marker = registry.get(id);
            if (!marker) return;
            const { lat, lng } = marker.getLatLng();
            if (isFinite(lat) && isFinite(lng)) {
              companyMarkersLatLng.push([lat, lng]);
            }
          });

          if (companyMarkersLatLng.length > 0) {
            map.stop();
            if (companyMarkersLatLng.length === 1) {
              map.flyTo(companyMarkersLatLng[0], Math.max(map.getZoom(), 14), {
                animate: true,
                duration: 0.42,
                easeLinearity: 0.25,
              });
            } else {
              map.flyToBounds(companyMarkersLatLng, {
                animate: true,
                duration: 0.45,
                padding: [50, 50],
                maxZoom: 14,
              });
            }
          }
        }
      }
    } else {
      if (didFlyToHoverRef.current && preHoverViewRef.current && isMapAlive(map)) {
        const restoreView = preHoverViewRef.current;
        preHoverViewRef.current = null;
        didFlyToHoverRef.current = false;
        map.stop();
        map.flyTo(restoreView.center, restoreView.zoom, {
          animate: true,
          duration: 0.4,
          easeLinearity: 0.25,
        });
      } else {
        preHoverViewRef.current = null;
        didFlyToHoverRef.current = false;
      }
    }
    prevHoveredIdRef.current = hoveredLocationId ?? null;
  }, [hoveredLocationId, internalHoveredCompanyId, activeNearbyId]);

  // ── 4. Fullscreen toggle ──────────────────────────────────────────────────
  useEffect(() => {
    const map = mapRef.current;
    if (!isMapAlive(map)) return;
    document.body.classList.toggle("map-fullscreen-active", isFullscreen);
    const t = setTimeout(() => {
      const currentMap = mapRef.current;
      if (!isMapAlive(currentMap)) return;
      const size = currentMap.getSize();
      if (size.x > 0 && size.y > 0) {
        currentMap.invalidateSize({ animate: false });
        if (fitBoundsFnRef.current) fitBoundsFnRef.current(false);
      }
    }, 150);
    return () => {
      document.body.classList.remove("map-fullscreen-active");
      clearTimeout(t);
    };
  }, [isFullscreen]);

  // ── 5. Manage active marker popup body class ─────────────────────────────

  const activeHoveredId = internalHoveredCompanyId || hoveredLocationId;
  const activeMarkerData = activeHoveredId
    ? allMarkers.find(m => m.id === activeHoveredId || m.companyId === activeHoveredId)
    : null;

  useEffect(() => {
    if (activeMarkerData) {
      document.body.classList.add("map-hover-card-active");
    } else {
      document.body.classList.remove("map-hover-card-active");
    }
    return () => {
      document.body.classList.remove("map-hover-card-active");
    };
  }, [activeMarkerData]);

  // ── 6. ResizeObserver ─────────────────────────────────────────────────────
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let rafId: number | null = null;
    const ro = new ResizeObserver((entries) => {
      const currentMap = mapRef.current;
      if (!isMapAlive(currentMap)) return;
      let hasValidSize = false;
      for (const e of entries) {
        if (e.contentRect.width > 0 && e.contentRect.height > 0) {
          hasValidSize = true;
          break;
        }
      }
      if (!hasValidSize) return;
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        rafId = null;
        const m = mapRef.current;
        if (!isMapAlive(m)) return;
        m.invalidateSize({ animate: false, pan: false });
      });
    });
    ro.observe(container);
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  // ─────────────────────────────────────────────────────────────────────────

  const openText = t.business?.openNow || (locale === 'hy' ? 'Բաց է' : locale === 'ru' ? 'Открыто' : 'Open Now');
  const closedText = t.business?.closed || (locale === 'hy' ? 'Փակ է' : locale === 'ru' ? 'Закрыто' : 'Closed');
  const registeredLabel = locale === 'hy' ? 'Ցանցում գրանցված' : locale === 'ru' ? 'В сети Treeo' : 'Registered';
  const nonPartnerShortLabel = locale === 'hy' ? 'Գործընկեր չէ' : locale === 'ru' ? 'Не партнер' : 'Non-partner';

  const formatDistanceLabel = (meters?: number) => {
    if (typeof meters !== 'number' || !isFinite(meters)) return '';
    if (meters < 1000) {
      return `${Math.round(meters)} ${locale === 'hy' ? 'մ' : locale === 'ru' ? 'м' : 'm'}`;
    }
    return `${(meters / 1000).toFixed(1)} ${locale === 'hy' ? 'կմ' : locale === 'ru' ? 'км' : 'km'}`;
  };

  const renderCategoryRow = (item: LeafletMarkerItem) => {
    const isExt = isExternalMarker(item);
    const showRegisteredBadge = !isExt && Boolean(item.slug);
    if (!item.category && !showRegisteredBadge && !isExt) return null;
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
        {item.category && <span className="category">{item.category}</span>}
        {showRegisteredBadge && (
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '3px',
              padding: '1px 6px',
              borderRadius: '9999px',
              background: 'rgba(16, 185, 129, 0.14)',
              border: '1px solid rgba(16, 185, 129, 0.35)',
              color: '#059669',
              fontSize: '10px',
              fontWeight: 700,
              lineHeight: 1.4,
            }}
          >
            ✓ {registeredLabel}
          </span>
        )}
        {isExt && (
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              padding: '1px 6px',
              borderRadius: '9999px',
              background: 'rgba(100, 116, 139, 0.14)',
              border: '1px solid rgba(100, 116, 139, 0.25)',
              color: '#64748b',
              fontSize: '10px',
              fontWeight: 600,
              lineHeight: 1.4,
            }}
          >
            {nonPartnerShortLabel}
          </span>
        )}
      </div>
    );
  };

  useEffect(() => {
    if (showNearbyRestaurants && userRadiusCircleRef.current) {
      const map = mapRef.current;
      if (isMapAlive(map)) {
        const bounds = userRadiusCircleRef.current.getBounds();
        const timer = setTimeout(() => {
          const currentMap = mapRef.current;
          if (isMapAlive(currentMap)) {
            currentMap.flyToBounds(bounds, { animate: true, duration: 0.5, padding: [20, 20] });
          }
        }, 150);
        return () => clearTimeout(timer);
      }
    }
  }, [showNearbyRestaurants]);


  const handleSliderScroll = () => {
    if (!cardsContainerRef.current) return;
    const container = cardsContainerRef.current;
    const scrollLeft = container.scrollLeft;
    const containerCenter = scrollLeft + container.clientWidth / 2;

    let minDistance = Infinity;
    let closestRest: LeafletMarkerItem | null = null;

    Array.from(container.children).forEach((child) => {
      const el = child as HTMLElement;
      const restId = el.dataset.restId;
      if (!restId) return;
      const childCenter = el.offsetLeft + el.clientWidth / 2;
      const dist = Math.abs(containerCenter - childCenter);
      if (dist < minDistance) {
        minDistance = dist;
        closestRest = nearbyRestaurants.find((r) => String(r.id) === restId) || null;
      }
    });

    if (closestRest && activeNearbyId !== (closestRest as LeafletMarkerItem).id) {
      setActiveNearbyId((closestRest as LeafletMarkerItem).id);
    }
  };

  return (
    <div
      className={`leaflet-map-outer-wrapper ${isFullscreen ? "fullscreen-mode" : ""} ${className}`}
      style={{ width: "100%", height: isFullscreen ? "100vh" : height, position: "relative" }}
    >
      <div
        ref={containerRef}
        style={{ width: "100%", height: "100%", position: "relative", zIndex: 1 }}
        className="leaflet-map-wrapper leaflet-container"
      />

      {fixedCenterMarker && (
        <div style={{
          position: "absolute",
          top: "50%",
          left: "50%",
          transform: "translate(-50%, -100%)",
          zIndex: 400,
          pointerEvents: "none",
          marginTop: "-18px" // half of icon height adjustment
        }}>
          <svg width="28" height="36" viewBox="0 0 28 36" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ filter: 'drop-shadow(0 3px 6px rgba(0,0,0,0.30))', display: 'block' }}>
            <path d="M14 0C6.268 0 0 6.268 0 14c0 9.5 14 22 14 22S28 23.5 28 14C28 6.268 21.732 0 14 0z" fill="#10b981"></path>
            <circle cx="14" cy="14" r="6.5" fill="white" fillOpacity="0.95"></circle>
            <rect x="10" y="10" width="8" height="8" rx="0.8" fill="#10b981"></rect>
            <rect x="12" y="14" width="2" height="4" fill="white"></rect>
            <rect x="11" y="11" width="2.2" height="2.2" fill="white" fillOpacity="0.75"></rect>
            <rect x="14.8" y="11" width="2.2" height="2.2" fill="white" fillOpacity="0.75"></rect>
          </svg>
        </div>
      )}

      {/* Single Hovered / Clicked Partner Card */}
      {activeMarkerData && activeMarkerData.name && !showNearbyRestaurants && (
        <div className="map-bottom-hover-card"
          onMouseEnter={() => {
            if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
          }}
          onMouseLeave={() => {
            if (!pinnedCompanyCardRef.current) {
              setInternalHoveredCompanyId(null);
            }
          }}>
          <div className="map-bottom-hover-card-inner">
            <div
              className="image-container"
              style={{ cursor: 'pointer' }}
              onClick={() => {
                if (!activeMarkerData.slug) return;
                const targetUrl = activeMarkerData.locationId
                  ? `/business/${activeMarkerData.slug}?branch=${encodeURIComponent(String(activeMarkerData.locationId))}`
                  : `/business/${activeMarkerData.slug}`;
                router.push(targetUrl);
              }}
            >
              {activeMarkerData.image ? (
                <img src={activeMarkerData.image} alt={activeMarkerData.name} />
              ) : (
                <div style={{ width: '100%', height: '100%', background: 'linear-gradient(135deg, #f0f0f0, #e0e0e0)' }} />
              )}
            </div>
            <div className="info-container">
              <div className="header-row">
                <strong
                  className="name"
                  style={{ cursor: 'pointer' }}
                  onClick={() => {
                    if (!activeMarkerData.slug) return;
                    const targetUrl = activeMarkerData.locationId
                      ? `/business/${activeMarkerData.slug}?branch=${encodeURIComponent(String(activeMarkerData.locationId))}`
                      : `/business/${activeMarkerData.slug}`;
                    router.push(targetUrl);
                  }}
                >
                  {activeMarkerData.name}
                </strong>
                <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
                  <MapSaveButton business={activeMarkerData} />
                  {isPinnedCard && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        pinnedCompanyCardRef.current = false;
                        setIsPinnedCard(false);
                        setInternalHoveredCompanyId(null);
                      }}
                      aria-label={locale === 'hy' ? 'Փակել' : locale === 'ru' ? 'Закрыть' : 'Close'}
                      style={{
                        width: '28px',
                        height: '28px',
                        borderRadius: '50%',
                        border: '1px solid var(--border-light, rgba(0,0,0,0.08))',
                        background: 'var(--bg-global, #f8f9fa)',
                        color: 'var(--text-secondary, #64748b)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                        marginTop: '-4px',
                        marginRight: '-4px',
                      }}
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>
              </div>
              {renderCategoryRow(activeMarkerData)}
              <div className="meta-row">
                {activeMarkerData.rating ? (
                  <span className="rating">
                    &#9733; {(Math.round(activeMarkerData.rating * 10) / 10).toFixed(1)}
                    {activeMarkerData.reviewCount && <span className="reviews">({activeMarkerData.reviewCount})</span>}
                  </span>
                ) : <span />}
                <span className={`status ${activeMarkerData.isOpen === false ? 'is-closed' : 'is-open'}`}>
                  {activeMarkerData.isOpen === false ? closedText : openText}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Nearby Radius Search Overlay Stack: Radius Panel sits strictly ABOVE Results Slider */}
      {showNearbyRestaurants && (
        <div
          style={{
            position: "absolute",
            bottom: "12px",
            left: "0",
            right: "0",
            zIndex: 1000,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "10px",
            pointerEvents: "none",
          }}
        >
          {/* Radius Selector */}
          {userLocation && (
            <div className="radius-selector-panel" style={{
              position: "relative",
              background: "var(--bg-secondary, white)",
              padding: isRadiusPanelExpanded ? "8px 18px 12px" : "4px 18px 8px",
              borderRadius: "16px",
              boxShadow: "0 10px 25px rgba(0,0,0,0.2)",
              display: "flex",
              flexDirection: "column",
              gap: isRadiusPanelExpanded ? "8px" : "0",
              width: "min(300px, calc(100% - 24px))",
              border: "1px solid var(--border-light, rgba(0,0,0,0.1))",
              pointerEvents: "auto",
              transition: "padding 0.3s ease, gap 0.3s ease",
              overflow: "hidden"
            }}>
              {/* Toggle Button / Handle */}
              <div
                style={{
                  display: "flex",
                  justifyContent: "center",
                  alignItems: "center",
                  cursor: "pointer",
                  padding: "4px 0",
                  width: "100%"
                }}
                onClick={() => setIsRadiusPanelExpanded(!isRadiusPanelExpanded)}
              >
                <ChevronDown size={20} style={{
                  transform: isRadiusPanelExpanded ? "rotate(0deg)" : "rotate(180deg)",
                  transition: "transform 0.3s ease",
                  color: "var(--text-secondary, #999)"
                }} />
              </div>

              <div style={{
                display: "grid",
                gridTemplateRows: isRadiusPanelExpanded ? "1fr" : "0fr",
                opacity: isRadiusPanelExpanded ? 1 : 0,
                transition: "all 0.3s ease"
              }}>
                <div style={{ overflow: "hidden", display: "flex", flexDirection: "column", gap: "8px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", width: "100%", fontSize: "14px", fontWeight: "700", color: "var(--text-primary, #111)" }}>
                      <span>{locale === 'hy' ? 'Որոնման շառավիղ' : locale === 'ru' ? 'Радиус поиска' : 'Search Radius'}</span>
                      <span style={{ color: "#10b981" }}>{searchRadius < 1000 ? `${searchRadius} մ` : `${(searchRadius / 1000).toFixed(1)} կմ`}</span>
                    </div>
                  </div>

                  <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
                    <input
                      type="range"
                      min="100"
                      max="10000"
                      step="100"
                      value={searchRadius}
                      onChange={(e) => {
                        const newRadius = Number(e.target.value);
                        setSearchRadius(newRadius);
                        setHasSearchedNearby(false); // Hide results when radius changes

                        const map = mapRef.current;
                        if (isMapAlive(map) && userLocation) {
                          pinnedCompanyCardRef.current = false;
                          setIsPinnedCard(false);
                          setInternalHoveredCompanyId(null);
                          blockFitBoundsRef.current = true;
                          const tempCircle = L.circle(userLocation, { radius: newRadius }).addTo(map);
                          map.fitBounds(tempCircle.getBounds(), { animate: false, padding: [20, 20] });
                          tempCircle.remove();
                          setTimeout(() => { blockFitBoundsRef.current = false; }, 100);
                        }
                      }}
                      style={{ flex: 1, accentColor: "#10b981", cursor: "pointer" }}
                      onMouseDown={(e) => e.stopPropagation()}
                      onTouchStart={(e) => e.stopPropagation()}
                    />
                    <button
                      onClick={async (e) => {
                        e.stopPropagation();
                        setIsSearchingNearby(true);
                        setHasSearchedNearby(false);
                        setSelectedExternalPlace(null);
                        try {
                          if (userLocation) {
                            await fetchHorecaPlaces(userLocation[0], userLocation[1], searchRadius, undefined, 10);
                          }
                        } finally {
                          setIsSearchingNearby(false);
                          setHasSearchedNearby(true);
                        }
                      }}
                      disabled={isSearchingNearby}
                      style={{
                        background: isSearchingNearby ? "#ccc" : "#10b981",
                        color: "white",
                        border: "none",
                        borderRadius: "50%",
                        width: "36px",
                        height: "36px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        cursor: isSearchingNearby ? "not-allowed" : "pointer",
                        boxShadow: "0 2px 8px rgba(16,185,129,0.3)",
                        flexShrink: 0
                      }}
                      title={locale === 'hy' ? 'Որոնել' : locale === 'ru' ? 'Поиск' : 'Search'}
                    >
                      <Search size={16} />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Empty state for nearby radius search */}
          {hasSearchedNearby && nearbyRestaurants.length === 0 && (
            <div
              style={{
                background: "var(--bg-secondary, #ffffff)",
                color: "var(--text-primary, #111827)",
                border: "1px solid var(--border-light, rgba(0,0,0,0.08))",
                borderRadius: "9999px",
                padding: "8px 16px",
                fontSize: "12px",
                fontWeight: 600,
                boxShadow: "0 8px 24px rgba(0,0,0,0.12)",
                whiteSpace: "nowrap",
                pointerEvents: "auto",
              }}
            >
              {locale === "hy"
                ? "Տվյալ շառավղով վայրեր չեն գտնվել"
                : locale === "ru"
                ? "В этом радиусе объектов не найдено"
                : "No places found in this radius"}
            </div>
          )}

          {/* Slider for nearby places (partners first, then non-partners) */}
          {hasSearchedNearby && nearbyRestaurants.length > 0 && (
            <div
              className="map-bottom-hover-card-slider slider-slide-up"
              ref={cardsContainerRef}
              onScroll={handleSliderScroll}
              onTouchStart={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
              onWheel={(e) => e.stopPropagation()}
            >
              {nearbyRestaurants.map((rest, index) => {
                const isFirst = index === 0;
                const isLast = index === nearbyRestaurants.length - 1;
                const isActive = activeNearbyId === rest.id || (activeNearbyId === null && index === 0);
                const isExt = isExternalMarker(rest);
                const isFirstExternal = isExt && index > 0 && !isExternalMarker(nearbyRestaurants[index - 1]);
                const distText = formatDistanceLabel((rest as any)._distance);
                return (
                  <React.Fragment key={rest.id}>
                    {isFirstExternal && (
                      <div
                        aria-hidden="true"
                        style={{
                          flex: "0 0 auto",
                          alignSelf: "center",
                          width: "2px",
                          height: "64px",
                          margin: "0 4px",
                          borderRadius: "9999px",
                          background: "linear-gradient(180deg, rgba(16,185,129,0.25) 0%, rgba(100,116,139,0.55) 50%, rgba(100,116,139,0.15) 100%)",
                          scrollSnapAlign: "none",
                        }}
                      />
                    )}
                    <div
                      data-rest-id={String(rest.id)}
                      className="map-bottom-hover-card"
                      style={{
                        marginLeft: isFirst ? "max(16px, calc(50% - 148px))" : undefined,
                        marginRight: isLast ? "max(16px, calc(50% - 148px))" : undefined,
                      }}
                    >
                    <div
                      className="map-bottom-hover-card-inner"
                      style={{
                        pointerEvents: "auto",
                        border: isActive ? `2px solid ${isExt ? "#64748b" : "#10b981"}` : "2px solid transparent",
                        opacity: isActive ? 1 : 0.65,
                        transform: isActive ? "scale(1)" : "scale(0.96)",
                        transition: "border-color 0.25s ease, opacity 0.25s ease, transform 0.25s ease",
                        cursor: "pointer"
                      }}
                      onClick={() => {
                        const map = mapRef.current;
                        if (isMapAlive(map)) map.flyTo([rest.lat, rest.lng], 16, { animate: true });
                        setActiveNearbyId(rest.id);
                        if (rest.slug && !isExt) {
                          const targetUrl = rest.locationId
                            ? `/business/${rest.slug}?branch=${encodeURIComponent(String(rest.locationId))}`
                            : `/business/${rest.slug}`;
                          router.push(targetUrl);
                        } else if (rest.externalPlace) {
                          setSelectedExternalPlace(rest.externalPlace);
                        } else {
                          const marker = markerRegistryRef.current.get(rest.id);
                          if (marker && rest.popupContent) marker.openPopup();
                        }
                      }}
                    >
                      <div className="image-container" style={{ cursor: 'pointer' }}>
                        {rest.image ? (
                          <img src={rest.image} alt={rest.name} />
                        ) : isExt ? (
                          <div style={{ width: '100%', height: '100%', background: 'linear-gradient(135deg, #f1f5f9, #e2e8f0)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b' }}>
                            <MapPin size={22} />
                          </div>
                        ) : (
                          <div style={{ width: '100%', height: '100%', background: 'linear-gradient(135deg, #f0f0f0, #e0e0e0)' }} />
                        )}
                      </div>
                      <div className="info-container">
                        <div className="header-row">
                          <strong className="name" style={{ cursor: 'pointer' }}>
                            {rest.name}
                          </strong>
                          {!isExt && <MapSaveButton business={rest} />}
                        </div>
                        {renderCategoryRow(rest)}
                        {isExt && (rest.externalPlace?.address || rest.addressDetails) && (
                          <div style={{ fontSize: '11px', color: 'var(--text-secondary, #64748b)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginTop: '2px' }}>
                            {rest.externalPlace?.address || rest.addressDetails}
                          </div>
                        )}
                        <div className="meta-row">
                          {!isExt && rest.rating ? (
                            <span className="rating">
                              &#9733; {(Math.round(rest.rating * 10) / 10).toFixed(1)}
                              {rest.reviewCount ? <span className="reviews">({rest.reviewCount})</span> : null}
                            </span>
                          ) : distText ? (
                            <span style={{ fontSize: '11px', fontWeight: 700, color: isExt ? '#64748b' : '#059669' }}>
                              {distText}
                            </span>
                          ) : <span />}
                          {isExt ? (
                            <span style={{ fontSize: '11px', fontWeight: 600, color: '#475569' }}>
                              {locale === 'hy' ? 'Կոնտակտներ →' : locale === 'ru' ? 'Контакты →' : 'Contacts →'}
                            </span>
                          ) : (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              {distText && rest.rating ? (
                                <span style={{ fontSize: '11px', fontWeight: 600, color: '#64748b' }}>{distText}</span>
                              ) : null}
                              <span className={`status ${rest.isOpen === false ? 'is-closed' : 'is-open'}`}>
                                {rest.isOpen === false ? closedText : openText}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                  </React.Fragment>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Map Pin Legend */}
      {shouldLoadHoreca && (
        <div
          style={{
            position: "absolute",
            top: "12px",
            right: "12px",
            zIndex: 999,
            background: "var(--bg-secondary, rgba(255,255,255,0.92))",
            color: "var(--text-primary, #111827)",
            border: "1px solid var(--border-light, rgba(0,0,0,0.08))",
            borderRadius: "9999px",
            padding: "5px 11px",
            fontSize: "11px",
            fontWeight: 600,
            display: "flex",
            alignItems: "center",
            gap: "10px",
            boxShadow: "0 4px 12px rgba(0,0,0,0.12)",
            backdropFilter: "blur(8px)",
            pointerEvents: "none",
          }}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: "5px", whiteSpace: "nowrap" }}>
            <span
              style={{
                width: "12px",
                height: "12px",
                borderRadius: "9999px",
                background: "#10b981",
                border: "1.5px solid #ffffff",
                boxShadow: "0 0 0 1px rgba(4,120,87,0.35)",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#ffffff",
                fontSize: "8px",
                fontWeight: 900,
                lineHeight: 1,
              }}
            >
              ✓
            </span>
            <span>{registeredLabel}</span>
          </span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: "5px", whiteSpace: "nowrap", color: "var(--text-secondary, #64748b)" }}>
            <span
              style={{
                width: "9px",
                height: "9px",
                borderRadius: "9999px",
                background: "#64748b",
                display: "inline-block",
              }}
            />
            <span>{locale === 'hy' ? 'Այլ վայրեր' : locale === 'ru' ? 'Другие места' : 'Other places'}</span>
          </span>
        </div>
      )}

      {/* Control Buttons */}
      <div className="leaflet-custom-action-controls" style={{
        position: "absolute", top: "70px", right: "10px", zIndex: 1000,
        display: "flex", flexDirection: "column", gap: "8px"
      }}>
        {!hideFullscreenControl && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsFullscreen((prev) => !prev);
            }}
            className="leaflet-bar hover:bg-[hsl(var(--accent))] transition-colors"
            style={{ background: 'hsl(var(--card))', width: '32px', height: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'hsl(var(--primary))', border: '1px solid hsl(var(--border))', borderRadius: '6px', boxShadow: '0 2px 4px rgba(0,0,0,0.1)' }}
            title={isFullscreen ? "Exit Fullscreen" : "Enter Fullscreen"}
          >
            {isFullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
          </button>
        )}

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (userLocation) {
              if (isMapAlive(mapRef.current)) {
                blockFitBoundsRef.current = true;
                mapRef.current.flyTo(userLocation, 17, { animate: true, duration: 2.5, easeLinearity: 0.1 });
                setTimeout(() => { blockFitBoundsRef.current = false; }, 2600);
              }
              return;
            }
            if (!navigator.geolocation) {
              alert(locale === 'hy' ? "Աշխարհագրական դիրքի որոշումը ապահովված չէ ձեր բրաուզերի կողմից" : "Geolocation is not supported by your browser");
              return;
            }
            navigator.geolocation.getCurrentPosition(
              (position) => {
                const { latitude, longitude } = position.coords;
                blockFitBoundsRef.current = true;
                setUserLocation([latitude, longitude]);
                const map = mapRef.current;
                if (isMapAlive(map)) {
                  map.flyTo([latitude, longitude], 17, { animate: true, duration: 2.5, easeLinearity: 0.1 });
                  setTimeout(() => {
                    blockFitBoundsRef.current = false;
                  }, 2600);
                }
              },
              () => {
                alert(locale === 'hy' ? "Չհաջողվեց ստանալ ձեր գտնվելու վայրը" : "Unable to retrieve your location");
              }
            );
          }}
          className="leaflet-bar hover:bg-[hsl(var(--accent))] transition-colors"
          style={{ background: 'hsl(var(--card))', width: '32px', height: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'hsl(var(--primary))', border: '1px solid hsl(var(--border))', borderRadius: '6px', boxShadow: '0 2px 4px rgba(0,0,0,0.1)' }}
          title={locale === 'hy' ? 'Գտնել ինձ' : locale === 'ru' ? 'Мое местоположение' : 'Locate Me'}
        >
          <Navigation size={18} />
        </button>

        {!hideRadarControl && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (!showNearbyRestaurants) {
                const enableNearby = (lat: number, lng: number) => {
                  pinnedCompanyCardRef.current = false;
                  setIsPinnedCard(false);
                  setInternalHoveredCompanyId(null);
                  blockFitBoundsRef.current = true;
                  setUserLocation([lat, lng]);
                  setShowNearbyRestaurants(true);
                  setHasSearchedNearby(false);
                  setSelectedExternalPlace(null);
                  fetchHorecaPlaces(lat, lng, searchRadius, undefined, 10);
                  const map = mapRef.current;
                  if (isMapAlive(map)) {
                    map.flyTo([lat, lng], 14, { animate: true, duration: 1.5, easeLinearity: 0.25 });
                    setTimeout(() => { blockFitBoundsRef.current = false; }, 1600);
                  }
                };

                if (userLocation) {
                  enableNearby(userLocation[0], userLocation[1]);
                } else {
                  if (!navigator.geolocation) {
                    alert(locale === 'hy' ? "Աշխարհագրական դիրքի որոշումը ապահովված չէ ձեր բրաուզերի կողմից" : "Geolocation is not supported by your browser");
                    return;
                  }
                  navigator.geolocation.getCurrentPosition(
                    (position) => {
                      enableNearby(position.coords.latitude, position.coords.longitude);
                    },
                    () => {
                      alert(locale === 'hy' ? "Չհաջողվեց ստանալ ձեր գտնվելու վայրը" : "Unable to retrieve your location");
                    }
                  );
                }
              } else {
                setShowNearbyRestaurants(false);
                setSelectedExternalPlace(null);
              }
            }}
            className="leaflet-bar hover:bg-[hsl(var(--accent))] transition-colors"
            style={{ background: showNearbyRestaurants ? 'hsl(var(--primary))' : 'hsl(var(--card))', width: '32px', height: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: showNearbyRestaurants ? 'white' : 'hsl(var(--primary))', border: '1px solid hsl(var(--border))', borderRadius: '6px', boxShadow: '0 2px 4px rgba(0,0,0,0.1)' }}
            title={locale === 'hy' ? 'Վայրեր իմ կողքին' : locale === 'ru' ? 'Заведения рядом' : 'Places Near Me'}
          >
            {showNearbyRestaurants ? <X size={18} /> : <Radar size={18} />}
          </button>
        )}
      </div>

      {/* Floating Contact Window for Clicked Non-Partner (ExternalPlace) Marker */}
      {selectedExternalPlace && !readonly && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute bottom-20 md:bottom-3 left-3 right-3 sm:right-auto sm:w-[360px] z-[1200] rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))]/95 backdrop-blur-xl shadow-2xl p-4 text-[hsl(var(--foreground))] animate-fade-in"
          role="dialog"
          aria-label={selectedExternalPlace.name}
        >
          <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-[hsl(var(--border))]">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap mb-1">
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-500/15 text-slate-600 dark:text-slate-300">
                  {locale === "hy"
                    ? "Տեղեկատվական • Գործընկեր չէ"
                    : locale === "ru"
                    ? "Инфо • Не партнер"
                    : "Directory Info • Non-partner"}
                </span>
                {selectedExternalPlace.subCategory && (
                  <span className="text-[10px] font-semibold text-[hsl(var(--muted-foreground))]">
                    ● {selectedExternalPlace.subCategory}
                  </span>
                )}
              </div>
              <h4 className="text-sm sm:text-base font-extrabold leading-snug break-words">
                {selectedExternalPlace.name}
              </h4>
              {selectedExternalPlace.cuisine && (
                <p className="text-[11px] text-[hsl(var(--muted-foreground))] mt-0.5 capitalize">
                  {selectedExternalPlace.cuisine}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setSelectedExternalPlace(null)}
              aria-label={locale === "hy" ? "Փակել" : locale === "ru" ? "Закрыть" : "Close"}
              className="p-1.5 rounded-lg hover:bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))] transition-colors shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="mt-3 space-y-2 text-xs max-h-[190px] md:max-h-[240px] overflow-y-auto pr-1">
            {(selectedExternalPlace.address || selectedExternalPlace.city) && (
              <div className="flex items-start gap-2">
                <MapPin className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" />
                <span className="text-[hsl(var(--foreground))]">
                  {selectedExternalPlace.address || selectedExternalPlace.city}
                </span>
              </div>
            )}

            <div className="flex items-center gap-2">
              <Phone className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              {selectedExternalPlace.phone ? (
                <a
                  href={`tel:${selectedExternalPlace.phone.replace(/\s+/g, "")}`}
                  className="font-semibold text-emerald-600 dark:text-emerald-400 hover:underline font-mono"
                >
                  {selectedExternalPlace.phone}
                </a>
              ) : (
                <span className="text-[hsl(var(--muted-foreground))]">
                  {locale === "hy" ? "Հեռախոսահամարը նշված չէ" : locale === "ru" ? "Телефон не указан" : "Phone not listed"}
                </span>
              )}
            </div>

            {selectedExternalPlace.openingHours && (
              <div className="flex items-start gap-2">
                <Clock className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                <span>{selectedExternalPlace.openingHours}</span>
              </div>
            )}

            {selectedExternalPlace.website && (
              <div className="flex items-center gap-2">
                <Globe className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                <a
                  href={selectedExternalPlace.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sky-600 dark:text-sky-400 hover:underline truncate inline-flex items-center gap-1"
                >
                  <span className="truncate">{selectedExternalPlace.website.replace(/^https?:\/\//, "")}</span>
                  <ExternalLink className="w-3 h-3 shrink-0" />
                </a>
              </div>
            )}

            {selectedExternalPlace.email && (
              <div className="flex items-center gap-2">
                <Mail className="w-3.5 h-3.5 text-violet-500 shrink-0" />
                <a
                  href={`mailto:${selectedExternalPlace.email}`}
                  className="text-violet-600 dark:text-violet-400 hover:underline truncate"
                >
                  {selectedExternalPlace.email}
                </a>
              </div>
            )}

            {selectedExternalPlace.socials && selectedExternalPlace.socials.length > 0 && (
              <div className="pt-1 flex flex-wrap gap-1.5">
                {selectedExternalPlace.socials.map((soc, idx) => (
                  <a
                    key={`${soc.platform}-${idx}`}
                    href={soc.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--muted))]/40 hover:bg-[hsl(var(--muted))] text-[11px] font-semibold transition-colors"
                  >
                    <span className="capitalize">{soc.platform}:</span>
                    <span className="text-[hsl(var(--muted-foreground))] truncate max-w-[130px]">{soc.label}</span>
                  </a>
                ))}
              </div>
            )}
          </div>

          <div className="mt-3 pt-2.5 border-t border-[hsl(var(--border))] flex items-center gap-1.5 flex-wrap">
            <a
              href={`https://www.google.com/maps/dir/?api=1&destination=${selectedExternalPlace.lat},${selectedExternalPlace.lng}`}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-white text-[11px] font-bold transition-colors inline-flex items-center gap-1"
            >
              <Navigation className="w-3 h-3" />
              Google Maps
            </a>
            <a
              href={`https://yandex.com/maps/?rtext=~${selectedExternalPlace.lat},${selectedExternalPlace.lng}`}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-lg border border-[hsl(var(--border))] hover:bg-[hsl(var(--muted))] text-[11px] font-bold transition-colors"
            >
              Yandex
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
