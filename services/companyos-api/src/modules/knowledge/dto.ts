import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

export class ListDocsDto {
  @IsOptional() @IsString() @MaxLength(60)
  category?: string;

  @IsOptional() @IsString() @MaxLength(200)
  q?: string;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1)
  page?: number = 1;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100)
  pageSize?: number = 20;
}

export class CreateDocDto {
  @IsString() @MinLength(1) @MaxLength(200)
  title!: string;

  @IsString() @MinLength(1) @MaxLength(60)
  category!: string;

  @IsOptional() @IsString() @MaxLength(50000)
  body?: string;

  @IsOptional() @IsString() @MaxLength(40)
  accessLevel?: string;
}

export class UpdateDocDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(200)
  title?: string;

  @IsOptional() @IsString() @MaxLength(60)
  category?: string;

  @IsOptional() @IsString() @MaxLength(50000)
  body?: string;

  @IsOptional() @IsString() @MaxLength(40)
  accessLevel?: string;
}

export class SearchQueryDto {
  @IsOptional() @IsString() @MaxLength(200)
  q?: string;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100)
  pageSize?: number = 50;
}
