import { Injectable } from '@nestjs/common';
import { AdminUser, Prisma } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';

// Champs jamais copiés dans le journal (ni leur valeur, ni leur nom).
const SECRET_FIELDS = new Set(['passwordHash', 'totpSecret', 'tokenHash', 'failedLogins', 'lockedUntil']);

function scrub(value: unknown): Prisma.InputJsonValue | undefined {
  if (value === undefined || value === null) return undefined;
  return JSON.parse(
    JSON.stringify(value, (key, v) => (SECRET_FIELDS.has(key) ? undefined : v)),
  ) as Prisma.InputJsonValue;
}

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async log(
    admin: AdminUser,
    action: string,
    targetType: string,
    targetId: string | null,
    details: { before?: unknown; after?: unknown; ip?: string } = {},
  ) {
    await this.prisma.auditLog.create({
      data: {
        adminId: admin.id,
        action,
        targetType,
        targetId,
        before: scrub(details.before),
        after: scrub(details.after),
        ip: details.ip ?? null,
      },
    });
  }
}
