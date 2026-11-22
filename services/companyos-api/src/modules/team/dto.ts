import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class ListGoalsDto {
  @IsOptional() @IsString() @MaxLength(40)
  period?: string;
}

export class CreateGoalDto {
  @IsString() @MaxLength(200)
  title!: string;

  @IsString() @MaxLength(60)
  metric!: string; // REVENUE_RECEIVED | QUALIFIED_LEADS | ACTIVE_PROJECTS | DEALS_WON | INVOICED

  @IsOptional() @Type(() => Number) @IsInt() @Min(0)
  targetMinor?: number;

  @IsOptional() @Type(() => Number) @IsInt() @Min(0)
  targetCount?: number;

  @IsOptional() @IsString() @MaxLength(8)
  currency?: string;

  @IsString() @MaxLength(40)
  period!: string;
}

export class UpdateGoalDto {
  @IsOptional() @IsString() @MaxLength(200)
  title?: string;

  @IsOptional() @Type(() => Number) @IsInt() @Min(0)
  targetMinor?: number;

  @IsOptional() @Type(() => Number) @IsInt() @Min(0)
  targetCount?: number;

  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(100)
  progress?: number;

  @IsOptional() @IsString() @MaxLength(40)
  period?: string;
}

export class CreateDecisionDto {
  @IsString() @MaxLength(200)
  title!: string;

  @IsOptional() @IsString() @MaxLength(5000)
  context?: string;

  @IsOptional() @IsString() @MaxLength(5000)
  rationale?: string;

  @IsOptional() @IsString() @MaxLength(2000)
  followUp?: string;
}
