import { Body, Controller, HttpCode, Module, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { User } from '@prisma/client';
import { CurrentUser, Public } from '../common/auth';
import { ChangePasswordDto, LoginDto, RefreshDto, RegisterDto } from './auth.dto';
import { AuthService } from './auth.service';

@Controller('v1/auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  /** Inscription : prénom, nom, téléphone, adresse, mot de passe. */
  @Post('register')
  @Public()
  // Limite par IP volontairement large : les opérateurs mobiles algériens font partager
  // une même adresse IP à de nombreux abonnés (CGNAT).
  @Throttle({ default: { limit: 30, ttl: 3_600_000 } })
  register(@Body() dto: RegisterDto) {
    return this.auth.register(dto);
  }

  /**
   * Connexion : téléphone et mot de passe. La vraie protection est le blocage du compte
   * après 5 échecs ; la limite par IP reste large à cause du partage d'IP (CGNAT).
   */
  @Post('login')
  @Public()
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  login(@Body() dto: LoginDto) {
    return this.auth.login(dto.phone, dto.password);
  }

  @Post('refresh')
  @Public()
  @HttpCode(200)
  refresh(@Body() dto: RefreshDto) {
    return this.auth.refresh(dto.refreshToken);
  }

  @Post('logout')
  @Public()
  @HttpCode(200)
  logout(@Body() dto: RefreshDto) {
    return this.auth.logout(dto.refreshToken);
  }

  @Post('password')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  changePassword(@CurrentUser() user: User, @Body() dto: ChangePasswordDto) {
    return this.auth.changePassword(user, dto.currentPassword, dto.newPassword);
  }
}

@Module({ controllers: [AuthController], providers: [AuthService], exports: [AuthService] })
export class AuthModule {}
