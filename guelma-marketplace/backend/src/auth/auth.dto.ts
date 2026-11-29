import { IsString, Length, Matches } from 'class-validator';

export const NAME_PATTERN = /^\p{L}[\p{L}\s'’-]{0,49}$/u;
export const PASSWORD_MIN = 8;

export class RegisterDto {
  @Matches(NAME_PATTERN, { message: 'Prénom invalide' })
  firstName: string;

  @Matches(NAME_PATTERN, { message: 'Nom invalide' })
  lastName: string;

  @IsString()
  @Length(9, 20)
  phone: string;

  @IsString()
  @Length(3, 200)
  address: string;

  @IsString()
  @Length(PASSWORD_MIN, 128, { message: `Mot de passe : ${PASSWORD_MIN} caractères minimum` })
  password: string;
}

export class LoginDto {
  @IsString()
  @Length(9, 20)
  phone: string;

  @IsString()
  @Length(1, 128)
  password: string;
}

export class RefreshDto {
  @IsString()
  @Length(20, 200)
  refreshToken: string;
}

export class ChangePasswordDto {
  @IsString()
  @Length(1, 128)
  currentPassword: string;

  @IsString()
  @Length(PASSWORD_MIN, 128, { message: `Mot de passe : ${PASSWORD_MIN} caractères minimum` })
  newPassword: string;
}
