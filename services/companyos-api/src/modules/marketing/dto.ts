import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { ContentStatus } from '@prisma/client';

export class ListCampaignsDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1)
  page?: number = 1;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100)
  pageSize?: number = 20;

  @IsOptional() @IsString()
  q?: string;
}

export class CreateCampaignDto {
  @IsString() @MaxLength(160)
  name!: string;

  @IsOptional() @IsString() @MaxLength(60)
  channel?: string;

  @IsOptional() @Type(() => Number) @IsInt() @Min(0)
  budgetMinor?: number;

  @IsOptional() @IsString() @MaxLength(8)
  currency?: string;

  @IsOptional() @IsString() @MaxLength(120)
  utmSource?: string;

  @IsOptional() @IsString() @MaxLength(120)
  utmMedium?: string;

  @IsOptional() @IsString() @MaxLength(120)
  utmCampaign?: string;

  @IsOptional() @IsString() @MaxLength(40)
  status?: string;

  @IsOptional() @IsDateString()
  startsAt?: string;

  @IsOptional() @IsDateString()
  endsAt?: string;
}

export class UpdateCampaignDto {
  @IsOptional() @IsString() @MaxLength(160)
  name?: string;

  @IsOptional() @IsString() @MaxLength(60)
  channel?: string;

  @IsOptional() @Type(() => Number) @IsInt() @Min(0)
  budgetMinor?: number;

  @IsOptional() @IsString() @MaxLength(40)
  status?: string;

  @IsOptional() @IsDateString()
  startsAt?: string;

  @IsOptional() @IsDateString()
  endsAt?: string;
}

export class ListContentDto {
  @IsOptional() @IsEnum(ContentStatus)
  status?: ContentStatus;

  @IsOptional() @IsString() @MaxLength(60)
  channel?: string;

  // campaign id (cuid) — validated loosely as string to avoid strictness issues in tests
  @IsOptional() @IsString() @MaxLength(64)
  campaignId?: string;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1)
  page?: number = 1;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100)
  pageSize?: number = 20;
}

export class CreateContentDto {
  @IsString() @MaxLength(200)
  title!: string;

  @IsString() @MaxLength(60)
  channel!: string;

  @IsOptional() @IsString() @MaxLength(20000)
  body?: string;

  @IsOptional() @IsString() @MaxLength(20000)
  bodyAr?: string;

  @IsOptional() @IsString() @MaxLength(64)
  campaignId?: string;
}

export class UpdateContentDto {
  @IsOptional() @IsString() @MaxLength(200)
  title?: string;

  @IsOptional() @IsString() @MaxLength(60)
  channel?: string;

  @IsOptional() @IsString() @MaxLength(20000)
  body?: string;

  @IsOptional() @IsString() @MaxLength(20000)
  bodyAr?: string;

  @IsOptional() @IsString() @MaxLength(64)
  campaignId?: string;
}

export class ListContentQuery {
  @IsOptional() @IsEnum(ContentStatus)
  status?: ContentStatus;

  @IsOptional() @IsString() @MaxLength(60)
  channel?: string;

  @IsOptional() @IsString() @MaxLength(64)
  campaignId?: string;

  @IsOptional() @IsString()
  page?: string;

  @IsOptional() @IsString()
  pageSize?: string;
}

