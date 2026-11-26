import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Prisma, User } from '@prisma/client';
import { loadConfig } from '../common/config';
import { hmac, randomOtp, randomToken, safeEqualHex, sha256 } from '../common/crypto';
import { fail } from '../common/errors';
import { normalizeAlgerianMobile } from '../common/phone';
import { presentMe } from '../common/presenters';
import { PrismaService } from '../common/prisma.service';
import { RegisterDto } from './auth.dto';
import { SMS_SENDER, SmsSender } from './sms';

const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const OTP_WINDOW_MS = 10 * 60 * 1000;
const OTP_MAX_PER_WINDOW = 3;
const OTP_RESEND_DELAY_MS = 60 * 1000;
const REFRESH_TTL_MS = 30 * 24 * 3600 * 1000;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    @Inject(SMS_SENDER) private readonly sms: SmsSender,
  ) {}

  private phoneOrFail(raw: string): string {
    const phone = normalizeAlgerianMobile(raw);
    if (!phone) fail(HttpStatus.BAD_REQUEST, 'INVALID_PHONE', 'Numéro de mobile algérien invalide');
    return phone;
  }

  private otpHash(phone: string, code: string): string {
    return hmac(loadConfig().otpHmacSecret, `${phone}:${code}`);
  }

  async requestOtp(rawPhone: string) {
    const phone = this.phoneOrFail(rawPhone);
    const now = Date.now();
    const recent = await this.prisma.otpCode.findMany({
      where: { phone, createdAt: { gte: new Date(now - OTP_WINDOW_MS) } },
      orderBy: { createdAt: 'desc' },
    });
    if (recent.length >= OTP_MAX_PER_WINDOW) {
      fail(HttpStatus.TOO_MANY_REQUESTS, 'OTP_TOO_MANY', 'Trop de codes demandés, réessayez dans 10 minutes');
    }
    if (recent[0] && now - recent[0].createdAt.getTime() < OTP_RESEND_DELAY_MS) {
      fail(HttpStatus.TOO_MANY_REQUESTS, 'OTP_WAIT', 'Attendez une minute avant de redemander un code');
    }
    const code = randomOtp();
    await this.prisma.otpCode.create({
      data: { phone, codeHash: this.otpHash(phone, code), expiresAt: new Date(now + OTP_TTL_MS) },
    });
    await this.sms.send(phone, `Votre code de connexion : ${code}. Ne le partagez avec personne.`);
    return {
      sent: true,
      expiresInSeconds: OTP_TTL_MS / 1000,
      ...(loadConfig().otpDevEcho ? { devCode: code } : {}),
    };
  }

  async verifyOtp(rawPhone: string, code: string) {
    const phone = this.phoneOrFail(rawPhone);
    const otp = await this.prisma.otpCode.findFirst({
      where: { phone, consumedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
    });
    if (!otp) fail(HttpStatus.BAD_REQUEST, 'OTP_INVALID', 'Code invalide ou expiré');
    if (otp.attempts >= OTP_MAX_ATTEMPTS) {
      fail(HttpStatus.TOO_MANY_REQUESTS, 'OTP_LOCKED', 'Trop d’essais, demandez un nouveau code');
    }
    // Incrément atomique : deux requêtes simultanées ne peuvent pas contourner la limite.
    const updated = await this.prisma.otpCode.updateMany({
      where: { id: otp.id, attempts: { lt: OTP_MAX_ATTEMPTS }, consumedAt: null },
      data: { attempts: { increment: 1 } },
    });
    if (updated.count === 0) fail(HttpStatus.BAD_REQUEST, 'OTP_INVALID', 'Code invalide ou expiré');
    if (!safeEqualHex(this.otpHash(phone, code), otp.codeHash)) {
      fail(HttpStatus.BAD_REQUEST, 'OTP_INVALID', 'Code invalide ou expiré');
    }
    await this.prisma.otpCode.update({ where: { id: otp.id }, data: { consumedAt: new Date() } });

    const user = await this.prisma.user.findUnique({ where: { phone } });
    if (user) {
      this.assertActive(user);
      return { status: 'LOGGED_IN' as const, ...(await this.issueTokens(user)), user: presentMe(user) };
    }
    const registrationToken = await this.jwt.signAsync(
      { phone, typ: 'registration' },
      { secret: loadConfig().jwtRegistrationSecret, expiresIn: '15m' },
    );
    return { status: 'REGISTRATION_REQUIRED' as const, registrationToken };
  }

  async register(dto: RegisterDto) {
    let phone: string;
    try {
      const payload = await this.jwt.verifyAsync<{ phone: string; typ: string }>(dto.registrationToken, {
        secret: loadConfig().jwtRegistrationSecret,
      });
      if (payload.typ !== 'registration') throw new Error('typ');
      phone = payload.phone;
    } catch {
      return fail(HttpStatus.UNAUTHORIZED, 'REGISTRATION_EXPIRED', 'Vérification expirée, recommencez');
    }
    try {
      const user = await this.prisma.user.create({
        data: {
          phone,
          firstName: dto.firstName.trim(),
          lastName: dto.lastName.trim(),
          username: dto.username,
        },
      });
      return { status: 'LOGGED_IN' as const, ...(await this.issueTokens(user)), user: presentMe(user) };
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        const target = String((e.meta?.target as string[] | undefined)?.join(',') ?? '');
        if (target.includes('username')) {
          fail(HttpStatus.CONFLICT, 'USERNAME_TAKEN', "Ce nom d'utilisateur est déjà pris");
        }
        fail(HttpStatus.CONFLICT, 'PHONE_TAKEN', 'Ce numéro a déjà un compte');
      }
      throw e;
    }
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
