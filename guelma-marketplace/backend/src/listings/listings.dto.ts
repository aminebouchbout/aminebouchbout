import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Length,
  Max,
  Min,
} from 'class-validator';
import { ListingCondition, ListingPriceMode, ListingStatus } from '@prisma/client';
import { PageQuery } from '../common/pagination';

export class CreateListingDto {
  @IsUUID()
  shopId: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  categoryId: number;

  @IsString()
  @Length(3, 100)
  title: string;

  @IsString()
  @Length(10, 3000)
  description: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1_000_000_000)
  price?: number;

  @IsOptional()
  @IsEnum(ListingPriceMode)
  priceMode?: ListingPriceMode;

  @IsOptional()
  @IsEnum(ListingCondition)
  condition?: ListingCondition;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  communeId: number;

  @IsOptional()
  @IsBoolean()
  urgent?: boolean;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(5)
  @IsUrl({ require_tld: false }, { each: true })
  images: string[];

  @IsOptional()
  @IsObject()
  attributes?: Record<string, unknown>;
}

export class UpdateListingDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  categoryId?: number;

  @IsOptional()
  @IsString()
  @Length(3, 100)
  title?: string;

  @IsOptional()
  @IsString()
  @Length(10, 3000)
  description?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1_000_000_000)
  price?: number;

  @IsOptional()
  @IsEnum(ListingPriceMode)
  priceMode?: ListingPriceMode;

  @IsOptional()
  @IsEnum(ListingCondition)
  condition?: ListingCondition;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  communeId?: number;

  @IsOptional()
  @IsBoolean()
  urgent?: boolean;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(5)
  @IsUrl({ require_tld: false }, { each: true })
  images?: string[];

  @IsOptional()
  @IsObject()
  attributes?: Record<string, unknown>;
}

export class ListingStatusDto {
  @IsEnum(ListingStatus)
  status: ListingStatus;
}

export class SearchListingsQuery extends PageQuery {
  @IsOptional()
  @IsString()
  @Length(1, 100)
  q?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  categoryId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  communeId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  minPrice?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  maxPrice?: number;

  @IsOptional()
  @IsEnum(ListingCondition)
  condition?: ListingCondition;

  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  urgent?: boolean;

  @IsOptional()
  @IsEnum(['recent', 'price_asc', 'price_desc'])
  sort?: 'recent' | 'price_asc' | 'price_desc';
}
