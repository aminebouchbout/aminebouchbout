import { Body, Controller, Delete, Get, HttpStatus, Injectable, Module, Patch } from '@nestjs/common';
import { Prisma, User } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, IsUrl, Length, Matches, Min } from 'class-validator';
import { NAME_PATTERN, USERNAME_PATTERN } from '../auth/auth.dto';
import { CurrentUser } from '../common/auth';
import { fail } from '../common/errors';
import { normalizeAlgerianMobile } from '../common/phone';
import { presentMe } from '../common/presenters';
import { PrismaService } from '../common/prisma.service';
import { ProvidersModule, } from '../providers/providers.module';
import { ProvidersService } from '../providers/providers.service';
import { StorageService } from '../storage/storage.service';

export class UpdateMeDto {
  @IsOptional()
  @Matches(NAME_PATTERN, { message: 'Prénom invalide' })
  firstName?: string;

  @IsOptional()
  @Matches(NAME_PATTERN, { message: 'Nom invalide' })
  lastName?: string;

  @IsOptional()
  @Matches(USERNAME_PATTERN, { message: "Nom d'utilisateur invalide" })
  username?: string;

  @IsOptional()
  @IsString()
  @Length(0, 20)
  whatsapp?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  communeId?: number;

  @IsOptional()
  @IsUrl({ require_tld: false })
  photoUrl?: string;
}

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly providers: ProvidersService,
    private readonly storage: StorageService,
  ) {}

  async update(user: User, dto: UpdateMeDto) {
    const data: Prisma.UserUncheckedUpdateInput = {
      firstName: dto.firstName?.trim(),
      lastName: dto.lastName?.trim(),
      username: dto.username,
      communeId: dto.communeId,
    };
    if (dto.whatsapp !== undefined) {
      if (dto.whatsapp === '') data.whatsapp = null;
      else {
        const wa = normalizeAlgerianMobile(dto.whatsapp);
        if (!wa) fail(HttpStatus.BAD_REQUEST, 'INVALID_PHONE', 'Numéro WhatsApp invalide');
        data.whatsapp = wa;
      }
    }
    if (dto.photoUrl !== undefined) {
      if (!this.storage.isOwnMediaUrl(dto.photoUrl)) {
        fail(HttpStatus.BAD_REQUEST, 'INVALID_IMAGE_URL', 'La photo doit être envoyée via /v1/uploads/images');
      }
      data.photoUrl = dto.photoUrl;
    }
    if (dto.communeId !== undefined) {
      const commune = await this.prisma.commune.findUnique({ where: { id: dto.communeId } });
      if (!commune) fail(HttpStatus.BAD_REQUEST, 'INVALID_COMMUNE', 'Commune invalide');
    }
    try {
      return presentMe(await this.prisma.user.update({ where: { id: user.id }, data }));
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        fail(HttpStatus.CONFLICT, 'USERNAME_TAKEN', "Ce nom d'utilisateur est déjà pris");
      }
      throw e;
    }
  }

  /**
   * Suppression définitive du compte (demandée par l'utilisateur, exigée par Apple) :
   * données personnelles anonymisées, sessions coupées, boutiques, annonces et
   * profil retirés, cartes d'identité effacées. Le numéro peut se réinscrire.
   */
  async eraseAccount(userId: string) {
    const provider = await this.prisma.serviceProvider.findUnique({ where: { userId } });
    if (provider) await this.providers.deleteDocuments(provider.id);
    const now = new Date();
    const short = userId.slice(0, 8);
    await this.prisma.$transaction([
      this.prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: now } }),
      this.prisma.listing.updateMany({ where: { shop: { ownerId: userId }, deletedAt: null }, data: { deletedAt: now } }),
      this.prisma.shop.updateMany({
        where: { ownerId: userId },
        data: { deletedAt: now, phone: '', whatsapp: null, address: null },
      }),
      this.prisma.serviceProvider.updateMany({
        where: { userId },
        data: { deletedAt: now, phone: '', whatsapp: null, address: null, firstName: '-', lastName: '-' },
      }),
      this.prisma.user.update({
        where: { id: userId },
        data: {
          phone: `deleted:${userId}`,
          whatsapp: null,
          username: `supprime_${short}`,
          firstName: 'Compte',
          lastName: 'supprimé',
          photoUrl: null,
          deletedAt: now,
        },
      }),
    ]);
    return { ok: true };
  }
}

@Controller('v1/me')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  me(@CurrentUser() user: User) {
    return presentMe(user);
  }

  @Patch()
  update(@CurrentUser() user: User, @Body() dto: UpdateMeDto) {
    return this.users.update(user, dto);
  }

  @Delete()
  remove(@CurrentUser() user: User) {
    return this.users.eraseAccount(user.id);
  }
}

@Module({
  imports: [ProvidersModule],
  controllers: [UsersController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
