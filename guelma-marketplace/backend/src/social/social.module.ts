import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Injectable,
  Module,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { Prisma, ReportTarget, User } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, IsUUID, Length, Max, Min } from 'class-validator';
import { CurrentUser, Public } from '../common/auth';
import { fail, notFound } from '../common/errors';
import { pageArgs, PageQuery, toPage } from '../common/pagination';
import { presentListing, presentShop } from '../common/presenters';
import { PrismaService } from '../common/prisma.service';
import { visibleListingWhere } from '../listings/listings.service';
import { visibleProviderWhere } from '../providers/providers.service';
import { visibleShopWhere } from '../shops/shops.service';

class CreateReviewDto {
  @IsOptional()
  @IsUUID()
  shopId?: string;

  @IsOptional()
  @IsUUID()
  providerId?: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  rating: number;

  @IsOptional()
  @IsString()
  @Length(0, 1000)
  comment?: string;
}

class CreateReportDto {
  @IsEnum(ReportTarget)
  targetType: ReportTarget;

  @IsUUID()
  targetId: string;

  @IsString()
  @Length(3, 100)
  reason: string;

  @IsOptional()
  @IsString()
  @Length(0, 1000)
  details?: string;
}

const REPORTS_PER_DAY = 20;

@Injectable()
export class SocialService {
  constructor(private readonly prisma: PrismaService) {}

  // --- Favoris ---
  async addFavorite(user: User, listingId: string) {
    const listing = await this.prisma.listing.findFirst({ where: { AND: [visibleListingWhere(), { id: listingId }] } });
    if (!listing) return notFound('Annonce');
    await this.prisma.favorite.upsert({
      where: { userId_listingId: { userId: user.id, listingId } },
      create: { userId: user.id, listingId },
      update: {},
    });
    return { ok: true };
  }

  async removeFavorite(user: User, listingId: string) {
    await this.prisma.favorite.deleteMany({ where: { userId: user.id, listingId } });
    return { ok: true };
  }

  async favorites(user: User, q: PageQuery) {
    const rows = await this.prisma.listing.findMany({
      where: { AND: [visibleListingWhere(), { favorites: { some: { userId: user.id } } }] },
      include: { images: true, commune: true, category: true, shop: true },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      ...pageArgs(q),
    });
    return toPage(rows, q, presentListing);
  }

  // --- Abonnements aux boutiques ---
  async follow(user: User, shopId: string) {
    const shop = await this.prisma.shop.findFirst({ where: { id: shopId, ...visibleShopWhere } });
    if (!shop) return notFound('Boutique');
    await this.prisma.shopFollow.upsert({
      where: { userId_shopId: { userId: user.id, shopId } },
      create: { userId: user.id, shopId },
      update: {},
    });
    return { ok: true };
  }

  async unfollow(user: User, shopId: string) {
    await this.prisma.shopFollow.deleteMany({ where: { userId: user.id, shopId } });
    return { ok: true };
  }

  async follows(user: User) {
    const rows = await this.prisma.shop.findMany({
      where: { ...visibleShopWhere, followers: { some: { userId: user.id } } },
      include: { commune: true, category: true },
    });
    return rows.map((s) => presentShop(s));
  }

  // --- Avis : uniquement après avoir contacté le vendeur ou le prestataire ---
  async createReview(user: User, dto: CreateReviewDto) {
    if (Boolean(dto.shopId) === Boolean(dto.providerId)) {
      fail(HttpStatus.BAD_REQUEST, 'REVIEW_TARGET', 'Indiquez une boutique ou un prestataire');
    }
    if (dto.shopId) {
      const shop = await this.prisma.shop.findFirst({ where: { id: dto.shopId, ...visibleShopWhere } });
      if (!shop) return notFound('Boutique');
      if (shop.ownerId === user.id) fail(HttpStatus.FORBIDDEN, 'OWN_REVIEW', 'Impossible de noter sa propre boutique');
      const contacted = await this.prisma.contactEvent.count({ where: { userId: user.id, shopId: dto.shopId } });
      if (!contacted) fail(HttpStatus.FORBIDDEN, 'CONTACT_REQUIRED', 'Contactez d’abord le vendeur pour laisser un avis');
    } else {
      const provider = await this.prisma.serviceProvider.findFirst({
        where: { AND: [visibleProviderWhere(), { id: dto.providerId }] },
      });
      if (!provider) return notFound('Prestataire');
      if (provider.userId === user.id) fail(HttpStatus.FORBIDDEN, 'OWN_REVIEW', 'Impossible de se noter soi-même');
      const contacted = await this.prisma.contactEvent.count({ where: { userId: user.id, providerId: dto.providerId } });
      if (!contacted) fail(HttpStatus.FORBIDDEN, 'CONTACT_REQUIRED', 'Contactez d’abord le prestataire pour laisser un avis');
    }
    try {
      const review = await this.prisma.review.create({
        data: {
          reviewerId: user.id,
          shopId: dto.shopId ?? null,
          providerId: dto.providerId ?? null,
          rating: dto.rating,
          comment: dto.comment?.trim() || null,
        },
      });
      return { id: review.id, rating: review.rating, comment: review.comment, createdAt: review.createdAt };
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        fail(HttpStatus.CONFLICT, 'REVIEW_EXISTS', 'Vous avez déjà laissé un avis');
      }
      throw e;
    }
  }

  async reviews(target: { shopId?: string; providerId?: string }, q: PageQuery) {
    const rows = await this.prisma.review.findMany({
      where: { ...target, moderation: 'VISIBLE', reviewer: { deletedAt: null } },
      include: { reviewer: true },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      ...pageArgs(q),
    });
    return toPage(rows, q, (r) => ({
      id: r.id,
      rating: r.rating,
      comment: r.comment,
      author: { firstName: r.reviewer.firstName, lastInitial: r.reviewer.lastName.slice(0, 1) },
      createdAt: r.createdAt,
    }));
  }

  // --- Signalements ---
  async report(user: User, dto: CreateReportDto) {
    const since = new Date(Date.now() - 24 * 3600 * 1000);
    const count = await this.prisma.report.count({ where: { reporterId: user.id, createdAt: { gte: since } } });
    if (count >= REPORTS_PER_DAY) fail(HttpStatus.TOO_MANY_REQUESTS, 'REPORT_LIMIT', 'Trop de signalements aujourd’hui');
    const report = await this.prisma.report.create({
      data: {
        reporterId: user.id,
        targetType: dto.targetType,
        targetId: dto.targetId,
        reason: dto.reason.trim(),
        details: dto.details?.trim() || null,
      },
    });
    return { id: report.id, status: report.status };
  }

  // --- Blocages ---
  async block(user: User, blockedId: string) {
    if (blockedId === user.id) fail(HttpStatus.BAD_REQUEST, 'SELF_BLOCK', 'Impossible de se bloquer soi-même');
    const target = await this.prisma.user.findUnique({ where: { id: blockedId } });
    if (!target) return notFound('Utilisateur');
    await this.prisma.block.upsert({
      where: { blockerId_blockedId: { blockerId: user.id, blockedId } },
      create: { blockerId: user.id, blockedId },
      update: {},
    });
    return { ok: true };
  }

  async unblock(user: User, blockedId: string) {
    await this.prisma.block.deleteMany({ where: { blockerId: user.id, blockedId } });
    return { ok: true };
  }

  async blocks(user: User) {
    const rows = await this.prisma.block.findMany({ where: { blockerId: user.id }, include: { blocked: true } });
    return rows.map((b) => ({
      userId: b.blockedId,
      name: `${b.blocked.firstName} ${b.blocked.lastName.slice(0, 1)}.`,
      since: b.createdAt,
    }));
  }

  /** Bloquer le propriétaire d'une boutique ou d'un profil sans connaître son identifiant. */
  async ownerOf(kind: 'shop' | 'provider', id: string): Promise<string> {
    if (kind === 'shop') {
      const shop = await this.prisma.shop.findUnique({ where: { id } });
      if (!shop) return notFound('Boutique');
      return shop.ownerId;
    }
    const provider = await this.prisma.serviceProvider.findUnique({ where: { id } });
    if (!provider) return notFound('Prestataire');
    return provider.userId;
  }
}

class BlockOwnerDto {
  @IsEnum(['shop', 'provider'])
  kind: 'shop' | 'provider';

  @IsUUID()
  id: string;
}

@Controller('v1')
export class SocialController {
  constructor(private readonly social: SocialService) {}

  @Get('favorites')
  favorites(@CurrentUser() user: User, @Query() q: PageQuery) {
    return this.social.favorites(user, q);
  }

  @Put('favorites/:listingId')
  addFavorite(@CurrentUser() user: User, @Param('listingId', ParseUUIDPipe) id: string) {
    return this.social.addFavorite(user, id);
  }

  @Delete('favorites/:listingId')
  removeFavorite(@CurrentUser() user: User, @Param('listingId', ParseUUIDPipe) id: string) {
    return this.social.removeFavorite(user, id);
  }

  @Get('follows')
  follows(@CurrentUser() user: User) {
    return this.social.follows(user);
  }

  @Put('follows/:shopId')
  follow(@CurrentUser() user: User, @Param('shopId', ParseUUIDPipe) id: string) {
    return this.social.follow(user, id);
  }

  @Delete('follows/:shopId')
  unfollow(@CurrentUser() user: User, @Param('shopId', ParseUUIDPipe) id: string) {
    return this.social.unfollow(user, id);
  }

  @Post('reviews')
  review(@CurrentUser() user: User, @Body() dto: CreateReviewDto) {
    return this.social.createReview(user, dto);
  }

  @Get('shops/:id/reviews')
  @Public()
  shopReviews(@Param('id', ParseUUIDPipe) id: string, @Query() q: PageQuery) {
    return this.social.reviews({ shopId: id }, q);
  }

  @Get('providers/:id/reviews')
  @Public()
  providerReviews(@Param('id', ParseUUIDPipe) id: string, @Query() q: PageQuery) {
    return this.social.reviews({ providerId: id }, q);
  }

  @Post('reports')
  report(@CurrentUser() user: User, @Body() dto: CreateReportDto) {
    return this.social.report(user, dto);
  }

  @Get('blocks')
  blocks(@CurrentUser() user: User) {
    return this.social.blocks(user);
  }

  @Post('blocks')
  @HttpCode(200)
  async blockOwner(@CurrentUser() user: User, @Body() dto: BlockOwnerDto) {
    return this.social.block(user, await this.social.ownerOf(dto.kind, dto.id));
  }

  @Delete('blocks/:userId')
  unblock(@CurrentUser() user: User, @Param('userId', ParseUUIDPipe) id: string) {
    return this.social.unblock(user, id);
  }
}

@Module({ controllers: [SocialController], providers: [SocialService] })
export class SocialModule {}
