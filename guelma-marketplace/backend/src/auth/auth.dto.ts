import { IsString, Length, Matches } from 'class-validator';

export const NAME_PATTERN = /^\p{L}[\p{L}\s'’-]{0,49}$/u;
export const USERNAME_PATTERN = /^[a-z0-9_.]{3,30}$/;

export class RequestOtpDto {
  @IsString()
  @Length(9, 20)
  phone: string;
}

export class VerifyOtpDto {
  @IsString()
  @Length(9, 20)
  phone: string;

  @Matches(/^\d{6}$/, { message: 'Le code contient 6 chiffres' })
  code: string;
}

export class RegisterDto {
  @IsString()
  @Length(10, 2000)
  registrationToken: string;

  @Matches(NAME_PATTERN, { message: 'Prénom invalide' })
  firstName: string;

  @Matches(NAME_PATTERN, { message: 'Nom invalide' })
  lastName: string;

  @Matches(USERNAME_PATTERN, {
    message: "Nom d'utilisateur : 3 à 30 caractères, minuscules, chiffres, point ou tiret bas",
  })
  username: string;
}

export class RefreshDto {
  @IsString()
  @Length(20, 200)
  refreshToken: string;
}
