import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUrl,
  Length,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { Availability, ServicePriceMode } from '@prisma/client';
import { NAME_PATTERN } from '../auth/auth.dto';
import { PageQuery } from '../common/pagination';

export class CreateProviderDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  categoryId: number;

  @IsOptional()
  @Matches(NAME_PATTERN, { message: 'Prénom invalide' })
  firstName?: string;

  @IsOptional()
  @Matches(NAME_PATTERN, { message: 'Nom invalide' })
  lastName?: string;

  @IsOptional()
  @IsString()
  @Length(2, 60)
  businessName?: string;

  @IsString()
  @Length(9, 20)
  phone: string;

  @IsOptional()
  @IsString()
  @Length(9, 20)
  whatsapp?: string;

  @IsOptional()
  @IsString()
  @Length(3, 200)
  address?: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  communeId: number;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(40)
  @Type(() => Number)
  @IsInt({ each: true })
  servedCommuneIds: number[];

  @IsString()
  @Length(10, 2000)
  description: string;

  @IsOptional()
  @IsEnum(ServicePriceMode)
  priceMode?: ServicePriceMode;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100_000_000)
  price?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(70)
  yearsExperience?: number;

  @IsOptional()
  @IsObject()
  attributes?: Record<string, unknown>;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(8)
  @IsUrl({ require_tld: false }, { each: true })
  images?: string[];
}

export class UpdateProviderDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  categoryId?: number;

  @IsOptional()
  @Matches(NAME_PATTERN, { message: 'Prénom invalide' })
  firstName?: string;

  @IsOptional()
  @Matches(NAME_PATTERN, { message: 'Nom invalide' })
  lastName?: string;

  @IsOptional()
  @IsString()
  @Length(0, 60)
  businessName?: string;

  @IsOptional()
  @IsString()
  @Length(9, 20)
  phone?: string;

  @IsOptional()
  @IsString()
  @Length(0, 20)
  whatsapp?: string;

  @IsOptional()
  @IsString()
  @Length(0, 200)
  address?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  communeId?: number;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(40)
  @Type(() => Number)
  @IsInt({ each: true })
  servedCommuneIds?: number[];

  @IsOptional()
  @IsString()
  @Length(10, 2000)
  description?: string;

  @IsOptional()
  @IsEnum(ServicePriceMode)
  priceMode?: ServicePriceMode;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100_000_000)
  price?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(70)
  yearsExperience?: number;

  @IsOptional()
  @IsObject()
  attributes?: Record<string, unknown>;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(8)
  @IsUrl({ require_tld: false }, { each: true })
  images?: string[];
}

export class AvailabilityDto {
  @IsEnum(Availability)
  availability: Availability;
}

export class SearchProvidersQuery extends PageQuery {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  categoryId?: number;

  /** Commune où le client a besoin du service : prestataires qui la desservent. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  communeId?: number;

  @IsOptional()
  @IsEnum(Availability)
  availability?: Availability;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  q?: string;
}
