import { NextResponse } from 'next/server';
import { GOOGLE_MAPS_API_KEY } from '@/lib/maps';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const lat = searchParams.get('lat');
  const lon = searchParams.get('lon');
  const q = searchParams.get('q');
  const lang = request.headers.get('accept-language') || 'en';
  const langCode = lang.toLowerCase().startsWith('hy') ? 'hy' : lang.toLowerCase().startsWith('ru') ? 'ru' : 'en';

  try {
    // ── 1. Search Query: Try Google Places API (New) ──
    if (q) {
      try {
        const googleRes = await fetch('https://places.googleapis.com/v1/places:searchText', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': GOOGLE_MAPS_API_KEY,
            'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.location,places.rating,places.userRatingCount,places.primaryType'
          },
          body: JSON.stringify({
            textQuery: q,
            languageCode: langCode,
            locationBias: {
              circle: {
                center: { latitude: 40.1872, longitude: 44.5152 },
                radius: 50000.0
              }
            }
          })
        });

        if (googleRes.ok) {
          const googleData = await googleRes.json();
          if (Array.isArray(googleData.places) && googleData.places.length > 0) {
            const mapped = googleData.places.map((p: any) => ({
              place_id: p.id,
              display_name: p.displayName?.text
                ? `${p.displayName.text}, ${p.formattedAddress || ''}`
                : p.formattedAddress || '',
              name: p.displayName?.text || '',
              lat: String(p.location?.latitude ?? ''),
              lon: String(p.location?.longitude ?? ''),
              rating: p.rating,
              userRatingCount: p.userRatingCount,
              primaryType: p.primaryType,
              address: {
                road: p.formattedAddress || '',
                city: 'Yerevan'
              }
            }));
            return NextResponse.json(mapped);
          }
        }
      } catch (err) {
        console.warn('Google Places search failed, falling back to Nominatim', err);
      }

      // Nominatim Fallback
      const nomUrl = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(q)}&countrycodes=am&limit=5&addressdetails=1`;
      const res = await fetch(nomUrl, {
        headers: {
          'Accept-Language': lang,
          'User-Agent': 'BiznesApp/1.0 (admin@biznes.am)'
        }
      });
      if (res.ok) {
        return NextResponse.json(await res.json());
      }
    }

    // ── 2. Reverse Geocoding: Try Google Places API (New) ──
    if (lat && lon) {
      try {
        const googleRes = await fetch('https://places.googleapis.com/v1/places:searchNearby', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': GOOGLE_MAPS_API_KEY,
            'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.location'
          },
          body: JSON.stringify({
            locationRestriction: {
              circle: {
                center: { latitude: Number(lat), longitude: Number(lon) },
                radius: 60.0
              }
            },
            languageCode: langCode,
            maxResultCount: 5
          })
        });

        if (googleRes.ok) {
          const googleData = await googleRes.json();
          if (Array.isArray(googleData.places) && googleData.places.length > 0) {
            const p = googleData.places[0];
            return NextResponse.json({
              place_id: p.id,
              display_name: p.formattedAddress || p.displayName?.text || `${lat}, ${lon}`,
              name: p.displayName?.text || '',
              lat: String(p.location?.latitude ?? lat),
              lon: String(p.location?.longitude ?? lon),
              address: {
                road: p.formattedAddress || '',
                city: 'Yerevan'
              }
            });
          }
        }
      } catch (err) {
        console.warn('Google Places reverse search failed, falling back to Nominatim', err);
      }

      // Nominatim Fallback
      const nomUrl = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&zoom=18&addressdetails=1`;
      const res = await fetch(nomUrl, {
        headers: {
          'Accept-Language': lang,
          'User-Agent': 'BiznesApp/1.0 (admin@biznes.am)'
        }
      });
      if (res.ok) {
        return NextResponse.json(await res.json());
      }
    }

    return NextResponse.json({ error: 'Missing parameters' }, { status: 400 });
  } catch (error) {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
