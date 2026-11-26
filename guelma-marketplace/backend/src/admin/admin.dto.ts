import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Min,
} from 'class-validator';
import {
  CategoryKind,
  ListingStatus,
  Moderation,
  RecordStatus,
  ReportStatus,
  UserStatus,
  VerificationStatus,
} from '@prisma/client';
import { NAME_PATTERN, USERNAME_PATTERN } from '../auth/auth.dto';
import { PageQuery } from '../common/pagination';
import { UpdateListingDto } from '../listings/listings.dto';
import { UpdateProviderDto } from '../providers/providers.dto';
import { CreateShopDto, UpdateShopDto } from '../shops/shops.dto';

export class AdminLoginDto {
  @IsEmail()
  email: string;

  @IsString()
  @Length(12, 200)
  password: string;

  @Matches(/^\d{6}$/)
  totp: string;
}

export class AdminListQuery extends PageQuery {
  @IsOptional()
  @IsString()
  @Length(1, 100)
  q?: string;

  /** "active" (défaut), "deleted" (corbeille) ou "all". */
  @IsOptional()
  @IsEnum(['active', 'deleted', 'all'])
  scope?: 'active' | 'deleted' | 'all';

  @IsOptional()
  @IsString()
  status?: string;
}

export class AdminCreateUserDto {
  @IsString()
  @Length(9, 20)
  phone: string;

  @Matches(NAME_PATTERN)
  firstName: string;

  @Matches(NAME_PATTERN)
  lastName: string;

  @Matches(USERNAME_PATTERN)
  username: string;
}

export class AdminUpdateUserDto {
  @IsOptional()
  @Matches(NAME_PATTERN)
  firstName?: string;

  @IsOptional()
  @Matches(NAME_PATTERN)
  lastName?: string;

  @IsOptional()
  @Matches(USERNAME_PATTERN)
  username?: string;

  @IsOptional()
  @IsEnum(UserStatus)
  status?: UserStatus;
}

export class AdminCreateShopDto extends CreateShopDto {
  @IsUUID()
  ownerId: string;
}

export class AdminUpdateShopDto extends UpdateShopDto {
  @IsOptional()
  @IsEnum(RecordStatus)
  status?: RecordStatus;
}

export class AdminUpdateListingDto extends UpdateListingDto {
  @IsOptional()
  @IsEnum(Moderation)
  moderation?: Moderation;

  @IsOptional()
  @IsBoolean()
  featured?: boolean;

  @IsOptional()
  @IsEnum(ListingStatus)
  status?: ListingStatus;
}

export class AdminUpdateProviderDto extends UpdateProviderDto {
  @IsOptional()
  @IsEnum(RecordStatus)
  status?: RecordStatus;

  @IsOptional()
  @IsEnum(Moderation)
  moderation?: Moderation;
}

export class VerifyProviderDto {
  @IsEnum([VerificationStatus.VERIFIED, VerificationStatus.REJECTED])
  decision: 'VERIFIED' | 'REJECTED';

  @IsOptional()
  @IsString()
  @Length(3, 300)
  reason?: string;

  /** Recommandé : effacer la carte après validation, en ne gardant que le statut. */
  @IsOptional()
  @IsBoolean()
  deleteDocuments?: boolean;
}

export class CategoryDto {
  @IsEnum(CategoryKind)
  kind: CategoryKind;

  @Matches(/^[a-z0-9-]{2,60}$/)
  slug: string;

  @IsString()
  @Length(2, 60)
  nameFr: string;

  @IsString()
  @Length(2, 60)
  nameAr: string;

  @IsOptional()
  @IsString()
  @Length(0, 60)
  icon?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  position?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  parentId?: number;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsBoolean()
  requiresIdentity?: boolean;
}

export class UpdateCategoryDto {
  @IsOptional()
  @IsString()
  @Length(2, 60)
  nameFr?: string;

  @IsOptional()
  @IsString()
  @Length(2, 60)
  nameAr?: string;

  @IsOptional()
  @IsString()
  @Length(0, 60)
  icon?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  position?: number;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsBoolean()
  requiresIdentity?: boolean;
}

export class CommuneDto {
  @IsString()
  @Length(2, 60)
  nameFr: string;

  @IsString()
  @Length(2, 60)
  nameAr: string;
}

export class UpdateReportDto {
  @IsEnum(ReportStatus)
  status: ReportStatus;
}

export class ModerationDto {
  @IsEnum(Moderation)
  moderation: Moderation;
}
