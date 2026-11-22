import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class PaginationDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1)
  page?: number = 1;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100)
  pageSize?: number = 20;

  @IsOptional() @IsString()
  q?: string;

  @IsOptional() @IsString()
  sortBy?: string;

  @IsOptional() @IsString()
  sortDir?: 'asc' | 'desc' = 'desc';
}

export const pageArgs = (p: { page?: number | string; pageSize?: number | string }) => {
  const page = Math.max(parseInt(String(p.page ?? 1), 10) || 1, 1);
  const pageSize = Math.min(Math.max(parseInt(String(p.pageSize ?? 20), 10) || 20, 1), 100);
  return { skip: (page - 1) * pageSize, take: pageSize, page, pageSize };
};

/** Spread-safe page args for Prisma (only skip/take). */
export const spreadPage = (p: { page?: number | string; pageSize?: number | string }) => {
  const a = pageArgs(p);
  return { skip: a.skip, take: a.take };
};
