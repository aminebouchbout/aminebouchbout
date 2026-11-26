import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AdminUser, Prisma } from '@prisma/client';
import type { Request, Response } from 'express';
import { AdminOnly, AdminPublic, CurrentAdmin } from '../common/auth';
import { fail, notFound } from '../common/errors';
import { pageArgs, toPage } from '../common/pagination';
import { normalizeAlgerianMobile } from '../common/phone';
import {
  presentCategory,
  presentListing,
  presentMe,
  presentOwnProvider,
  presentOwnShop,
} from '../common/presenters';
import { PrismaService } from '../common/prisma.service';
import { CreateListingDto } from '../listings/listings.dto';
import { ListingsService } from '../listings/listings.service';
import { CreateProviderDto } from '../providers/providers.dto';
import { include as providerInclude, ProvidersService } from '../providers/providers.service';
import { ShopsService } from '../shops/shops.service';
import { StorageService } from '../storage/storage.service';
import { UsersService } from '../users/users.module';
import {
  AdminCreateShopDto,
  AdminCreateUserDto,
  AdminListQuery,
  AdminLoginDto,
  AdminUpdateListingDto,
  AdminUpdateProviderDto,
  AdminUpdateShopDto,
  AdminUpdateUserDto,
  CategoryDto,
  CommuneDto,
  ModerationDto,
  UpdateCategoryDto,
  UpdateReportDto,
  VerifyProviderDto,
} from './admin.dto';
import { AdminAuthService, containsAny, MaintenanceService, scopeWhere } from './admin.service';
import { AuditService } from './audit.service';

const listingInclude = { images: true, commune: true, category: true, shop: true } as const;

@Controller('v1/admin/auth')
@AdminPublic()
export class AdminAuthController {
  constructor(private readonly auth: AdminAuthService) {}

  @Post('login')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  login(@Body() dto: AdminLoginDto) {
    return this.auth.login(dto.email, dto.password, dto.totp);
  }
}

/** Panneau admin : accès total (voir, ajouter, modifier, supprimer), chaque action journalisée. */
@Controller('v1/admin')
@AdminOnly()
export class AdminController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly shops: ShopsService,
    private readonly listings: ListingsService,
    private readonly providers: ProvidersService,
    private readonly users: UsersService,
    private readonly storage: StorageService,
    private readonly maintenance: MaintenanceService,
  ) {}

  @Get('me')
  me(@CurrentAdmin() admin: AdminUser) {
    return { id: admin.id, email: admin.email, role: admin.role };
  }

  @Get('stats')
  async stats() {
    const now = new Date();
    const [users, shops, listings, providers, pendingVerifications, openReports, contacts24h] = await Promise.all([
      this.prisma.user.count({ where: { deletedAt: null } }),
      this.prisma.shop.count({ where: { deletedAt: null } }),
      this.prisma.listing.count({ where: { deletedAt: null, expiresAt: { gt: now } } }),
      this.prisma.serviceProvider.count({ where: { deletedAt: null } }),
      this.prisma.serviceProvider.count({ where: { deletedAt: null, verificationStatus: 'PENDING' } }),
      this.prisma.report.count({ where: { status: 'OPEN' } }),
      this.prisma.contactEvent.count({ where: { createdAt: { gte: new Date(now.getTime() - 86_400_000) } } }),
    ]);
    const byCommune = await this.prisma.listing.groupBy({
      by: ['communeId'],
      where: { deletedAt: null, expiresAt: { gt: now } },
      _count: { _all: true },
    });
    const byCategory = await this.prisma.listing.groupBy({
      by: ['categoryId'],
      where: { deletedAt: null, expiresAt: { gt: now } },
      _count: { _all: true },
    });
    return {
      users,
      shops,
      activeListings: listings,
      providers,
      pendingVerifications,
      openReports,
      contacts24h,
      listingsByCommune: byCommune.map((g) => ({ communeId: g.communeId, count: g._count._all })),
      listingsByCategory: byCategory.map((g) => ({ categoryId: g.categoryId, count: g._count._all })),
    };
  }

  // ---------------- Utilisateurs ----------------
  @Get('users')
  async listUsers(@Query() q: AdminListQuery) {
    const rows = await this.prisma.user.findMany({
      where: {
        ...scopeWhere(q.scope),
        ...(q.status ? { status: q.status as Prisma.EnumUserStatusFilter['equals'] } : {}),
        ...containsAny(['firstName', 'lastName', 'username', 'phone'], q.q),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      ...pageArgs(q),
    });
    return toPage(rows, q, (u) => ({ ...presentMe(u), status: u.status, deletedAt: u.deletedAt }));
  }

  @Get('users/:id')
  async getUser(@Param('id', ParseUUIDPipe) id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: { shops: { include: { commune: true, category: true } }, provider: { include: providerInclude } },
    });
    if (!user) return notFound('Utilisateur');
    return {
      ...presentMe(user),
      status: user.status,
      deletedAt: user.deletedAt,
      shops: user.shops.map(presentOwnShop),
      provider: user.provider ? presentOwnProvider(user.provider) : null,
    };
  }

  /** Créer un compte à la place d'une personne peu à l'aise avec le numérique. */
  @Post('users')
  async createUser(@CurrentAdmin() admin: AdminUser, @Body() dto: AdminCreateUserDto, @Req() req: Request) {
    const phone = normalizeAlgerianMobile(dto.phone);
    if (!phone) fail(HttpStatus.BAD_REQUEST, 'INVALID_PHONE', 'Numéro invalide');
    try {
      const user = await this.prisma.user.create({
        data: { phone, firstName: dto.firstName.trim(), lastName: dto.lastName.trim(), username: dto.username },
      });
      await this.audit.log(admin, 'user.create', 'user', user.id, { after: user, ip: req.ip });
      return presentMe(user);
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        fail(HttpStatus.CONFLICT, 'ALREADY_EXISTS', "Numéro ou nom d'utilisateur déjà utilisé");
      }
      throw e;
    }
  }

  @Patch('users/:id')
  async updateUser(
    @CurrentAdmin() admin: AdminUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminUpdateUserDto,
    @Req() req: Request,
  ) {
    const before = await this.prisma.user.findUnique({ where: { id } });
    if (!before) return notFound('Utilisateur');
    const user = await this.prisma.user.update({ where: { id }, data: dto });
    if (dto.status && dto.status !== 'ACTIVE') {
      // Suspension ou bannissement : toutes les sessions sont coupées.
      await this.prisma.refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
    }
    await this.audit.log(admin, 'user.update', 'user', id, { before, after: user, ip: req.ip });
    return { ...presentMe(user), status: user.status };
  }

  /** Mise à la corbeille (restaurable 30 jours). */
  @Delete('users/:id')
  async deleteUser(@CurrentAdmin() admin: AdminUser, @Param('id', ParseUUIDPipe) id: string, @Req() req: Request) {
    const before = await this.prisma.user.findUnique({ where: { id } });
    if (!before) return notFound('Utilisateur');
    await this.prisma.user.update({ where: { id }, data: { deletedAt: new Date() } });
    await this.prisma.refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
    await this.audit.log(admin, 'user.delete', 'user', id, { before, ip: req.ip });
    return { ok: true };
  }

  @Post('users/:id/restore')
  @HttpCode(200)
  async restoreUser(@CurrentAdmin() admin: AdminUser, @Param('id', ParseUUIDPipe) id: string, @Req() req: Request) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) return notFound('Utilisateur');
    if (user.phone.startsWith('deleted:')) fail(HttpStatus.CONFLICT, 'ERASED', 'Compte déjà effacé définitivement');
    await this.prisma.user.update({ where: { id }, data: { deletedAt: null } });
    await this.audit.log(admin, 'user.restore', 'user', id, { ip: req.ip });
    return { ok: true };
  }

  /** Effacement définitif immédiat (demande légale). Réservé au super-admin. */
  @Delete('users/:id/erase')
  @AdminOnly('SUPER_ADMIN')
  async eraseUser(@CurrentAdmin() admin: AdminUser, @Param('id', ParseUUIDPipe) id: string, @Req() req: Request) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) return notFound('Utilisateur');
    await this.users.eraseAccount(id);
    await this.audit.log(admin, 'user.erase', 'user', id, { ip: req.ip });
    return { ok: true };
  }

  // ---------------- Boutiques ----------------
  @Get('shops')
  async listShops(@Query() q: AdminListQuery) {
    const rows = await this.prisma.shop.findMany({
      where: {
        ...scopeWhere(q.scope),
        ...(q.status ? { status: q.status as 'ACTIVE' | 'SUSPENDED' } : {}),
        ...containsAny(['name', 'phone', 'description'], q.q),
      },
      include: { commune: true, category: true },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      ...pageArgs(q),
    });
    return toPage(rows, q, (s) => ({ ...presentOwnShop(s), ownerId: s.ownerId, deletedAt: s.deletedAt }));
  }

  @Post('shops')
  async createShop(@CurrentAdmin() admin: AdminUser, @Body() dto: AdminCreateShopDto, @Req() req: Request) {
    const owner = await this.prisma.user.findFirst({ where: { id: dto.ownerId, deletedAt: null } });
    if (!owner) return notFound('Propriétaire');
    const { ownerId, ...rest } = dto;
    const shop = await this.shops.createFor(ownerId, rest);
    await this.audit.log(admin, 'shop.create', 'shop', shop.id, { after: shop, ip: req.ip });
    return shop;
  }

  @Patch('shops/:id')
  async updateShop(
    @CurrentAdmin() admin: AdminUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminUpdateShopDto,
    @Req() req: Request,
  ) {
    const before = await this.prisma.shop.findUnique({ where: { id } });
    if (!before) return notFound('Boutique');
    const { status, ...rest } = dto;
    const data = { ...(await this.shops.normalize(rest)), ...(status ? { status } : {}) };
    const shop = await this.prisma.shop.update({ where: { id }, data, include: { commune: true, category: true } });
    await this.audit.log(admin, 'shop.update', 'shop', id, { before, after: shop, ip: req.ip });
    return presentOwnShop(shop);
  }

  @Delete('shops/:id')
  async deleteShop(@CurrentAdmin() admin: AdminUser, @Param('id', ParseUUIDPipe) id: string, @Req() req: Request) {
    const before = await this.prisma.shop.findUnique({ where: { id } });
    if (!before) return notFound('Boutique');
    await this.prisma.shop.update({ where: { id }, data: { deletedAt: new Date() } });
    await this.audit.log(admin, 'shop.delete', 'shop', id, { before, ip: req.ip });
    return { ok: true };
  }

  @Post('shops/:id/restore')
  @HttpCode(200)
  async restoreShop(@CurrentAdmin() admin: AdminUser, @Param('id', ParseUUIDPipe) id: string, @Req() req: Request) {
    await this.prisma.shop.update({ where: { id }, data: { deletedAt: null } });
    await this.audit.log(admin, 'shop.restore', 'shop', id, { ip: req.ip });
    return { ok: true };
  }

  // ---------------- Annonces ----------------
  @Get('listings')
  async listListings(@Query() q: AdminListQuery) {
    const rows = await this.prisma.listing.findMany({
      where: {
        ...scopeWhere(q.scope),
        ...(q.status === 'HIDDEN' ? { moderation: 'HIDDEN' as const } : {}),
        ...containsAny(['title', 'description'], q.q),
      },
      include: listingInclude,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      ...pageArgs(q),
    });
    return toPage(rows, q, (l) => ({ ...presentListing(l), moderation: l.moderation, deletedAt: l.deletedAt }));
  }

  /** Publier une annonce à la place d'un vendeur (dans n'importe quelle boutique). */
  @Post('listings')
  async createListing(@CurrentAdmin() admin: AdminUser, @Body() dto: CreateListingDto, @Req() req: Request) {
    const shop = await this.prisma.shop.findFirst({ where: { id: dto.shopId, deletedAt: null } });
    if (!shop) return notFound('Boutique');
    const listing = await this.listings.createInShop(shop.id, dto);
    await this.audit.log(admin, 'listing.create', 'listing', listing.id, { after: listing, ip: req.ip });
    return listing;
  }

  @Patch('listings/:id')
  async updateListing(
    @CurrentAdmin() admin: AdminUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminUpdateListingDto,
    @Req() req: Request,
  ) {
    const before = await this.prisma.listing.findUnique({ where: { id } });
    if (!before) return notFound('Annonce');
    const { moderation, featured, status, ...rest } = dto;
    await this.listings.applyUpdate(before, rest);
    const listing = await this.prisma.listing.update({
      where: { id },
      data: { moderation, featured, status },
      include: listingInclude,
    });
    await this.audit.log(admin, 'listing.update', 'listing', id, { before, after: listing, ip: req.ip });
    return { ...presentListing(listing), moderation: listing.moderation };
  }

  @Delete('listings/:id')
  async deleteListing(@CurrentAdmin() admin: AdminUser, @Param('id', ParseUUIDPipe) id: string, @Req() req: Request) {
    const before = await this.prisma.listing.findUnique({ where: { id } });
    if (!before) return notFound('Annonce');
    await this.prisma.listing.update({ where: { id }, data: { deletedAt: new Date() } });
    await this.audit.log(admin, 'listing.delete', 'listing', id, { before, ip: req.ip });
    return { ok: true };
  }

  @Post('listings/:id/restore')
  @HttpCode(200)
  async restoreListing(@CurrentAdmin() admin: AdminUser, @Param('id', ParseUUIDPipe) id: string, @Req() req: Request) {
    await this.prisma.listing.update({ where: { id }, data: { deletedAt: null } });
    await this.audit.log(admin, 'listing.restore', 'listing', id, { ip: req.ip });
    return { ok: true };
  }

  // ---------------- Prestataires et vérification d'identité ----------------
  @Get('providers')
  async listProviders(@Query() q: AdminListQuery) {
    const rows = await this.prisma.serviceProvider.findMany({
      where: {
        ...scopeWhere(q.scope),
        ...(q.status ? { verificationStatus: q.status as 'NONE' | 'PENDING' | 'VERIFIED' | 'REJECTED' } : {}),
        ...containsAny(['firstName', 'lastName', 'businessName', 'phone'], q.q),
      },
      include: providerInclude,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      ...pageArgs(q),
    });
    return toPage(rows, q, (p) => ({ ...presentOwnProvider(p), userId: p.userId, deletedAt: p.deletedAt }));
  }

  @Get('providers/:id')
  async getProvider(@Param('id', ParseUUIDPipe) id: string) {
    const provider = await this.prisma.serviceProvider.findUnique({
      where: { id },
      include: { ...providerInclude, documents: true },
    });
    if (!provider) return notFound('Prestataire');
    return {
      ...presentOwnProvider(provider),
      userId: provider.userId,
      documents: provider.documents.map((d) => ({
        id: d.id,
        side: d.side,
        mime: d.mime,
        status: d.status,
        uploadedAt: d.uploadedAt,
      })),
    };
  }

  /** Inscrire un artisan à sa place, sur un compte existant. */
  @Post('users/:userId/provider')
  async createProvider(
    @CurrentAdmin() admin: AdminUser,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() dto: CreateProviderDto,
    @Req() req: Request,
  ) {
    const user = await this.prisma.user.findFirst({ where: { id: userId, deletedAt: null } });
    if (!user) return notFound('Utilisateur');
    const existing = await this.prisma.serviceProvider.findUnique({ where: { userId } });
    if (existing && !existing.deletedAt) fail(HttpStatus.CONFLICT, 'PROVIDER_EXISTS', 'Ce compte a déjà un profil');
    const provider = await this.providers.createFor(user, dto, existing);
    await this.audit.log(admin, 'provider.create', 'provider', provider.id, { after: provider, ip: req.ip });
    return provider;
  }

  @Patch('providers/:id')
  async updateProvider(
    @CurrentAdmin() admin: AdminUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminUpdateProviderDto,
    @Req() req: Request,
  ) {
    const before = await this.prisma.serviceProvider.findUnique({ where: { id } });
    if (!before) return notFound('Prestataire');
    const { status, moderation, ...rest } = dto;
    await this.providers.applyUpdate(before, rest);
    const provider = await this.prisma.serviceProvider.update({
      where: { id },
      data: { status, moderation },
      include: providerInclude,
    });
    await this.audit.log(admin, 'provider.update', 'provider', id, { before, after: provider, ip: req.ip });
    return presentOwnProvider(provider);
  }

  @Delete('providers/:id')
  async deleteProvider(@CurrentAdmin() admin: AdminUser, @Param('id', ParseUUIDPipe) id: string, @Req() req: Request) {
    const before = await this.prisma.serviceProvider.findUnique({ where: { id } });
    if (!before) return notFound('Prestataire');
    await this.prisma.serviceProvider.update({ where: { id }, data: { deletedAt: new Date() } });
    await this.audit.log(admin, 'provider.delete', 'provider', id, { before, ip: req.ip });
    return { ok: true };
  }

  @Post('providers/:id/restore')
  @HttpCode(200)
  async restoreProvider(@CurrentAdmin() admin: AdminUser, @Param('id', ParseUUIDPipe) id: string, @Req() req: Request) {
    await this.prisma.serviceProvider.update({ where: { id }, data: { deletedAt: null } });
    await this.audit.log(admin, 'provider.restore', 'provider', id, { ip: req.ip });
    return { ok: true };
  }

  /** Consultation d'une carte d'identité : déchiffrée à la volée, jamais mise en cache, journalisée. */
  @Get('identity-documents/:docId/file')
  async identityFile(
    @CurrentAdmin() admin: AdminUser,
    @Param('docId', ParseUUIDPipe) docId: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const doc = await this.prisma.identityDocument.findUnique({ where: { id: docId } });
    if (!doc) return notFound('Document');
    const file = await this.storage.readIdentityDocument(doc.fileKey);
    await this.audit.log(admin, 'identity.view', 'identityDocument', doc.id, {
      after: { providerId: doc.providerId, side: doc.side },
      ip: req.ip,
    });
    res.setHeader('Content-Type', doc.mime);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Disposition', 'inline');
    res.send(file);
  }

  @Post('providers/:id/verify')
  @HttpCode(200)
  async verifyProvider(
    @CurrentAdmin() admin: AdminUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VerifyProviderDto,
    @Req() req: Request,
  ) {
    const provider = await this.prisma.serviceProvider.findUnique({ where: { id }, include: { documents: true } });
    if (!provider) return notFound('Prestataire');
    if (dto.decision === 'VERIFIED' && provider.documents.length === 0) {
      fail(HttpStatus.BAD_REQUEST, 'NO_DOCUMENT', "Aucune carte d'identité envoyée");
    }
    if (dto.decision === 'REJECTED' && !dto.reason) {
      fail(HttpStatus.BAD_REQUEST, 'REASON_REQUIRED', 'Indiquez le motif du refus');
    }
    await this.prisma.$transaction([
      this.prisma.identityDocument.updateMany({
        where: { providerId: id },
        data: { status: dto.decision, rejectReason: dto.reason ?? null, reviewedById: admin.id, reviewedAt: new Date() },
      }),
      this.prisma.serviceProvider.update({
        where: { id },
        data: { verificationStatus: dto.decision, rejectReason: dto.decision === 'REJECTED' ? dto.reason : null },
      }),
    ]);
    if (dto.deleteDocuments) await this.providers.deleteDocuments(id);
    await this.audit.log(admin, `identity.${dto.decision.toLowerCase()}`, 'provider', id, {
      after: { decision: dto.decision, reason: dto.reason, documentsDeleted: Boolean(dto.deleteDocuments) },
      ip: req.ip,
    });
    return { verificationStatus: dto.decision };
  }

  // ---------------- Catégories et communes ----------------
  @Get('categories')
  async categories() {
    const rows = await this.prisma.category.findMany({ orderBy: [{ kind: 'asc' }, { position: 'asc' }] });
    return rows.map((c) => ({ ...presentCategory(c), position: c.position, active: c.active }));
  }

  @Post('categories')
  async createCategory(@CurrentAdmin() admin: AdminUser, @Body() dto: CategoryDto, @Req() req: Request) {
    try {
      const cat = await this.prisma.category.create({ data: dto });
      await this.audit.log(admin, 'category.create', 'category', String(cat.id), { after: cat, ip: req.ip });
      return cat;
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        fail(HttpStatus.CONFLICT, 'SLUG_TAKEN', 'Ce slug existe déjà');
      }
      throw e;
    }
  }

  @Patch('categories/:id')
  async updateCategory(
    @CurrentAdmin() admin: AdminUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateCategoryDto,
    @Req() req: Request,
  ) {
    const before = await this.prisma.category.findUnique({ where: { id } });
    if (!before) return notFound('Catégorie');
    const cat = await this.prisma.category.update({ where: { id }, data: dto });
    await this.audit.log(admin, 'category.update', 'category', String(id), { before, after: cat, ip: req.ip });
    return cat;
  }

  @Delete('categories/:id')
  @AdminOnly('SUPER_ADMIN')
  async deleteCategory(@CurrentAdmin() admin: AdminUser, @Param('id', ParseIntPipe) id: number, @Req() req: Request) {
    const before = await this.prisma.category.findUnique({ where: { id } });
    if (!before) return notFound('Catégorie');
    const used =
      (await this.prisma.listing.count({ where: { categoryId: id } })) +
      (await this.prisma.serviceProvider.count({ where: { categoryId: id } })) +
      (await this.prisma.shop.count({ where: { categoryId: id } })) +
      (await this.prisma.category.count({ where: { parentId: id } }));
    if (used > 0) {
      fail(HttpStatus.CONFLICT, 'CATEGORY_IN_USE', 'Catégorie utilisée : désactivez-la plutôt que de la supprimer');
    }
    await this.prisma.category.delete({ where: { id } });
    await this.audit.log(admin, 'category.delete', 'category', String(id), { before, ip: req.ip });
    return { ok: true };
  }

  @Post('communes')
  async createCommune(@CurrentAdmin() admin: AdminUser, @Body() dto: CommuneDto, @Req() req: Request) {
    const commune = await this.prisma.commune.create({ data: dto });
    await this.audit.log(admin, 'commune.create', 'commune', String(commune.id), { after: commune, ip: req.ip });
    return commune;
  }

  @Patch('communes/:id')
  async updateCommune(
    @CurrentAdmin() admin: AdminUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CommuneDto,
    @Req() req: Request,
  ) {
    const before = await this.prisma.commune.findUnique({ where: { id } });
    if (!before) return notFound('Commune');
    const commune = await this.prisma.commune.update({ where: { id }, data: dto });
    await this.audit.log(admin, 'commune.update', 'commune', String(id), { before, after: commune, ip: req.ip });
    return commune;
  }

  // ---------------- Signalements et avis ----------------
  @Get('reports')
  async reports(@Query() q: AdminListQuery) {
    const rows = await this.prisma.report.findMany({
      where: q.status ? { status: q.status as 'OPEN' | 'RESOLVED' | 'REJECTED' } : {},
      include: { reporter: { select: { id: true, username: true } } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      ...pageArgs(q),
    });
    return toPage(rows, q, (r) => r);
  }

  @Patch('reports/:id')
  async updateReport(
    @CurrentAdmin() admin: AdminUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateReportDto,
    @Req() req: Request,
  ) {
    const report = await this.prisma.report.update({
      where: { id },
      data: { status: dto.status, handledById: admin.id, handledAt: new Date() },
    });
    await this.audit.log(admin, 'report.update', 'report', id, { after: report, ip: req.ip });
    return report;
  }

  @Get('reviews')
  async reviews(@Query() q: AdminListQuery) {
    const rows = await this.prisma.review.findMany({
      where: q.status ? { moderation: q.status as 'VISIBLE' | 'HIDDEN' } : {},
      include: { reviewer: { select: { id: true, username: true } } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      ...pageArgs(q),
    });
    return toPage(rows, q, (r) => r);
  }

  @Patch('reviews/:id')
  async moderateReview(
    @CurrentAdmin() admin: AdminUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ModerationDto,
    @Req() req: Request,
  ) {
    const review = await this.prisma.review.update({ where: { id }, data: { moderation: dto.moderation } });
    await this.audit.log(admin, 'review.moderate', 'review', id, { after: review, ip: req.ip });
    return review;
  }

  @Delete('reviews/:id')
  async deleteReview(@CurrentAdmin() admin: AdminUser, @Param('id', ParseUUIDPipe) id: string, @Req() req: Request) {
    const before = await this.prisma.review.findUnique({ where: { id } });
    if (!before) return notFound('Avis');
    await this.prisma.review.delete({ where: { id } });
    await this.audit.log(admin, 'review.delete', 'review', id, { before, ip: req.ip });
    return { ok: true };
  }

  // ---------------- Journal et maintenance (super-admin) ----------------
  @Get('audit-logs')
  @AdminOnly('SUPER_ADMIN')
  async auditLogs(@Query() q: AdminListQuery) {
    const rows = await this.prisma.auditLog.findMany({
      where: q.q ? { action: { startsWith: q.q } } : {},
      include: { admin: { select: { email: true } } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      ...pageArgs(q),
    });
    return toPage(rows, q, (r) => r);
  }

  @Post('maintenance/purge')
  @HttpCode(200)
  @AdminOnly('SUPER_ADMIN')
  async purge(@CurrentAdmin() admin: AdminUser, @Req() req: Request) {
    const summary = await this.maintenance.purge();
    await this.audit.log(admin, 'maintenance.purge', 'system', null, { after: summary, ip: req.ip });
    return summary;
  }
}
