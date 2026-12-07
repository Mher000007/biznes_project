import { ARMENIA_LOCATIONS } from "@/data/locations";
import { transliterateArmenian } from "@/lib/transliterate";

/**
 * Location matching & resolution utilities for Discover filters and maps.
 * Connects canonical Armenian location keys stored by LocationSelect with
 * bilingual/transliterated business fields (hy/en/ru), Marz -> Community -> District/Village
 * hierarchy, and multi-branch business locations.
 */

const EXTRA_SPELLING_ALIASES: Record<string, string[]> = {
  "երևան": ["yerevan", "erevan", "ереван"],
  "վաղարշապատ": ["vagharshapat", "echmiadzin", "ejmiatsin", "etchmiadzin", "эчмиадзин", "вагаршапат", "էջմիածին"],
  "էջմիածին": ["vagharshapat", "echmiadzin", "ejmiatsin", "etchmiadzin", "эчмиадзин", "вагаршапат", "վաղարշապատ"],
  "գյումրի": ["gyumri", "kumayri", "гюмри"],
  "հրազդան": ["hrazdan", "razdan", "раздан"],
  "ջրվեժ": ["jrvezh", "jrvej", "джрвеж"],
  "նորք-մարաշ": ["nork marash", "norq marash", "nork-marash", "norq-marash"],
  "նոր նորք": ["nor nork", "nor norq", "nor-nork"],
  "քանաքեռ-զեյթուն": ["kanaker zeytun", "qanaqer zeytun", "kanaker-zeytun"],
  "շենգավիթ": ["shengavit", "shengavit district"],
  "կենտրոն": ["kentron", "qentron", "center"],
  "ավան": ["avan"],
  "վայոց ձոր": ["vayots dzor", "vayoc dzor", "вайоц дзор"],
};

const STREET_INDICATOR_RE = /\b(street|st\.?|avenue|ave\.?|blvd\.?|boulevard|road|rd\.?|highway|lane)\b|փողոց|փող\.?|պողոտա|պող\.?|նրբանցք|ուղի|улица|ул\.?|проспект|пр\.?/i;

function normalizeToken(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[\u2010-\u2015]/g, "-")
    .replace(/\s+/g, " ");
}

function normalizePhoneticLatin(raw: string): string {
  return normalizeToken(raw)
    .replace(/-/g, " ")
    .replace(/q/g, "k")
    .replace(/zh/g, "j")
    .replace(/dzh/g, "j")
    .replace(/tch/g, "ch")
    .replace(/\s+/g, " ")
    .trim();
}

function pushTokenVariants(target: Set<string>, raw: string): void {
  const trimmed = raw.trim();
  if (!trimmed) return;

  const forms = new Set<string>([
    trimmed,
    transliterateArmenian(trimmed, "en"),
    transliterateArmenian(trimmed, "ru"),
  ]);

  const lowerHy = normalizeToken(trimmed);
  for (const extra of EXTRA_SPELLING_ALIASES[lowerHy] || []) {
    forms.add(extra);
  }

  for (const form of forms) {
    const clean = normalizeToken(form);
    if (!clean) continue;
    target.add(clean);
    target.add(clean.replace(/-/g, " "));
    const phonetic = normalizePhoneticLatin(clean);
    if (phonetic) target.add(phonetic);
  }
}

/**
 * Extracts sub-location parts for compound region/community labels (e.g.
 * "Հրազդան / Ծաղկաձոր" -> ["Հրազդան", "Ծաղկաձոր"],
 * "Ախուրյան (Գյումրիի տարածաշրջան)" -> ["Ախուրյան", "Գյումրի"],
 * "Վաղարշապատ (Էջմիածին)" -> ["Վաղարշապատ", "Էջմիածին"]).
 * Preserves "(գյուղ)" and "(Marz/Community)" disambiguators on villages!
 */
function extractCommunityAliases(commName: string): string[] {
  const parts = new Set<string>([commName]);
  if (commName.includes(" / ")) {
    for (const seg of commName.split(" / ")) {
      if (seg.trim()) parts.add(seg.trim());
    }
  }
  const parenMatch = commName.match(/^(.*?)\s*\((.*?)\)$/);
  if (parenMatch) {
    const main = parenMatch[1].trim();
    const inner = parenMatch[2].trim();
    if (main) parts.add(main);
    if (inner === "Գյումրիի տարածաշրջան") {
      parts.add("Գյումրի");
    } else if (inner && inner !== "տարածաշրջան" && inner !== "գյուղ") {
      parts.add(inner);
    }
  }
  return Array.from(parts);
}

interface FilterMatchSpec {
  /** Allowed exact/variant city/location tokens */
  cityTokens: Set<string>;
  /** Yerevan district bare tokens allowed in address when business is in Yerevan */
  yerevanDistrictTokens: Set<string>;
}

interface LocationIndex {
  byCanonicalKey: Map<string, FilterMatchSpec>;
  aliasToCanonical: Map<string, string>;
}

let cachedIndex: LocationIndex | null = null;

function getLocationIndex(): LocationIndex {
  if (cachedIndex) return cachedIndex;

  const byCanonicalKey = new Map<string, FilterMatchSpec>();
  const aliasToCanonical = new Map<string, string>();

  const registerAlias = (rawAlias: string, canonicalKey: string, overwrite = false) => {
    const variants = new Set<string>();
    pushTokenVariants(variants, rawAlias);
    for (const v of variants) {
      if (overwrite || !aliasToCanonical.has(v)) {
        aliasToCanonical.set(v, canonicalKey);
      }
    }
  };

  for (const marz of ARMENIA_LOCATIONS) {
    const marzSpec: FilterMatchSpec = {
      cityTokens: new Set<string>(),
      yerevanDistrictTokens: new Set<string>(),
    };

    pushTokenVariants(marzSpec.cityTokens, marz.name);
    if (marz.center) {
      pushTokenVariants(marzSpec.cityTokens, marz.center);
    }

    for (const comm of marz.communities || []) {
      const commSpec: FilterMatchSpec = {
        cityTokens: new Set<string>(),
        yerevanDistrictTokens: new Set<string>(),
      };

      const commNames = extractCommunityAliases(comm.name);
      for (const aliasName of commNames) {
        pushTokenVariants(commSpec.cityTokens, aliasName);
        pushTokenVariants(marzSpec.cityTokens, aliasName);
      }

      for (const dist of comm.districts || []) {
        const canonicalDistrict = `${dist} (${marz.name})`;
        const distSpec: FilterMatchSpec = {
          cityTokens: new Set<string>(),
          yerevanDistrictTokens: new Set<string>(),
        };

        pushTokenVariants(distSpec.cityTokens, canonicalDistrict);
        pushTokenVariants(distSpec.cityTokens, dist);
        pushTokenVariants(distSpec.yerevanDistrictTokens, dist);

        pushTokenVariants(marzSpec.cityTokens, canonicalDistrict);
        pushTokenVariants(marzSpec.cityTokens, dist);
        pushTokenVariants(marzSpec.yerevanDistrictTokens, dist);

        pushTokenVariants(commSpec.cityTokens, canonicalDistrict);
        pushTokenVariants(commSpec.cityTokens, dist);
        pushTokenVariants(commSpec.yerevanDistrictTokens, dist);

        byCanonicalKey.set(canonicalDistrict, distSpec);
        registerAlias(canonicalDistrict, canonicalDistrict, true);
        registerAlias(dist, canonicalDistrict, false);
      }

      for (const vil of comm.villages || []) {
        const vilSpec: FilterMatchSpec = {
          cityTokens: new Set<string>(),
          yerevanDistrictTokens: new Set<string>(),
        };
        pushTokenVariants(vilSpec.cityTokens, vil);
        pushTokenVariants(commSpec.cityTokens, vil);
        pushTokenVariants(marzSpec.cityTokens, vil);

        // Do NOT overwrite an existing Marz/Community/District key with a duplicate village name
        if (!byCanonicalKey.has(vil)) {
          byCanonicalKey.set(vil, vilSpec);
        }
        registerAlias(vil, vil, false);
      }

      // Only add community under its own key if different from Marz (e.g. Երևան/Արարատ/Արմավիր share name with Marz)
      if (comm.name !== marz.name) {
        byCanonicalKey.set(comm.name, commSpec);
        for (const aliasName of commNames) {
          registerAlias(aliasName, comm.name, aliasName === comm.name);
        }
      }
    }

    byCanonicalKey.set(marz.name, marzSpec);
    registerAlias(marz.name, marz.name, true);
  }

  cachedIndex = { byCanonicalKey, aliasToCanonical };
  return cachedIndex;
}

function getYerevanBaseTokens(): Set<string> {
  const s = new Set<string>();
  pushTokenVariants(s, "Երևան");
  return s;
}

const YEREVAN_BASE_TOKENS = getYerevanBaseTokens();

function isCityYerevanOrEmpty(city?: string): boolean {
  const clean = normalizeToken(city || "");
  if (!clean) return true;
  if (clean === "armenia" || clean === "հայաստան" || clean === "армения") return true;
  return YEREVAN_BASE_TOKENS.has(clean) || YEREVAN_BASE_TOKENS.has(normalizePhoneticLatin(clean));
}

function addressContainsDistrictToken(address: string | undefined, districtTokens: Set<string>): boolean {
  if (!address || districtTokens.size === 0) return false;

  const segments = address
    .split(/[,;/|•\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  for (const seg of segments) {
    // Reject obvious street names like "Abovyan street" or "Kentron street"
    if (STREET_INDICATOR_RE.test(seg)) continue;

    const cleanSeg = normalizeToken(seg);
    const phoneticSeg = normalizePhoneticLatin(seg);

    for (const token of districtTokens) {
      if (token.length < 3) continue;
      if (cleanSeg === token || phoneticSeg === token) return true;

      // Exact word/phrase boundary inside non-street segment (prevents "yerevan" matching "avan")
      const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const re = new RegExp(`(?:^|\\s|\\()${escaped}(?:$|\\s|\\))`, "i");
      if (re.test(cleanSeg) || re.test(phoneticSeg)) return true;
    }
  }

  return false;
}

/**
 * Resolves any location string (e.g. "yerevan", "Sevan", "Abovyan", "Երևան")
 * to the canonical Armenian node key used in ARMENIA_LOCATIONS when matched.
 */
export function resolveCanonicalLocation(rawValue?: string): string {
  const input = String(rawValue || "").trim();
  if (!input) return "";

  const { byCanonicalKey, aliasToCanonical } = getLocationIndex();
  if (byCanonicalKey.has(input)) return input;

  const clean = normalizeToken(input);
  const phonetic = normalizePhoneticLatin(input);
  return aliasToCanonical.get(clean) || aliasToCanonical.get(phonetic) || input;
}

function buildFilterSpec(filterLocation: string): FilterMatchSpec {
  const canonical = resolveCanonicalLocation(filterLocation);
  const { byCanonicalKey } = getLocationIndex();
  const indexed = byCanonicalKey.get(canonical) || byCanonicalKey.get(filterLocation.trim());
  if (indexed) return indexed;

  // Fallback for arbitrary custom location strings
  const cityTokens = new Set<string>();
  pushTokenVariants(cityTokens, filterLocation);
  return { cityTokens, yerevanDistrictTokens: new Set<string>() };
}

/**
 * Checks whether a single (city, address) pair belongs to the selected location filter.
 */
export function doesLocationMatchFilter(
  city?: string,
  address?: string,
  filterLocation?: string
): boolean {
  const filter = String(filterLocation || "").trim();
  if (!filter) return true;

  const spec = buildFilterSpec(filter);
  const rawCity = String(city || "").trim();

  if (rawCity) {
    const cleanCity = normalizeToken(rawCity);
    const phoneticCity = normalizePhoneticLatin(rawCity);
    if (
      spec.cityTokens.has(cleanCity) ||
      spec.cityTokens.has(cleanCity.replace(/-/g, " ")) ||
      spec.cityTokens.has(phoneticCity)
    ) {
      return true;
    }

    // Handle "Կենտրոն, Երևան" or "Nork-Marash, Yerevan" style city fields
    if (rawCity.includes(",")) {
      const parts = rawCity.split(",").map((p) => p.trim()).filter(Boolean);
      for (const part of parts) {
        const cleanPart = normalizeToken(part);
        const phoneticPart = normalizePhoneticLatin(part);
        if (spec.cityTokens.has(cleanPart) || spec.cityTokens.has(phoneticPart)) {
          return true;
        }
      }
    }
  }

  // Yerevan district fallback via address segment when business/branch is in Yerevan
  if (spec.yerevanDistrictTokens.size > 0 && isCityYerevanOrEmpty(rawCity)) {
    if (addressContainsDistrictToken(address, spec.yerevanDistrictTokens)) {
      return true;
    }
  }

  return false;
}

/**
 * Checks whether a business matches the selected location filter across either
 * its primary (city, address) OR any active branch inside `business.locations`.
 */
export function doesBusinessMatchLocation(
  business: {
    city?: string;
    address?: string;
    locations?: Array<{ city?: string; address?: string; active?: boolean }>;
  },
  filterLocation?: string
): boolean {
  const filter = String(filterLocation || "").trim();
  if (!filter) return true;

  if (doesLocationMatchFilter(business.city, business.address, filter)) {
    return true;
  }

  const branches = Array.isArray(business.locations) ? business.locations : [];
  for (const loc of branches) {
    if (!loc || loc.active === false) continue;
    if (doesLocationMatchFilter(loc.city, loc.address, filter)) {
      return true;
    }
  }

  return false;
}

/**
 * Multilingual search match for LocationSelect (matches hy, en, ru, and phonetic inputs).
 */
export function matchesLocationSearch(hyRaw: string, localizedLabel: string, query: string): boolean {
  const q = normalizeToken(query);
  if (!q) return true;
  const qPhonetic = normalizePhoneticLatin(query);

  const candidates = new Set<string>([
    normalizeToken(hyRaw),
    normalizeToken(localizedLabel),
    normalizeToken(transliterateArmenian(hyRaw, "en")),
    normalizeToken(transliterateArmenian(hyRaw, "ru")),
  ]);

  const extra = EXTRA_SPELLING_ALIASES[normalizeToken(hyRaw)] || [];
  for (const e of extra) {
    candidates.add(normalizeToken(e));
  }

  for (const cand of candidates) {
    if (cand.includes(q) || (qPhonetic && normalizePhoneticLatin(cand).includes(qPhonetic))) {
      return true;
    }
  }

  return false;
}
