import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Injectable,
  Module,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ContactChannel, User } from '@prisma/client';
import { IsEnum } from 'class-validator';
import { CurrentUser } from '../common/auth';
import { loadConfig } from '../common/config';
import { fail, forbidden, notFound } from '../common/errors';
import { whatsappLink } from '../common/phone';
import { PrismaService } from '../common/prisma.service';
import { visibleListingWhere } from '../listings/listings.service';
import { visibleProviderWhere } from '../providers/providers.service';
import { visibleShopWhere } from '../shops/shops.service';

class ContactDto {
  @IsEnum(ContactChannel)
  channel: ContactChannel;
}

/**
 * Révèle le numéro (et l'adresse) d'un vendeur ou d'un prestataire à un utilisateur
 * connecté. Chaque révélation est enregistrée : elle autorise ensuite l'avis, et une
 * limite quotidienne empêche des robots de copier tous les numéros.
 */
@Injectable()
export class ContactService {
  constructor(private readonly prisma: PrismaService) {}

  private async checkLimitAndBlocks(viewer: User, ownerId: string) {
    const since = new Date(Date.now() - 24 * 3600 * 1000);
    const count = await this.prisma.contactEvent.count({ where: { userId: viewer.id, createdAt: { gte: since } } });
    if (count >= loadConfig().contactDailyLimit) {
      fail(HttpStatus.TOO_MANY_REQUESTS, 'CONTACT_LIMIT', 'Limite de contacts atteinte pour aujourd’hui');
    }
    const block = await this.prisma.block.findFirst({
      where: {
        OR: [
          { blockerId: ownerId, blockedId: viewer.id },
          { blockerId: viewer.id, blockedId: ownerId },
        ],
      },
    });
    if (block) forbidden('Contact impossible avec cet utilisateur');
  }

  private result(phone: string, whatsapp: string | null, address: string | null, message: string) {
    const wa = whatsapp ?? phone;
    return { phone, whatsapp: wa, whatsappUrl: whatsappLink(wa, message), callUrl: `tel:${phone}`, address };
  }

  async listing(viewer: User, id: string, channel: ContactChannel) {
    const listing = await this.prisma.listing.findFirst({
      where: { AND: [visibleListingWhere(), { id }] },
      include: { shop: true },
    });
    if (!listing) return notFound('Annonce');
    if (listing.shop.ownerId !== viewer.id) {
      await this.checkLimitAndBlocks(viewer, listing.shop.ownerId);
      await this.prisma.contactEvent.create({
        data: { userId: viewer.id, channel, listingId: id, shopId: listing.shopId },
      });
    }
    return this.result(
      listing.shop.phone,
      listing.shop.whatsapp,
      listing.shop.address,
      `Bonjour, je suis intéressé(e) par votre annonce « ${listing.title} ».`,
    );
  }

  async shop(viewer: User, id: string, channel: ContactChannel) {
    const shop = await this.prisma.shop.findFirst({ where: { id, ...visibleShopWhere } });
    if (!shop) return notFound('Boutique');
    if (shop.ownerId !== viewer.id) {
      await this.checkLimitAndBlocks(viewer, shop.ownerId);
      await this.prisma.contactEvent.create({ data: { userId: viewer.id, channel, shopId: id } });
    }
    return this.result(shop.phone, shop.whatsapp, shop.address, `Bonjour, je vous contacte au sujet de votre boutique « ${shop.name} ».`);
  }

  async provider(viewer: User, id: string, channel: ContactChannel) {
    const provider = await this.prisma.serviceProvider.findFirst({
      where: { AND: [visibleProviderWhere(), { id }] },
      include: { category: true },
    });
    if (!provider) return notFound('Prestataire');
    if (provider.userId !== viewer.id) {
      await this.checkLimitAndBlocks(viewer, provider.userId);
      await this.prisma.contactEvent.create({ data: { userId: viewer.id, channel, providerId: id } });
    }
    return this.result(
      provider.phone,
      provider.whatsapp,
      provider.address,
      `Bonjour, j'ai besoin de vos services (${provider.category.nameFr}).`,
    );
  }
}

@Controller('v1/contact')
export class ContactController {
  constructor(private readonly contact: ContactService) {}

  @Post('listings/:id')
  @HttpCode(200)
  listing(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ContactDto) {
    return this.contact.listing(user, id, dto.channel);
  }

  @Post('shops/:id')
  @HttpCode(200)
  shop(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ContactDto) {
    return this.contact.shop(user, id, dto.channel);
  }

  @Post('providers/:id')
  @HttpCode(200)
  provider(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ContactDto) {
    return this.contact.provider(user, id, dto.channel);
  }
}

@Module({ controllers: [ContactController], providers: [ContactService] })
export class ContactModule {}
