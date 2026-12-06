import { NextRequest, NextResponse } from 'next/server';
import seededPlaces from '@/data/horeca-places.json';

interface NormalizedSeedPlace {
  id: string;
  name: string;
  lat: number;
  lng: number;
  address: string;
  city: string;
  subCategory: string;
  rating: number | null;
  reviewCount: number;
  isOpen: boolean;
}

function getBackendBaseUrl(): string {
  const raw =
    process.env.BACKEND_INTERNAL_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    'http://127.0.0.1:5001/api';
  const cleaned = raw.replace(/\/+$/, '');
  return cleaned.endsWith('/api') ? cleaned : `${cleaned}/api`;
}

function getDistanceMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function isExcludedLodgingPlace(raw: any): boolean {
  const cat = String(raw?.category || '').trim().toLowerCase();
  const sub = String(raw?.subCategory || raw?.subCategoryLabel || raw?.primaryType || raw?._group || '')
    .trim()
    .toLowerCase();
  const blocked = new Set(['hotel', 'guest_house', 'guest house', 'hostel', 'resort', 'motel', 'lodging', 'chalet']);
  return blocked.has(cat) || blocked.has(sub) || sub.includes('hotel') || sub.includes('guest_house') || sub.includes('guest house');
}

function normalizeSeedItem(raw: any): NormalizedSeedPlace | null {
  if (isExcludedLodgingPlace(raw)) return null;
  const name = String(raw?.displayName?.text || raw?.name || '').trim();
  const lat = Number(raw?.location?.latitude ?? raw?.lat);
  const lng = Number(raw?.location?.longitude ?? raw?.lng);
  const id = String(raw?.id || '').trim();
  if (!id || !name || !Number.isFinite(lat) || !Number.isFinite(lng)) {
    return null;
  }
  return {
    id,
    name,
    lat,
    lng,
    address: String(raw?.formattedAddress || raw?.address || '').trim(),
    city: String(raw?.city || 'Yerevan').trim(),
    subCategory: String(raw?.primaryType || raw?._group || raw?.subCategory || 'Restaurant').replace(/_/g, ' '),
    rating: typeof raw?.rating === 'number' ? raw.rating : null,
    reviewCount: typeof raw?.userRatingCount === 'number' ? raw.userRatingCount : typeof raw?.reviewCount === 'number' ? raw.reviewCount : 0,
    isOpen:
      typeof raw?.currentOpeningHours?.openNow === 'boolean'
        ? raw.currentOpeningHours.openNow
        : typeof raw?.isOpen === 'boolean'
        ? raw.isOpen
        : true,
  };
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const minLatStr = searchParams.get('minLat');
  const maxLatStr = searchParams.get('maxLat');
  const minLngStr = searchParams.get('minLng');
  const maxLngStr = searchParams.get('maxLng');
  const latStr = searchParams.get('lat');
  const lngStr = searchParams.get('lng');
  const radiusStr = searchParams.get('radius');
  const zoomStr = searchParams.get('zoom');
  const categoryStr = searchParams.get('category');
  const searchStr = searchParams.get('search');

  // 1. Primary source: Backend MongoDB ExternalPlace collection (All-Armenia HoReCa)
  try {
    const query = new URLSearchParams();
    if (minLatStr && maxLatStr && minLngStr && minLngStr !== null && maxLngStr) {
      query.set('minLat', minLatStr);
      query.set('maxLat', maxLatStr);
      query.set('minLng', minLngStr);
      query.set('maxLng', maxLngStr);
    }
    if (latStr) query.set('lat', latStr);
    if (lngStr) query.set('lng', lngStr);
    if (radiusStr) query.set('radius', radiusStr);
    if (zoomStr) query.set('zoom', zoomStr);
    if (categoryStr) query.set('category', categoryStr);
    if (searchStr) query.set('search', searchStr);

    const backendUrl = `${getBackendBaseUrl()}/locations/horeca?${query.toString()}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(backendUrl, {
      cache: 'no-store',
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (res.ok) {
      const data = await res.json();
      if (data?.success && Array.isArray(data.places)) {
        const cleanPlaces = data.places.filter((p: any) => !isExcludedLodgingPlace(p));
        return NextResponse.json({ places: cleanPlaces, source: 'database' });
      }
    }
  } catch (err) {
    console.warn('[api/places/horeca] Falling back to seeded JSON dataset:', err);
  }

  // 2. Fallback: Local seeded JSON dataset if backend DB is unreachable
  const allSeeded = (seededPlaces as any[])
    .map(normalizeSeedItem)
    .filter((p): p is NormalizedSeedPlace => Boolean(p));

  const minLat = minLatStr ? parseFloat(minLatStr) : NaN;
  const maxLat = maxLatStr ? parseFloat(maxLatStr) : NaN;
  const minLng = minLngStr ? parseFloat(minLngStr) : NaN;
  const maxLng = maxLngStr ? parseFloat(maxLngStr) : NaN;

  let filtered: NormalizedSeedPlace[] = [];
  if (Number.isFinite(minLat) && Number.isFinite(maxLat) && Number.isFinite(minLng) && Number.isFinite(maxLng)) {
    filtered = allSeeded.filter(
      (p) => p.lat >= minLat && p.lat <= maxLat && p.lng >= minLng && p.lng <= maxLng
    );
  } else {
    const lat = parseFloat(latStr || '40.1811');
    const lng = parseFloat(lngStr || '44.5136');
    const radius = Math.min(25000, Math.max(1000, parseFloat(radiusStr || '5000')));
    filtered = allSeeded.filter((p) => getDistanceMeters(lat, lng, p.lat, p.lng) <= radius);
  }

  return NextResponse.json({
    places: filtered.slice(0, 350),
    source: 'seed_fallback',
  });
}
