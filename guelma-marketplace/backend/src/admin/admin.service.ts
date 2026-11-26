import { HttpStatus, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Prisma } from '@prisma/client';
import { loadConfig } from '../common/config';
import { verifyPassword, verifyTotp } from '../common/crypto';
import { fail } from '../common/errors';
import { PrismaService } from '../common/prisma.service';
import { ProvidersService } from '../providers/providers.service';
import { UsersService } from '../users/users.module';

export type Scope = 'active' | 'deleted' | 'all';

export const scopeWhere = (scope: Scope = 'active') =>
  scope === 'deleted' ? { deletedAt: { not: null } } : scope === 'all' ? {} : { deletedAt: null };

@Injectable()
export class AdminAuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async login(email: string, password: string, code: string) {
    const admin = await this.prisma.adminUser.findUnique({ where: { email: email.toLowerCase() } });
    // Même réponse dans tous les cas d'échec : on ne révèle pas si l'email existe.
    const ok = Boolean(admin?.active && verifyPassword(password, admin.passwordHash) && verifyTotp(admin.totpSecret, code));
    if (!admin || !ok) fail(HttpStatus.UNAUTHORIZED, 'ADMIN_LOGIN_FAILED', 'Identifiants ou code 2FA incorrects');
    const token = await this.jwt.signAsync(
      { sub: admin.id, typ: 'admin' },
      { secret: loadConfig().jwtAdminSecret, expiresIn: '8h' },
    );
    return { token, expiresInSeconds: 8 * 3600, admin: { id: admin.id, email: admin.email, role: admin.role } };
  }
}

/**
 * Tâches de maintenance : effacement définitif des éléments supprimés depuis plus
 * de SOFT_DELETE_RETENTION_DAYS jours (corbeille de 30 jours), et des codes OTP périmés.
 */
@Injectable()
export class MaintenanceService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('Maintenance');
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly prisma: PrismaService,
    private readonly providers: ProvidersService,
    private readonly users: UsersService,
  ) {}

  onModuleInit() {
    if (loadConfig().env === 'test') return;
    this.timer = setInterval(() => {
      this.purge().catch((e) => this.logger.error(`Échec de la purge : ${String(e)}`));
    }, 6 * 3600 * 1000);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async purge(now = new Date()) {
    const limit = new Date(now.getTime() - loadConfig().softDeleteRetentionDays * 24 * 3600 * 1000);
    const old = { deletedAt: { lt: limit } };

    const listings = await this.prisma.listing.deleteMany({ where: old });

    const shops = await this.prisma.shop.findMany({ where: old, select: { id: true } });
    const shopIds = shops.map((s) => s.id);
    if (shopIds.length) {
      await this.prisma.$transaction([
        this.prisma.review.deleteMany({ where: { shopId: { in: shopIds } } }),
        this.prisma.listing.deleteMany({ where: { shopId: { in: shopIds } } }),
        this.prisma.shop.deleteMany({ where: { id: { in: shopIds } } }),
      ]);
    }

    const providers = await this.prisma.serviceProvider.findMany({ where: old, select: { id: true } });
    for (const p of providers) {
      await this.providers.deleteDocuments(p.id);
      await this.prisma.$transaction([
        this.prisma.review.deleteMany({ where: { providerId: p.id } }),
        this.prisma.serviceProvider.delete({ where: { id: p.id } }),
      ]);
    }

    // Comptes mis à la corbeille par l'admin : anonymisés à la fin du délai.
    const users = await this.prisma.user.findMany({
      where: { ...old, NOT: { phone: { startsWith: 'deleted:' } } },
      select: { id: true },
    });
    for (const u of users) await this.users.eraseAccount(u.id);

    const otps = await this.prisma.otpCode.deleteMany({
      where: { createdAt: { lt: new Date(now.getTime() - 24 * 3600 * 1000) } },
    });
    const tokens = await this.prisma.refreshToken.deleteMany({ where: { expiresAt: { lt: now } } });

    const summary = {
      listings: listings.count,
      shops: shopIds.length,
      providers: providers.length,
      users: users.length,
      otpCodes: otps.count,
      refreshTokens: tokens.count,
    };
    this.logger.log(`Purge : ${JSON.stringify(summary)}`);
    return summary;
  }
}

export function containsAny(fields: string[], term?: string) {
  if (!term) return {};
  return {
    OR: fields.map((f) => ({ [f]: { contains: term.trim(), mode: Prisma.QueryMode.insensitive } })),
  };
}
