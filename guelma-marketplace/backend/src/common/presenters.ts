// Formes publiques des données. Toute réponse de l'API passe par ces fonctions :
// elles décident précisément ce qui est visible, pour qu'aucun numéro de téléphone,
// adresse exacte ou donnée interne ne fuite par erreur dans une liste publique.
import type {
  Category,
  Commune,
  Listing,
  ListingImage,
  ServiceProvider,
  Shop,
  User,
} from '@prisma/client';

export const presentCommune = (c: Commune | null | undefined) =>
  c ? { id: c.id, nameFr: c.nameFr, nameAr: c.nameAr } : null;

export const presentCategory = (c: Category | null | undefined) =>
  c
    ? {
        id: c.id,
        parentId: c.parentId,
        kind: c.kind,
        slug: c.slug,
        nameFr: c.nameFr,
        nameAr: c.nameAr,
        icon: c.icon,
        requiresIdentity: c.requiresIdentity,
      }
    : null;

/** Profil privé : seulement pour l'utilisateur lui-même. */
export const presentMe = (u: User) => ({
  id: u.id,
  phone: u.phone,
  whatsapp: u.whatsapp,
  firstName: u.firstName,
  lastName: u.lastName,
  username: u.username,
  photoUrl: u.photoUrl,
  communeId: u.communeId,
  createdAt: u.createdAt,
});

type ShopWithRelations = Shop & { commune?: Commune | null; category?: Category | null };

/** Boutique publique : pas de téléphone ni d'adresse (révélés par /contact). */
export const presentShop = (s: ShopWithRelations, extra: { rating?: RatingSummary } = {}) => ({
  id: s.id,
  name: s.name,
  description: s.description,
  logoUrl: s.logoUrl,
  commune: presentCommune(s.commune),
  category: presentCategory(s.category),
  hasAddress: Boolean(s.address),
  rating: extra.rating ?? null,
  createdAt: s.createdAt,
});

/** Boutique vue par son propriétaire : toutes ses informations. */
export const presentOwnShop = (s: ShopWithRelations) => ({
  ...presentShop(s),
  phone: s.phone,
  whatsapp: s.whatsapp,
  address: s.address,
  status: s.status,
});

type ListingWithRelations = Listing & {
  images?: ListingImage[];
  shop?: ShopWithRelations;
  commune?: Commune | null;
  category?: Category | null;
};

export const presentListing = (l: ListingWithRelations) => ({
  id: l.id,
  title: l.title,
  description: l.description,
  price: l.price,
  priceMode: l.priceMode,
  condition: l.condition,
  status: l.status,
  urgent: l.urgent,
  featured: l.featured,
  isNew: Date.now() - l.createdAt.getTime() < 3 * 24 * 3600 * 1000,
  attributes: l.attributes,
  views: l.views,
  images: (l.images ?? [])
    .slice()
    .sort((a, b) => a.position - b.position)
    .map((i) => i.url),
  commune: presentCommune(l.commune),
  category: presentCategory(l.category),
  shop: l.shop ? { id: l.shop.id, name: l.shop.name, logoUrl: l.shop.logoUrl } : null,
  expiresAt: l.expiresAt,
  createdAt: l.createdAt,
});

export interface RatingSummary {
  average: number | null;
  count: number;
}

type ProviderWithRelations = ServiceProvider & {
  commune?: Commune | null;
  category?: Category | null;
  communes?: { commune: Commune }[];
  images?: { url: string; position: number }[];
};

/** Prestataire public : nom et commune visibles, téléphone et adresse via /contact. */
export const presentProvider = (p: ProviderWithRelations, extra: { rating?: RatingSummary } = {}) => ({
  id: p.id,
  firstName: p.firstName,
  lastName: p.lastName,
  businessName: p.businessName,
  description: p.description,
  category: presentCategory(p.category),
  commune: presentCommune(p.commune),
  servedCommunes: (p.communes ?? []).map((c) => presentCommune(c.commune)),
  priceMode: p.priceMode,
  price: p.price,
  availability: p.availability,
  yearsExperience: p.yearsExperience,
  attributes: p.attributes,
  verified: p.verificationStatus === 'VERIFIED',
  images: (p.images ?? [])
    .slice()
    .sort((a, b) => a.position - b.position)
    .map((i) => i.url),
  rating: extra.rating ?? null,
  createdAt: p.createdAt,
});

export const presentOwnProvider = (p: ProviderWithRelations) => ({
  ...presentProvider(p),
  phone: p.phone,
  whatsapp: p.whatsapp,
  address: p.address,
  verificationStatus: p.verificationStatus,
  rejectReason: p.rejectReason,
  status: p.status,
});
