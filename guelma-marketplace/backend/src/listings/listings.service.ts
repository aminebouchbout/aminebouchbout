import { HttpStatus, Injectable } from '@nestjs/common';
import { Listing, Prisma, User } from '@prisma/client';
import { CatalogService } from '../catalog/catalog.module';
import { loadConfig } from '../common/config';
import { fail, forbidden, notFound } from '../common/errors';
import { pageArgs, PageQuery, toPage } from '../common/pagination';
import { presentListing } from '../common/presenters';
import { PrismaService } from '../common/prisma.service';
import { visibleShopWhere } from '../shops/shops.service';
import { StorageService } from '../storage/storage.service';
import { CreateListingDto, SearchListingsQuery, UpdateListingDto } from './listings.dto';

const include = {
  images: true,
  commune: true,
  category: true,
  shop: true,
} as const;

const MAX_ATTRIBUTES_BYTES = 2000;

/** Annonces visibles publiquement : non supprimées, non masquées, non expirées, boutique active. */
export function visibleListingWhere(): Prisma.ListingWhereInput {
  return {
    deletedAt: null,
    moderation: 'VISIBLE',
    expiresAt: { gt: new Date() },
    shop: visibleShopWhere,
  };
}

@Injectable()
export class ListingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: CatalogService,
    private readonly storage: StorageService,
  ) {}

  private expiry(): Date {
    return new Date(Date.now() + loadConfig().listingTtlDays * 24 * 3600 * 1000);
  }

  private async checkFields(dto: Partial<CreateListingDto>) {
    if (dto.categoryId !== undefined) {
      const cat = await this.prisma.category.findUnique({ where: { id: dto.categoryId } });
      if (!cat || !cat.active || cat.kind !== 'PRODUCT') {
        fail(HttpStatus.BAD_REQUEST, 'INVALID_CATEGORY', 'Catégorie de produits invalide');
      }
    }
    if (dto.communeId !== undefined) {
      const commune = await this.prisma.commune.findUnique({ where: { id: dto.communeId } });
      if (!commune) fail(HttpStatus.BAD_REQUEST, 'INVALID_COMMUNE', 'Commune invalide');
    }
    if (dto.images) {
      for (const url of dto.images) {
        if (!this.storage.isOwnMediaUrl(url)) {
          fail(HttpStatus.BAD_REQUEST, 'INVALID_IMAGE_URL', 'Les photos doivent être envoyées via /v1/uploads/images');
        }
      }
    }
    if (dto.attributes && JSON.stringify(dto.attributes).length > MAX_ATTRIBUTES_BYTES) {
      fail(HttpStatus.BAD_REQUEST, 'ATTRIBUTES_TOO_LARGE', 'Trop de détails supplémentaires');
    }
  }

  private checkPrice(priceMode: string, price: number | null | undefined) {
    if (priceMode !== 'QUOTE' && (price === undefined || price === null)) {
      fail(HttpStatus.BAD_REQUEST, 'PRICE_REQUIRED', 'Indiquez un prix, ou choisissez « sur devis »');
    }
  }

  /** Anti-spam : un compte récent publie moins d'annonces par jour. */
  private async checkDailyLimit(user: User) {
    const ageDays = (Date.now() - user.createdAt.getTime()) / (24 * 3600 * 1000);
    const limit = ageDays < 7 ? 10 : 30;
    const count = await this.prisma.listing.count({
      where: { shop: { ownerId: user.id }, createdAt: { gte: new Date(Date.now() - 24 * 3600 * 1000) } },
    });
    if (count >= limit) {
      fail(HttpStatus.TOO_MANY_REQUESTS, 'LISTING_LIMIT', `Limite de ${limit} annonces par jour atteinte`);
    }
  }

  async create(user: User, dto: CreateListingDto) {
    const shop = await this.prisma.shop.findFirst({ where: { id: dto.shopId, deletedAt: null } });
    if (!shop) return notFound('Boutique');
    if (shop.ownerId !== user.id) return forbidden("Cette boutique ne vous appartient pas");
    if (shop.status !== 'ACTIVE') return forbidden('Boutique suspendue');
    await this.checkDailyLimit(user);
    return this.createInShop(shop.id, dto);
  }

  /** Utilisé aussi par l'admin pour publier à la place d'un vendeur. */
  async createInShop(shopId: string, dto: CreateListingDto) {
    await this.checkFields(dto);
    const priceMode = dto.priceMode ?? 'FIXED';
    this.checkPrice(priceMode, dto.price);
    const listing = await this.prisma.listing.create({
      data: {
        shopId,
        categoryId: dto.categoryId,
        title: dto.title.trim(),
        description: dto.description.trim(),
        price: priceMode === 'QUOTE' ? null : dto.price,
        priceMode,
        condition: dto.condition ?? 'NEW',
        communeId: dto.communeId,
        urgent: dto.urgent ?? false,
        attributes: (dto.attributes ?? {}) as Prisma.InputJsonValue,
        expiresAt: this.expiry(),
        images: { create: dto.images.map((url, position) => ({ url, position })) },
      },
      include,
    });
    return presentListing(listing);
  }

  async ownListingOrFail(user: User, id: string): Promise<Listing> {
    const listing = await this.prisma.listing.findFirst({
      where: { id, deletedAt: null },
      include: { shop: true },
    });
    if (!listing) return notFound('Annonce');
    if (listing.shop.ownerId !== user.id) return forbidden("Cette annonce ne vous appartient pas");
    return listing;
  }

  async update(user: User, id: string, dto: UpdateListingDto) {
    const current = await this.ownListingOrFail(user, id);
    return this.applyUpdate(current, dto);
  }

  async applyUpdate(current: Listing, dto: UpdateListingDto) {
    await this.checkFields(dto);
    const priceMode = dto.priceMode ?? current.priceMode;
    const price = dto.price !== undefined ? dto.price : current.price;
    this.checkPrice(priceMode, price);
    const listing = await this.prisma.$transaction(async (tx) => {
      if (dto.images) {
        await tx.listingImage.deleteMany({ where: { listingId: current.id } });
        await tx.listingImage.createMany({
          data: dto.images.map((url, position) => ({ listingId: current.id, url, position })),
        });
      }
      return tx.listing.update({
        where: { id: current.id },
        data: {
          categoryId: dto.categoryId,
          title: dto.title?.trim(),
          description: dto.description?.trim(),
          price: priceMode === 'QUOTE' ? null : price,
          priceMode,
          condition: dto.condition,
          communeId: dto.communeId,
          urgent: dto.urgent,
          attributes: dto.attributes as Prisma.InputJsonValue | undefined,
        },
        include,
      });
    });
    return presentListing(listing);
  }

  async setStatus(user: User, id: string, status: Listing['status']) {
    await this.ownListingOrFail(user, id);
    const listing = await this.prisma.listing.update({ where: { id }, data: { status }, include });
    return presentListing(listing);
  }

  async renew(user: User, id: string) {
    await this.ownListingOrFail(user, id);
    const listing = await this.prisma.listing.update({
      where: { id },
      data: { expiresAt: this.expiry() },
      include,
    });
    return presentListing(listing);
  }

  async remove(user: User, id: string) {
    await this.ownListingOrFail(user, id);
    await this.prisma.listing.update({ where: { id }, data: { deletedAt: new Date() } });
    return { ok: true };
  }

  async mine(user: User, q: PageQuery) {
    const rows = await this.prisma.listing.findMany({
      where: { deletedAt: null, shop: { ownerId: user.id, deletedAt: null } },
      include,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      ...pageArgs(q),
    });
    return toPage(rows, q, (l) => ({
      ...presentListing(l),
      expired: l.expiresAt < new Date(),
      moderation: l.moderation,
    }));
  }

  async search(q: SearchListingsQuery, viewer?: User) {
    const and: Prisma.ListingWhereInput[] = [visibleListingWhere(), { status: { not: 'SOLD' } }];
    if (q.categoryId) and.push({ categoryId: { in: await this.catalog.categoryWithChildren(q.categoryId) } });
    if (q.communeId) and.push({ communeId: q.communeId });
    if (q.condition) and.push({ condition: q.condition });
    if (q.urgent) and.push({ urgent: true });
    if (q.minPrice !== undefined) and.push({ price: { gte: q.minPrice } });
    if (q.maxPrice !== undefined) and.push({ price: { lte: q.maxPrice } });
    if (q.q) {
      const term = q.q.trim();
      and.push({
        OR: [
          { title: { contains: term, mode: 'insensitive' } },
          { description: { contains: term, mode: 'insensitive' } },
        ],
      });
    }
    if (viewer) {
      // Les annonces des personnes bloquées par l'utilisateur n'apparaissent pas.
      const blocked = await this.prisma.block.findMany({
        where: { blockerId: viewer.id },
        select: { blockedId: true },
      });
      if (blocked.length) and.push({ shop: { ownerId: { notIn: blocked.map((b) => b.blockedId) } } });
    }
    const orderBy: Prisma.ListingOrderByWithRelationInput[] =
      q.sort === 'price_asc'
        ? [{ price: { sort: 'asc', nulls: 'last' } }, { id: 'asc' }]
        : q.sort === 'price_desc'
          ? [{ price: { sort: 'desc', nulls: 'last' } }, { id: 'desc' }]
          : [{ featured: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }];
    const rows = await this.prisma.listing.findMany({
      where: { AND: and },
      include,
      orderBy,
      ...pageArgs(q),
    });
    return toPage(rows, q, presentListing);
  }

  async byShop(shopId: string, q: PageQuery) {
    const rows = await this.prisma.listing.findMany({
      where: { AND: [visibleListingWhere(), { shopId }] },
      include,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      ...pageArgs(q),
    });
    return toPage(rows, q, presentListing);
  }

  async publicListing(id: string) {
    const listing = await this.prisma.listing.findFirst({
      where: { AND: [visibleListingWhere(), { id }] },
      include,
    });
    if (!listing) return notFound('Annonce');
    await this.prisma.listing.update({ where: { id }, data: { views: { increment: 1 } } });
    return presentListing(listing);
  }
}
