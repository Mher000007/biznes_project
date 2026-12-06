"use client";
import React, { useMemo } from "react";
import MapWorkspace, { LocationItem } from "@/components/map/MapWorkspace";
import { getOpenStatus } from "@/components/discover/BusinessCard";
import { useI18n } from "@/i18n";

interface DiscoverMapProps {
  businesses: any[];
  hoveredBusinessId: string | null;
  onMapClick?: () => void;
  selectedCity?: string;
  selectedCategory?: string;
  hasSearchFilter?: boolean;
}

// City coordinates mapping for fallback resolution in Armenia
const CITY_COORDINATES: Record<string, [number, number]> = {
  yerevan: [40.1811, 44.5136],
  "երևան": [40.1811, 44.5136],
  gyumri: [40.7829, 43.8465],
  "գյումրի": [40.7829, 43.8465],
  vanadzor: [40.8090, 44.4920],
  "վանաձոր": [40.8090, 44.4920],
  dilijan: [40.7406, 44.8625],
  "դիլիջան": [40.7406, 44.8625],
  sevan: [40.5562, 44.9542],
  "սևան": [40.5562, 44.9542],
  tsaghkadzor: [40.5333, 44.7167],
  "ծաղկաձոր": [40.5333, 44.7167],
  abovyan: [40.2725, 44.6272],
  "աբովյան": [40.2725, 44.6272],
  hrazdan: [40.5000, 44.7500],
  "հրազդան": [40.5000, 44.7500],
  echmiadzin: [40.1650, 44.2930],
  "էջմիածին": [40.1650, 44.2930],
  vagharshapat: [40.1650, 44.2930],
  "վաղարշապատ": [40.1650, 44.2930],
  goris: [39.5130, 46.3380],
  "գորիս": [39.5130, 46.3380],
  kapan: [39.2076, 46.4058],
  "կապան": [39.2076, 46.4058],
  jermuk: [39.8433, 45.6725],
  "ջերմուկ": [39.8433, 45.6725],
  alaverdi: [41.0950, 44.6540],
  "ալավերդի": [41.0950, 44.6540],
  artashat: [39.9534, 44.5464],
  "արտաշատ": [39.9534, 44.5464],
};

export default function DiscoverMap({
  businesses,
  hoveredBusinessId,
  onMapClick,
  selectedCity,
  selectedCategory,
  hasSearchFilter = false,
}: DiscoverMapProps) {
  const { t } = useI18n();

  // Registry to track duplicates and apply small offsets (jitter) to prevent overlap
  const coordinateRegistry: Record<string, number> = {};

  // Map businesses to strict LocationItem structure with coordinates correction
  const locations: LocationItem[] = useMemo(() => {
    return (businesses || []).flatMap((biz) => {
      const allLocations: LocationItem[] = [];
      const openStatus = getOpenStatus(biz.operatingHours || biz.metadata?.operatingHours, t);
      const isOpen = openStatus.isOpen;

      const getJitteredCoords = (rawLat: any, rawLng: any, city: string) => {
        let lat = parseFloat(rawLat as string);
        let lng = parseFloat(rawLng as string);
        const cityLower = (city || "").toLowerCase().trim();

        if (!isFinite(lat) || !isFinite(lng)) {
          lat = 40.1792;
          lng = 44.5152;
        }

        const isDefaultCoords = (Math.abs(lat - 40.1872) < 0.0001 && Math.abs(lng - 44.5152) < 0.0001);

        if (isDefaultCoords && cityLower && CITY_COORDINATES[cityLower]) {
          const cityCoords = CITY_COORDINATES[cityLower];
          lat = cityCoords[0];
          lng = cityCoords[1];
        } else if (isDefaultCoords) {
          lat = 40.1792;
          lng = 44.5152;
        }

        const coordKey = `${lat.toFixed(5)},${lng.toFixed(5)}`;
        if (coordinateRegistry[coordKey] !== undefined) {
          coordinateRegistry[coordKey] += 1;
          const count = coordinateRegistry[coordKey];
          const angle = count * 0.8;
          const radius = 0.00015 * count;
          lat += Math.cos(angle) * radius;
          lng += Math.sin(angle) * radius;
        } else {
          coordinateRegistry[coordKey] = 0;
        }

        // Final safety check
        if (!isFinite(lat) || !isFinite(lng)) {
          lat = 40.1792;
          lng = 44.5152;
        }

        return { lat, lng };
      };

      // 1. Find primary location
      const activeLocations = Array.isArray(biz.locations)
        ? biz.locations.filter((loc: any) => loc.active !== false)
        : [];
      const primaryBranch = activeLocations.find((loc: any) => loc.isPrimary) || activeLocations[0];
      let pLat, pLng, pAddress, pCity;

      if (primaryBranch) {
        pLat = primaryBranch.coordinates?.latitude;
        pLng = primaryBranch.coordinates?.longitude;
        pAddress = primaryBranch.address;
        pCity = primaryBranch.city;
      } else {
        pLat = biz.latitude || biz.coordinates?.latitude;
        pLng = biz.longitude || biz.coordinates?.longitude;
        pAddress = biz.address;
        pCity = biz.city;
      }

      const primaryOpenStatus =
        primaryBranch?.operatingHours && primaryBranch.operatingHours.length > 0
          ? getOpenStatus(primaryBranch.operatingHours, t)
          : openStatus;
      const primaryIsOpen = primaryOpenStatus.isOpen;
      const primaryCoords = getJitteredCoords(pLat, pLng, pCity || biz.city);

      const getSafeLogo = (raw: any) => {
        if (!raw || typeof raw !== "string") return "";
        if (raw.startsWith("data:") && raw.length > 500000) return "";
        return raw;
      };
      const rawPrimaryImg =
        primaryBranch?.coverImage ||
        (Array.isArray(primaryBranch?.images) && primaryBranch.images[0]) ||
        biz.logoUrl ||
        biz.logo ||
        (Array.isArray(biz.images) && biz.images[0]) ||
        biz.coverImageUrl ||
        biz.coverUrl ||
        biz.image ||
        biz.avatar ||
        "";
      const logo = getSafeLogo(rawPrimaryImg);

      allLocations.push({
        id: biz.id || biz._id,
        companyId: biz.id || biz._id,
        locationId: primaryBranch?._id ? String(primaryBranch._id) : undefined,
        lat: primaryCoords.lat,
        lng: primaryCoords.lng,
        name: biz.name,
        addressDetails: pAddress ? `${pAddress}, ${pCity || biz.city}` : (pCity || biz.city),
        category: biz.category?.name,
        slug: biz.slug,
        rating:
          primaryBranch && typeof primaryBranch.rating === "number" && primaryBranch.reviewCount > 0
            ? primaryBranch.rating
            : biz.ratingAvg || biz.rating || 0,
        reviewCount:
          primaryBranch && typeof primaryBranch.reviewCount === "number" && primaryBranch.reviewCount > 0
            ? primaryBranch.reviewCount
            : biz.reviewCount || 0,
        plan: biz.plan || biz.subscriptionPlan,
        isPromoted: Boolean(biz.isPromoted),
        adTier: biz.adTier || "none",
        isOpen: primaryIsOpen,
        image: logo,
      });

      // 2. Add all other active non-primary branches with their own ratings, hours, and photos
      if (activeLocations.length > 0) {
        activeLocations.forEach((branch: any) => {
          if (primaryBranch && String(branch._id) === String(primaryBranch._id)) return;

          const branchCoords = getJitteredCoords(branch.coordinates?.latitude, branch.coordinates?.longitude, branch.city);
          const branchOpenStatus =
            branch.operatingHours && branch.operatingHours.length > 0
              ? getOpenStatus(branch.operatingHours, t)
              : openStatus;
          const branchImg = getSafeLogo(
            branch.coverImage || (Array.isArray(branch.images) && branch.images[0]) || rawPrimaryImg
          );

          allLocations.push({
            id: branch._id,
            companyId: biz.id || biz._id,
            locationId: String(branch._id),
            lat: branchCoords.lat,
            lng: branchCoords.lng,
            name: `${biz.name} - ${branch.name}`,
            addressDetails: `${branch.address}, ${branch.city}`,
            category: biz.category?.name,
            slug: biz.slug,
            rating:
              typeof branch.rating === "number" && branch.reviewCount > 0
                ? branch.rating
                : biz.ratingAvg || biz.rating || 0,
            reviewCount:
              typeof branch.reviewCount === "number" && branch.reviewCount > 0
                ? branch.reviewCount
                : biz.reviewCount || 0,
            plan: biz.plan || biz.subscriptionPlan,
            isPromoted: Boolean(biz.isPromoted),
            adTier: biz.adTier || "none",
            isOpen: branchOpenStatus.isOpen,
            image: branchImg,
          });
        });
      }

      return allLocations;
    });
  }, [businesses]);

  const defaultCenter: [number, number] = useMemo(() => {
    if (selectedCity) {
      const key = selectedCity.toLowerCase().trim();
      if (CITY_COORDINATES[key]) return CITY_COORDINATES[key];
      for (const [k, coords] of Object.entries(CITY_COORDINATES)) {
        if (key.includes(k) || k.includes(key)) return coords;
      }
    }
    return [40.1811, 44.5136];
  }, [selectedCity]);

  const showHorecaPlaces = !selectedCategory || selectedCategory.toLowerCase() === "horeca";

  return (
    <MapWorkspace
      locations={locations}
      hoveredLocationId={hoveredBusinessId}
      onMapClick={onMapClick}
      defaultCenter={defaultCenter}
      fitAllBounds={Boolean(hasSearchFilter && locations.length > 0)}
      showHorecaPlaces={showHorecaPlaces}
    />
  );
}

