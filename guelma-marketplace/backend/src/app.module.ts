import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AdminModule } from './admin/admin.module';
import { AuthModule } from './auth/auth.module';
import { CatalogModule } from './catalog/catalog.module';
import { UserAuthGuard } from './common/auth';
import { HealthController } from './common/health';
import { PrismaModule } from './common/prisma.service';
import { ContactModule } from './contact/contact.module';
import { ListingsModule } from './listings/listings.module';
import { ProvidersModule } from './providers/providers.module';
import { ShopsModule } from './shops/shops.module';
import { SocialModule } from './social/social.module';
import { StorageModule } from './storage/storage.service';
import { UploadsModule } from './uploads/uploads.module';
import { UsersModule } from './users/users.module';

@Module({
  imports: [
    PrismaModule,
    StorageModule,
    JwtModule.register({ global: true }),
    // Limite générale : 120 requêtes par minute et par IP. En production avec
    // plusieurs serveurs, brancher le stockage Redis du throttler.
    ThrottlerModule.forRoot({
      throttlers: [{ name: 'default', ttl: 60_000, limit: 120 }],
      skipIf: () => process.env.NODE_ENV === 'test' && process.env.THROTTLE_IN_TESTS !== 'true',
    }),
    AuthModule,
    UsersModule,
    CatalogModule,
    ShopsModule,
    ListingsModule,
    ProvidersModule,
    ContactModule,
    SocialModule,
    UploadsModule,
    AdminModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: UserAuthGuard },
  ],
})
export class AppModule {}
