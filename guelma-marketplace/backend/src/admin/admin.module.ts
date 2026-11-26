import { Module } from '@nestjs/common';
import { ListingsModule } from '../listings/listings.module';
import { ProvidersModule } from '../providers/providers.module';
import { ShopsModule } from '../shops/shops.module';
import { UsersModule } from '../users/users.module';
import { AdminAuthController, AdminController } from './admin.controller';
import { AdminAuthService, MaintenanceService } from './admin.service';
import { AuditService } from './audit.service';

@Module({
  imports: [ShopsModule, ListingsModule, ProvidersModule, UsersModule],
  controllers: [AdminAuthController, AdminController],
  providers: [AdminAuthService, AuditService, MaintenanceService],
  exports: [MaintenanceService],
})
export class AdminModule {}
