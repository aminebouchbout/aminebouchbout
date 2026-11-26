import { HttpStatus, Injectable } from '@nestjs/common';
import { Prisma, Shop, User } from '@prisma/client';
import { fail, forbidden, notFound } from '../common/errors';
import { normalizeAlgerianMobile } from '../common/phone';
import { presentOwnShop, presentShop } from '../common/presenters';
import { PrismaService } from '../common/prisma.service';
import { ratingsFor } from '../common/ratings';
import { StorageService } from '../storage/storage.service';
import { CreateShopDto, UpdateShopDto } from './shops.dto';

export const MAX_SHOPS_PER_USER = 3;

const include = { commune: true, category: true } as const;

/** Une boutique est visible si elle et son propriétaire sont actifs. */
export const visibleShopWhere: Prisma.ShopWhereInput = {
  deletedAt: null,
  status: 'ACTIVE',
  owner: { deletedAt: null, status: 'ACTIVE' },
};

@Injectable()
export class ShopsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  /** Valide et normalise les champs communs à la création et à la modification. */
  async normalize(dto: Partial<CreateShopDto>) {
    const data: Prisma.ShopUncheckedUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name.trim();
    if (dto.phone !== undefined) {
      const phone = normalizeAlgerianMobile(dto.phone);
      if (!phone) fail(HttpStatus.BAD_REQUEST, 'INVALID_PHONE', 'Numéro de la boutique invalide');
      data.phone = phone;
    }
    if (dto.whatsapp !== undefined) {
      if (dto.whatsapp === '') data.whatsapp = null;
      else {
        const wa = normalizeAlgerianMobile(dto.whatsapp);
        if (!wa) fail(HttpStatus.BAD_REQUEST, 'INVALID_PHONE', 'Numéro WhatsApp invalide');
        data.whatsapp = wa;
      }
    }
    if (dto.categoryId !== undefined) {
      const cat = await this.prisma.category.findUnique({ where: { id: dto.categoryId } });
      if (!cat || !cat.active || cat.kind !== 'PRODUCT') {
        fail(HttpStatus.BAD_REQUEST, 'INVALID_CATEGORY', 'Catégorie de produits invalide');
      }
      data.categoryId = dto.categoryId;
    }
    if (dto.communeId !== undefined) {
      const commune = await this.prisma.commune.findUnique({ where: { id: dto.communeId } });
      if (!commune) fail(HttpStatus.BAD_REQUEST, 'INVALID_COMMUNE', 'Commune invalide');
      data.communeId = dto.communeId;
    }
    if (dto.address !== undefined) data.address = dto.address.trim() || null;
    if (dto.description !== undefined) data.description = dto.description.trim() || null;
    if (dto.logoUrl !== undefined) {
      if (!this.storage.isOwnMediaUrl(dto.logoUrl)) {
        fail(HttpStatus.BAD_REQUEST, 'INVALID_IMAGE_URL', 'Le logo doit être envoyé via /v1/uploads/images');
      }
      data.logoUrl = dto.logoUrl;
    }
    return data;
  }

  async create(user: User, dto: CreateShopDto) {
    const count = await this.prisma.shop.count({ where: { ownerId: user.id, deletedAt: null } });
    if (count >= MAX_SHOPS_PER_USER) {
      fail(HttpStatus.CONFLICT, 'SHOP_LIMIT', `Maximum ${MAX_SHOPS_PER_USER} boutiques par compte`);
    }
    return this.createFor(user.id, dto);
  }

  /** Utilisé aussi par l'admin pour créer une boutique à la place d'un vendeur. */
  async createFor(ownerId: string, dto: CreateShopDto) {
    const data = await this.normalize(dto);
    const shop = await this.prisma.shop.create({
      data: { ...(data as Prisma.ShopUncheckedCreateInput), ownerId },
      include,
    });
    return presentOwnShop(shop);
  }

  async mine(user: User) {
    const shops = await this.prisma.shop.findMany({
      where: { ownerId: user.id, deletedAt: null },
      include,
      orderBy: { createdAt: 'asc' },
    });
    return shops.map(presentOwnShop);
  }

  async ownShopOrFail(user: User, id: string): Promise<Shop> {
    const shop = await this.prisma.shop.findFirst({ where: { id, deletedAt: null } });
    if (!shop) return notFound('Boutique');
    if (shop.ownerId !== user.id) return forbidden("Cette boutique ne vous appartient pas");
    return shop;
  }

  async update(user: User, id: string, dto: UpdateShopDto) {
    await this.ownShopOrFail(user, id);
    const shop = await this.prisma.shop.update({ where: { id }, data: await this.normalize(dto), include });
    return presentOwnShop(shop);
  }

  async remove(user: User, id: string) {
    await this.ownShopOrFail(user, id);
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.listing.updateMany({ where: { shopId: id, deletedAt: null }, data: { deletedAt: now } }),
      this.prisma.shop.update({ where: { id }, data: { deletedAt: now } }),
    ]);
    return { ok: true };
  }

  async publicShop(id: string) {
    const shop = await this.prisma.shop.findFirst({ where: { id, ...visibleShopWhere }, include });
    if (!shop) return notFound('Boutique');
    const ratings = await ratingsFor(this.prisma, 'shopId', [id]);
    const followers = await this.prisma.shopFollow.count({ where: { shopId: id } });
    return { ...presentShop(shop, { rating: ratings.get(id) }), followers };
  }
}
