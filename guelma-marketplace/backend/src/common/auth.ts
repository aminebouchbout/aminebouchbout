import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  HttpStatus,
  Injectable,
  SetMetadata,
  UseGuards,
  applyDecorators,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { AdminRole, AdminUser, User } from '@prisma/client';
import type { Request } from 'express';
import { loadConfig } from './config';
import { fail } from './errors';
import { PrismaService } from './prisma.service';

const PUBLIC = 'auth:public';
const OPTIONAL = 'auth:optional';
const ADMIN = 'auth:admin';

/** Route accessible sans compte (mode visiteur). */
export const Public = () => SetMetadata(PUBLIC, true);
/** Route accessible sans compte, mais l'utilisateur est reconnu s'il est connecté. */
export const OptionalAuth = () => SetMetadata(OPTIONAL, true);

export interface AuthedRequest extends Request {
  user?: User;
  admin?: AdminUser;
}

export const CurrentUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest<AuthedRequest>().user,
);

export const CurrentAdmin = createParamDecorator(
  (_: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest<AuthedRequest>().admin,
);

function bearer(req: Request): string | undefined {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return undefined;
  return header.slice(7).trim() || undefined;
}

const unauthorized = (): never =>
  fail(HttpStatus.UNAUTHORIZED, 'UNAUTHORIZED', 'Connexion requise ou session expirée');

/**
 * Garde globale des utilisateurs de l'application mobile.
 * Par défaut toute route exige une connexion, sauf @Public / @OptionalAuth.
 * Le statut du compte est relu à chaque requête : un bannissement s'applique immédiatement.
 */
@Injectable()
export class UserAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const targets = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(ADMIN, targets)) return true;
    const isPublic = this.reflector.getAllAndOverride<boolean>(PUBLIC, targets);
    const optional = this.reflector.getAllAndOverride<boolean>(OPTIONAL, targets);
    if (isPublic) return true;

    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const token = bearer(req);
    if (!token) {
      if (optional) return true;
      return unauthorized();
    }
    const user = await this.resolve(token);
    if (!user) {
      if (optional) return true;
      return unauthorized();
    }
    req.user = user;
    return true;
  }

  private async resolve(token: string): Promise<User | null> {
    try {
      const payload = await this.jwt.verifyAsync<{ sub: string; typ: string }>(token, {
        secret: loadConfig().jwtAccessSecret,
      });
      if (payload.typ !== 'access') return null;
      const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
      if (!user || user.deletedAt || user.status !== 'ACTIVE') return null;
      return user;
    } catch {
      return null;
    }
  }
}

/** Garde du panneau admin : jeton admin distinct (autre secret, autre audience). */
@Injectable()
export class AdminAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const roles =
      this.reflector.getAllAndOverride<AdminRole[]>(ADMIN, [ctx.getHandler(), ctx.getClass()]) ?? [];
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const token = bearer(req);
    if (!token) return unauthorized();
    let payload: { sub: string; typ: string };
    try {
      payload = await this.jwt.verifyAsync(token, { secret: loadConfig().jwtAdminSecret });
    } catch {
      return unauthorized();
    }
    if (payload.typ !== 'admin') return unauthorized();
    const admin = await this.prisma.adminUser.findUnique({ where: { id: payload.sub } });
    if (!admin || !admin.active) return unauthorized();
    if (roles.length > 0 && !roles.includes(admin.role)) {
      fail(HttpStatus.FORBIDDEN, 'FORBIDDEN', 'Rôle admin insuffisant');
    }
    req.admin = admin;
    return true;
  }
}

/**
 * Réservé au panneau admin. Sans rôle précisé : super-admin et modérateur.
 * @AdminOnly('SUPER_ADMIN') : accès total réservé au super-admin.
 */
export const AdminOnly = (...roles: AdminRole[]) =>
  applyDecorators(SetMetadata(ADMIN, roles), UseGuards(AdminAuthGuard));

/** Variante pour les routes admin publiques (connexion) : ni garde utilisateur ni garde admin. */
export const AdminPublic = () => SetMetadata(ADMIN, []);
