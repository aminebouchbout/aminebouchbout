import { HttpStatus, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Prisma, User } from '@prisma/client';
import { loadConfig } from '../common/config';
import { hashPassword, randomToken, sha256, verifyPassword } from '../common/crypto';
import { fail } from '../common/errors';
import { normalizeAlgerianMobile } from '../common/phone';
import { presentMe } from '../common/presenters';
import { PrismaService } from '../common/prisma.service';
import { RegisterDto } from './auth.dto';

const REFRESH_TTL_MS = 30 * 24 * 3600 * 1000;
const MAX_FAILED_LOGINS = 5;
const LOCK_MS = 15 * 60 * 1000;

// Hachage factice : la vérification prend le même temps, que le numéro existe ou non.
const DUMMY_HASH = hashPassword('mot-de-passe-factice-pour-le-temps-constant');

/** Mots de passe trop faibles refusés, quelle que soit leur longueur. */
const WEAK = new Set(['12345678', '123456789', '1234567890', '00000000', '11111111', 'password', 'motdepasse', 'azertyui', 'qwertyui', 'guelma123']);

export function checkPasswordStrength(password: string, phone?: string) {
  // Le numéro lui-même est refusé, sous sa forme locale (0551…) comme internationale (213551…).
  const intl = phone?.replace(/\D/g, '') ?? '';
  const local = intl.startsWith('213') ? `0${intl.slice(3)}` : intl;
  const isPhone = /^\d+$/.test(password) && intl.length > 0 && (intl.endsWith(password) || local === password);
  if (WEAK.has(password.toLowerCase()) || /^(.)\1+$/.test(password) || isPhone) {
    fail(HttpStatus.BAD_REQUEST, 'WEAK_PASSWORD', 'Mot de passe trop simple, choisissez-en un autre');
  }
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  private phoneOrFail(raw: string): string {
    const phone = normalizeAlgerianMobile(raw);
    if (!phone) fail(HttpStatus.BAD_REQUEST, 'INVALID_PHONE', 'Numéro de mobile algérien invalide');
    return phone;
  }

  async register(dto: RegisterDto) {
    const phone = this.phoneOrFail(dto.phone);
    checkPasswordStrength(dto.password, phone);
    try {
      const user = await this.prisma.user.create({
        data: {
          phone,
          firstName: dto.firstName.trim(),
          lastName: dto.lastName.trim(),
          address: dto.address.trim(),
          passwordHash: hashPassword(dto.password),
        },
      });
      return { ...(await this.issueTokens(user)), user: presentMe(user) };
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        fail(HttpStatus.CONFLICT, 'PHONE_TAKEN', 'Ce numéro a déjà un compte : connectez-vous');
      }
      throw e;
    }
  }

  async login(rawPhone: string, password: string) {
    const phone = normalizeAlgerianMobile(rawPhone);
    const user = phone ? await this.prisma.user.findUnique({ where: { phone } }) : null;
    if (user?.lockedUntil && user.lockedUntil > new Date()) {
      fail(HttpStatus.TOO_MANY_REQUESTS, 'ACCOUNT_LOCKED', 'Trop d’essais : réessayez dans 15 minutes');
    }
    const ok = verifyPassword(password, user?.passwordHash ?? DUMMY_HASH) && Boolean(user);
    if (!user || !ok) {
      if (user) {
        const failed = user.failedLogins + 1;
        await this.prisma.user.update({
          where: { id: user.id },
          data: failed >= MAX_FAILED_LOGINS
            ? { failedLogins: 0, lockedUntil: new Date(Date.now() + LOCK_MS) }
            : { failedLogins: failed },
        });
      }
      // Même message que le numéro existe ou non : on ne révèle pas qui a un compte.
      return fail(HttpStatus.UNAUTHORIZED, 'INVALID_CREDENTIALS', 'Numéro ou mot de passe incorrect');
    }
    this.assertActive(user);
    const fresh = await this.prisma.user.update({
      where: { id: user.id },
      data: { failedLogins: 0, lockedUntil: null },
    });
    return { ...(await this.issueTokens(fresh)), user: presentMe(fresh) };
  }

  async changePassword(user: User, currentPassword: string, newPassword: string) {
    if (!verifyPassword(currentPassword, user.passwordHash)) {
      fail(HttpStatus.BAD_REQUEST, 'INVALID_CREDENTIALS', 'Mot de passe actuel incorrect');
    }
    checkPasswordStrength(newPassword, user.phone);
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: user.id }, data: { passwordHash: hashPassword(newPassword) } }),
      // Les autres appareils sont déconnectés.
      this.prisma.refreshToken.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } }),
    ]);
    return this.issueTokens(user);
  }

  async refresh(refreshToken: string) {
    const tokenHash = sha256(refreshToken);
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });
    if (!stored) return fail(HttpStatus.UNAUTHORIZED, 'UNAUTHORIZED', 'Session expirée');
    if (stored.revokedAt) {
      // Un jeton déjà utilisé revient : probable vol. On coupe toutes les sessions.
      await this.prisma.refreshToken.updateMany({
        where: { userId: stored.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      return fail(HttpStatus.UNAUTHORIZED, 'UNAUTHORIZED', 'Session expirée');
    }
    if (stored.expiresAt < new Date()) return fail(HttpStatus.UNAUTHORIZED, 'UNAUTHORIZED', 'Session expirée');
    this.assertActive(stored.user);
    await this.prisma.refreshToken.update({ where: { id: stored.id }, data: { revokedAt: new Date() } });
    return this.issueTokens(stored.user);
  }

  async logout(refreshToken: string) {
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash: sha256(refreshToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { ok: true };
  }

  private assertActive(user: User): void {
    if (user.deletedAt || user.status !== 'ACTIVE') {
      fail(HttpStatus.FORBIDDEN, 'ACCOUNT_DISABLED', 'Ce compte est suspendu ou désactivé');
    }
  }

  private async issueTokens(user: User) {
    const accessToken = await this.jwt.signAsync(
      { sub: user.id, typ: 'access' },
      { secret: loadConfig().jwtAccessSecret, expiresIn: '15m' },
    );
    const refreshToken = randomToken(48);
    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: sha256(refreshToken),
        expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
      },
    });
    return { accessToken, refreshToken, accessExpiresInSeconds: 900 };
  }
}
