import {
  Body,
  Controller,
  Delete,
  Get,
  Module,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import type { User } from '@prisma/client';
import { CurrentUser, OptionalAuth, Public } from '../common/auth';
import { MAX_UPLOAD_BYTES } from '../storage/storage.service';
import { AvailabilityDto, CreateProviderDto, SearchProvidersQuery, UpdateProviderDto } from './providers.dto';
import { ProvidersService } from './providers.service';

@Controller('v1/providers')
export class ProvidersController {
  constructor(private readonly providers: ProvidersService) {}

  /** Liste des prestataires d'un métier, par exemple les plombiers disponibles. */
  @Get()
  @OptionalAuth()
  search(@Query() q: SearchProvidersQuery, @CurrentUser() user?: User) {
    return this.providers.search(q, user);
  }

  /** Devenir prestataire : inscription d'un artisan, chauffeur, déménageur… */
  @Post()
  create(@CurrentUser() user: User, @Body() dto: CreateProviderDto) {
    return this.providers.create(user, dto);
  }

  @Get('me')
  me(@CurrentUser() user: User) {
    return this.providers.me(user);
  }

  @Patch('me')
  update(@CurrentUser() user: User, @Body() dto: UpdateProviderDto) {
    return this.providers.update(user, dto);
  }

  @Patch('me/availability')
  availability(@CurrentUser() user: User, @Body() dto: AvailabilityDto) {
    return this.providers.setAvailability(user, dto.availability);
  }

  @Delete('me')
  remove(@CurrentUser() user: User) {
    return this.providers.remove(user);
  }

  /** Carte nationale d'identité, obligatoire pour le transport de marchandises. */
  @Post('me/identity')
  @Throttle({ default: { limit: 5, ttl: 3_600_000 } })
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'front', maxCount: 1 },
        { name: 'back', maxCount: 1 },
      ],
      { limits: { fileSize: MAX_UPLOAD_BYTES, files: 2 } },
    ),
  )
  identity(
    @CurrentUser() user: User,
    @UploadedFiles() files: { front?: Express.Multer.File[]; back?: Express.Multer.File[] } = {},
  ) {
    return this.providers.uploadIdentity(user, {
      front: files.front?.[0]?.buffer,
      back: files.back?.[0]?.buffer,
    });
  }

  @Get(':id')
  @Public()
  one(@Param('id', ParseUUIDPipe) id: string) {
    return this.providers.publicProvider(id);
  }
}

@Module({ controllers: [ProvidersController], providers: [ProvidersService], exports: [ProvidersService] })
export class ProvidersModule {}
