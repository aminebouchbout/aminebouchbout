import { HttpStatus, Injectable } from '@nestjs/common';
import { Prisma, ServiceProvider, User } from '@prisma/client';
import { fail, notFound } from '../common/errors';
import { pageArgs, toPage } from '../common/pagination';
import { normalizeAlgerianMobile } from '../common/phone';
import { presentOwnProvider, presentProvider } from '../common/presenters';
import { PrismaService } from '../common/prisma.service';
import { ratingsFor } from '../common/ratings';
import { StorageService } from '../storage/storage.service';
import { CreateProviderDto, SearchProvidersQuery, UpdateProviderDto } from './providers.dto';

export const include = {
  commune: true,
  category: true,
  communes: { include: { commune: true } },
  images: true,
} as const;

/**
 * Prestataire visible : actif, non masqué, compte actif, et pour les métiers qui
 * l'exigent (transport de marchandises) carte d'identité validée par l'admin.
 */
export function visibleProviderWhere(): Prisma.ServiceProviderWhereInput {
  return {
    deletedAt: null,
    status: 'ACTIVE',
    moderation: 'VISIBLE',
    user: { deletedAt: null, status: 'ACTIVE' },
    OR: [{ category: { requiresIdentity: false } }, { verificationStatus: 'VERIFIED' }],
  };
}

@Injectable()
export class ProvidersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  private phone(raw: string, label: string): string {
    const phone = normalizeAlgerianMobile(raw);
    if (!phone) fail(HttpStatus.BAD_REQUEST, 'INVALID_PHONE', `${label} invalide`);
    return phone;
  }

  private async checkRefs(dto: Partial<CreateProviderDto>) {
    if (dto.categoryId !== undefined) {
      const cat = await this.prisma.category.findUnique({ where: { id: dto.categoryId } });
      if (!cat || !cat.active || cat.kind !== 'SERVICE') {
        fail(HttpStatus.BAD_REQUEST, 'INVALID_CATEGORY', 'Métier invalide');
      }
    }
    const communeIds = [...(dto.servedCommuneIds ?? []), ...(dto.communeId ? [dto.communeId] : [])];
    if (communeIds.length) {
      const unique = [...new Set(communeIds)];
      const found = await this.prisma.commune.count({ where: { id: { in: unique } } });
      if (found !== unique.length) fail(HttpStatus.BAD_REQUEST, 'INVALID_COMMUNE', 'Commune invalide');
    }
    for (const url of dto.images ?? []) {
      if (!this.storage.isOwnMediaUrl(url)) {
        fail(HttpStatus.BAD_REQUEST, 'INVALID_IMAGE_URL', 'Les photos doivent être envoyées via /v1/uploads/images');
      }
    }
    if (dto.attributes && JSON.stringify(dto.attributes).length > 2000) {
      fail(HttpStatus.BAD_REQUEST, 'ATTRIBUTES_TOO_LARGE', 'Trop de détails supplémentaires');
    }
  }

  async create(user: User, dto: CreateProviderDto) {
    const existing = await this.prisma.serviceProvider.findUnique({ where: { userId: user.id } });
    if (existing && !existing.deletedAt) {
      fail(HttpStatus.CONFLICT, 'PROVIDER_EXISTS', 'Vous avez déjà un profil de prestataire');
    }
    if (existing) await this.deleteDocuments(existing.id);
    return this.createFor(user, dto, existing);
  }

  /** Utilisé aussi par l'admin pour inscrire un artisan à sa place. */
  async createFor(user: User, dto: CreateProviderDto, existing?: ServiceProvider | null) {
    await this.checkRefs(dto);
    const priceMode = dto.priceMode ?? 'QUOTE';
    const data = {
      categoryId: dto.categoryId,
      firstName: (dto.firstName ?? user.firstName).trim(),
      lastName: (dto.lastName ?? user.lastName).trim(),
      businessName: dto.businessName?.trim() || null,
      phone: this.phone(dto.phone, 'Numéro de téléphone'),
      whatsapp: dto.whatsapp ? this.phone(dto.whatsapp, 'Numéro WhatsApp') : null,
      address: dto.address?.trim() || null,
      communeId: dto.communeId,
      description: dto.description.trim(),
      priceMode,
      price: priceMode === 'QUOTE' ? null : (dto.price ?? null),
      yearsExperience: dto.yearsExperience ?? null,
      attributes: (dto.attributes ?? {}) as Prisma.InputJsonValue,
    };
    const communes = [...new Set([dto.communeId, ...dto.servedCommuneIds])];
    const provider = await this.prisma.$transaction(async (tx) => {
      // Un ancien profil supprimé est réutilisé (un seul profil par compte).
      if (existing) {
        await tx.providerCommune.deleteMany({ where: { providerId: existing.id } });
        await tx.providerImage.deleteMany({ where: { providerId: existing.id } });
        await tx.identityDocument.deleteMany({ where: { providerId: existing.id } });
      }
      const base = existing
        ? await tx.serviceProvider.update({
            where: { id: existing.id },
            data: {
              ...data,
              deletedAt: null,
              status: 'ACTIVE',
              moderation: 'VISIBLE',
              verificationStatus: 'NONE',
              rejectReason: null,
              availability: 'AVAILABLE',
            },
          })
        : await tx.serviceProvider.create({ data: { ...data, userId: user.id } });
      await tx.providerCommune.createMany({
        data: communes.map((communeId) => ({ providerId: base.id, communeId })),
      });
      if (dto.images?.length) {
        await tx.providerImage.createMany({
          data: dto.images.map((url, position) => ({ providerId: base.id, url, position })),
        });
      }
      return tx.serviceProvider.findUniqueOrThrow({ where: { id: base.id }, include });
    });
    return presentOwnProvider(provider);
  }

  async ownOrFail(user: User) {
    const provider = await this.prisma.serviceProvider.findUnique({ where: { userId: user.id }, include });
    if (!provider || provider.deletedAt) return notFound('Profil de prestataire');
    return provider;
  }

  async me(user: User) {
    return presentOwnProvider(await this.ownOrFail(user));
  }

  async update(user: User, dto: UpdateProviderDto) {
    const current = await this.ownOrFail(user);
    return this.applyUpdate(current, dto);
  }

  async applyUpdate(current: ServiceProvider, dto: UpdateProviderDto) {
    await this.checkRefs(dto);
    const priceMode = dto.priceMode ?? current.priceMode;
    const data: Prisma.ServiceProviderUncheckedUpdateInput = {
      categoryId: dto.categoryId,
      firstName: dto.firstName?.trim(),
      lastName: dto.lastName?.trim(),
      businessName: dto.businessName === undefined ? undefined : dto.businessName.trim() || null,
      phone: dto.phone ? this.phone(dto.phone, 'Numéro de téléphone') : undefined,
      whatsapp:
        dto.whatsapp === undefined ? undefined : dto.whatsapp ? this.phone(dto.whatsapp, 'Numéro WhatsApp') : null,
      address: dto.address === undefined ? undefined : dto.address.trim() || null,
      communeId: dto.communeId,
      description: dto.description?.trim(),
      priceMode,
      price: priceMode === 'QUOTE' ? null : dto.price,
      yearsExperience: dto.yearsExperience,
      attributes: dto.attributes as Prisma.InputJsonValue | undefined,
    };
    // Changer de métier vers un métier qui exige la carte : la vérification repart de zéro.
    if (dto.categoryId !== undefined && dto.categoryId !== current.categoryId) {
      const cat = await this.prisma.category.findUniqueOrThrow({ where: { id: dto.categoryId } });
      if (cat.requiresIdentity && current.verificationStatus !== 'VERIFIED') data.verificationStatus = 'NONE';
    }
    const provider = await this.prisma.$transaction(async (tx) => {
      if (dto.servedCommuneIds) {
        const communes = [...new Set([dto.communeId ?? current.communeId, ...dto.servedCommuneIds])];
        await tx.providerCommune.deleteMany({ where: { providerId: current.id } });
        await tx.providerCommune.createMany({
          data: communes.map((communeId) => ({ providerId: current.id, communeId })),
        });
      }
      if (dto.images) {
        await tx.providerImage.deleteMany({ where: { providerId: current.id } });
        await tx.providerImage.createMany({
          data: dto.images.map((url, position) => ({ providerId: current.id, url, position })),
        });
      }
      return tx.serviceProvider.update({ where: { id: current.id }, data, include });
    });
    return presentOwnProvider(provider);
  }

  async setAvailability(user: User, availability: ServiceProvider['availability']) {
    const current = await this.ownOrFail(user);
    const provider = await this.prisma.serviceProvider.update({
      where: { id: current.id },
      data: { availability },
      include,
    });
    return presentOwnProvider(provider);
  }

  async remove(user: User) {
    const current = await this.ownOrFail(user);
    await this.deleteDocuments(current.id);
    await this.prisma.serviceProvider.update({ where: { id: current.id }, data: { deletedAt: new Date() } });
    return { ok: true };
  }

  /** Envoi de la carte d'identité (recto et verso). Remplace un envoi précédent. */
  async uploadIdentity(user: User, files: { front?: Buffer; back?: Buffer }) {
    const provider = await this.ownOrFail(user);
    if (!files.front || !files.back) {
      fail(HttpStatus.BAD_REQUEST, 'DOCUMENT_REQUIRED', 'Envoyez le recto et le verso de la carte');
    }
    if (provider.verificationStatus === 'VERIFIED') {
      fail(HttpStatus.CONFLICT, 'ALREADY_VERIFIED', 'Votre identité est déjà vérifiée');
    }
    const front = await this.storage.saveIdentityDocument(files.front);
    const back = await this.storage.saveIdentityDocument(files.back);
    await this.deleteDocuments(provider.id);
    await this.prisma.$transaction([
      this.prisma.identityDocument.createMany({
        data: [
          { providerId: provider.id, side: 'front', ...front },
          { providerId: provider.id, side: 'back', ...back },
        ],
      }),
      this.prisma.serviceProvider.update({
        where: { id: provider.id },
        data: { verificationStatus: 'PENDING', rejectReason: null },
      }),
    ]);
    return { verificationStatus: 'PENDING' };
  }

  /** Supprime les fichiers chiffrés et leurs lignes. */
  async deleteDocuments(providerId: string) {
    const docs = await this.prisma.identityDocument.findMany({ where: { providerId } });
    for (const d of docs) await this.storage.deleteIdentityDocument(d.fileKey);
    await this.prisma.identityDocument.deleteMany({ where: { providerId } });
  }

  async search(q: SearchProvidersQuery, viewer?: User) {
    const and: Prisma.ServiceProviderWhereInput[] = [visibleProviderWhere()];
    if (q.categoryId) and.push({ categoryId: q.categoryId });
    if (q.communeId) and.push({ communes: { some: { communeId: q.communeId } } });
    if (q.availability) and.push({ availability: q.availability });
    if (q.q) {
      const term = q.q.trim();
      and.push({
        OR: [
          { firstName: { contains: term, mode: 'insensitive' } },
          { lastName: { contains: term, mode: 'insensitive' } },
          { businessName: { contains: term, mode: 'insensitive' } },
          { description: { contains: term, mode: 'insensitive' } },
        ],
      });
    }
    if (viewer) {
      const blocked = await this.prisma.block.findMany({ where: { blockerId: viewer.id }, select: { blockedId: true } });
      if (blocked.length) and.push({ userId: { notIn: blocked.map((b) => b.blockedId) } });
    }
    const rows = await this.prisma.serviceProvider.findMany({
      where: { AND: and },
      include,
      // Les prestataires disponibles d'abord, puis les plus récents.
      orderBy: [{ availability: 'asc' }, { createdAt: 'desc' }, { id: 'desc' }],
      ...pageArgs(q),
    });
    const ratings = await ratingsFor(this.prisma, 'providerId', rows.map((r) => r.id));
    return toPage(rows, q, (p) => presentProvider(p, { rating: ratings.get(p.id) }));
  }

  async publicProvider(id: string) {
    const provider = await this.prisma.serviceProvider.findFirst({
      where: { AND: [visibleProviderWhere(), { id }] },
      include,
    });
    if (!provider) return notFound('Prestataire');
    const ratings = await ratingsFor(this.prisma, 'providerId', [id]);
    return presentProvider(provider, { rating: ratings.get(id) });
  }
}
