import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { ApprovalStatus, ApprovalType } from '@prisma/client';

export class ListApprovalsDto {
  @IsOptional() @IsEnum(ApprovalStatus)
  status?: ApprovalStatus;

  @IsOptional() @IsEnum(ApprovalType)
  type?: ApprovalType;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1)
  page?: number = 1;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1)
  pageSize?: number = 20;
}

export class DecideApprovalDto {
  @IsEnum(['APPROVED', 'REJECTED'])
  decision!: 'APPROVED' | 'REJECTED';

  @IsOptional() @IsString() @MaxLength(2000)
  note?: string;
}

export class CreateApprovalDto {
  @IsEnum(ApprovalType)
  type!: ApprovalType;

  @IsString() @MaxLength(300)
  title!: string;

  @IsOptional() @IsObject()
  payload?: Record<string, unknown>;
}
