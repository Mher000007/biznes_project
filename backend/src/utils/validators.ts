import { transliterateArmenian } from './transliterate.js';

const CYRILLIC_MAP: Record<string, string> = {
  'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'д': 'd', 'е': 'e', 'ё': 'yo',
  'ж': 'zh', 'з': 'z', 'и': 'i', 'й': 'y', 'к': 'k', 'л': 'l', 'м': 'm',
  'н': 'n', 'о': 'o', 'п': 'p', 'р': 'r', 'с': 's', 'т': 't', 'у': 'u',
  'ф': 'f', 'х': 'kh', 'ц': 'ts', 'ч': 'ch', 'ш': 'sh', 'щ': 'shch', 'ъ': '',
  'ы': 'y', 'ь': '', 'э': 'e', 'ю': 'yu', 'я': 'ya',
};

function transliterateCyrillic(text: string): string {
  let out = '';
  for (const ch of text) {
    const lower = ch.toLowerCase();
    out += CYRILLIC_MAP[lower] !== undefined ? CYRILLIC_MAP[lower] : ch;
  }
  return out;
}

export const validateEmail = (email: string): boolean => {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  return emailRegex.test(email.trim());
};

export const normalizePhoneE164 = (phone: string): string => {
  const cleaned = String(phone || '').trim().replace(/[\s\-().]/g, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('00')) return `+${cleaned.slice(2)}`;
  if (cleaned.startsWith('+')) return cleaned;
  if (/^374\d{8}$/.test(cleaned)) return `+${cleaned}`;
  if (/^0\d{8}$/.test(cleaned)) return `+374${cleaned.slice(1)}`;
  if (/^\d{8}$/.test(cleaned)) return `+374${cleaned}`;
  if (/^[1-9]\d{6,14}$/.test(cleaned)) return `+${cleaned}`;
  return cleaned;
};

export const validatePhone = (phone: string): boolean => {
  // Accept E.164 international phone format (+ followed by 7 to 15 digits, non-zero start)
  const normalized = normalizePhoneE164(phone);
  return /^\+[1-9]\d{6,14}$/.test(normalized);
};

export const generateSlug = (text: string): string => {
  const hyLatin = transliterateArmenian(text || '', 'en');
  const fullLatin = transliterateCyrillic(hyLatin);
  const slug = fullLatin
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');

  return slug || `biz-${Date.now().toString(36)}`;
};

export const formatBusinessData = (business: any): any => {
  return {
    id: business._id,
    name: business.name,
    slug: business.slug,
    description: business.description,
    category: business.category,
    owner: business.owner,
    email: business.email,
    phone: business.phone,
    website: business.website,
    logo: business.logo,
    images: business.images,
    address: business.address,
    city: business.city,
    country: business.country,
    coordinates: business.coordinates,
    rating: business.rating,
    reviewCount: business.reviewCount,
    tags: business.tags,
    verified: business.verified,
    featured: business.featured,
    active: business.active,
    createdAt: business.createdAt,
    updatedAt: business.updatedAt,
  };
};
