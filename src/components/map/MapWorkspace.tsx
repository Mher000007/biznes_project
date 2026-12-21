"use client";
import React, { memo, useMemo } from "react";
import LeafletMap, { LeafletMarkerItem } from "@/components/map/LeafletMap";
import { useI18n } from "@/i18n";

// Strict Location Interface
export interface LocationItem {
  id: string | number;
  companyId?: string | number;
  locationId?: string;
  lat: number;
  lng: number;
  name: string;
  addressDetails?: string;
  category?: string;
  slug?: string;
  rating?: number;
  reviewCount?: number;
  plan?: string;
  isPromoted?: boolean;
  hasNearbySliderPromo?: boolean;
  nearbySliderBoost?: {
    active?: boolean;
    expiresAt?: string;
    order?: number;
    isPinned?: boolean;
    pinnedPosition?: number;
    badgeLabel?: string;
  };
  adTier?: string;
  dimmed?: boolean;
  isOpen?: boolean;
  image?: string;
}

// Map Component Props
export interface MapWorkspaceProps {
  locations: LocationItem[];
  hoveredLocationId?: string | number | null;
  onMapClick?: () => void;
  defaultCenter?: [number, number];
  fitAllBounds?: boolean;
  showHorecaPlaces?: boolean;
}

function MapWorkspace({
  locations,
  hoveredLocationId,
  onMapClick,
  defaultCenter,
  fitAllBounds = true,
  showHorecaPlaces = true,
}: MapWorkspaceProps) {
  const { locale, t } = useI18n();

  const centerLat =
    fitAllBounds && locations.length > 0
      ? locations[0].lat
      : (defaultCenter?.[0] ?? (locations.length > 0 ? locations[0].lat : 40.1811));
  const centerLng =
    fitAllBounds && locations.length > 0
      ? locations[0].lng
      : (defaultCenter?.[1] ?? (locations.length > 0 ? locations[0].lng : 44.5136));

  // Stable tuple identity so re-renders with identical coordinates don't cascade into LeafletMap
  const center: [number, number] = useMemo(
    () => [centerLat, centerLng],
    [centerLat, centerLng]
  );

  // Convert locations data to LeafletMap compatible markers
  const markers: LeafletMarkerItem[] = useMemo(() => {
    const openText = t.business?.openNow || (locale === 'hy' ? 'Բաց է' : locale === 'ru' ? 'Открыто' : 'Open Now');
    const closedText = t.business?.closed || (locale === 'hy' ? 'Փակ է' : locale === 'ru' ? 'Закрыто' : 'Closed');

    return locations.map((loc) => {
      const statusHtml = loc.isOpen === false
        ? `<span class="popup-status is-closed">● ${closedText}</span>`
        : `<span class="popup-status is-open">● ${openText}</span>`;

      const promotedText = locale === 'hy' ? '★ Առաջարկվում է' : locale === 'ru' ? '★ Рекомендуем' : '★ Recommended';
      const popupContent = `
        <div class="popup-content">
          ${loc.isPromoted ? `<span style="display:inline-block;margin-bottom:4px;padding:2px 8px;border-radius:999px;background:linear-gradient(90deg,#f59e0b,#ea580c);color:#fff;font-size:10px;font-weight:800;">${promotedText}</span>` : ""}
          <h4 class="popup-content__title">${loc.name}</h4>
          ${loc.category ? `<p class="popup-content__category">${loc.category}</p>` : ""}
          ${loc.addressDetails ? `<p class="popup-content__address">${loc.addressDetails}</p>` : ""}
          ${statusHtml}
        </div>
      `;

      return {
        id: loc.id,
        companyId: loc.companyId,
        locationId: loc.locationId,
        lat: loc.lat,
        lng: loc.lng,
        popupContent,
        slug: loc.slug,
        name: loc.name,
        category: loc.category,
        rating: loc.rating,
        reviewCount: loc.reviewCount,
        plan: loc.plan,
        isPromoted: Boolean(loc.isPromoted),
        hasNearbySliderPromo: Boolean(loc.hasNearbySliderPromo),
        nearbySliderBoost: loc.nearbySliderBoost,
        adTier: loc.adTier,
        dimmed: Boolean(loc.dimmed),
        isOpen: loc.isOpen,
        image: loc.image,
      };
    });
  }, [locations, locale, t]);

  const tileLayerUrl = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";

  return (
    <div className="map-viewport-wrapper">
      <LeafletMap
        center={center}
        zoom={locations.length === 1 && fitAllBounds ? 15 : 13}
        markers={markers}
        height="100%"
        scrollWheelZoom={true}
        zoomControl={true}
        tileLayerUrl={tileLayerUrl}
        tileLayerAttribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
        fitAllBounds={fitAllBounds}
        showHorecaPlaces={showHorecaPlaces}
        hoveredLocationId={hoveredLocationId}
        onMapClick={onMapClick}
      />
    </div>
  );
}

export default memo(MapWorkspace);

