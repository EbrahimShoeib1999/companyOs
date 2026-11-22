import { Type } from 'class-transformer';
import { IsDateString, IsEnum, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { TicketPriority, TicketStatus } from '@prisma/client';

export class ListTicketsDto {
  @IsOptional() @IsEnum(TicketStatus)
  status?: TicketStatus;

  @IsOptional() @IsEnum(TicketPriority)
  priority?: TicketPriority;

  @IsOptional() @IsString() @MaxLength(64)
  clientId?: string;

  @IsOptional() @IsString()
  q?: string;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1)
  page?: number = 1;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100)
  pageSize?: number = 20;
}

export class CreateTicketDto {
  @IsString() @MaxLength(200)
  subject!: string;

  @IsOptional() @IsString() @MaxLength(64)
  clientId?: string;

  @IsOptional() @IsEnum(TicketPriority)
  priority?: TicketPriority;

  @IsOptional() @IsDateString()
  slaDueAt?: string;
}

export class CreateTicketMessageDto {
  @IsString() @MaxLength(10000)
  body!: string;

  @IsOptional()
  internal?: boolean = false;

  @IsOptional() @IsString() @MaxLength(120)
  authorName?: string;

  // validated against USER | CLIENT | AI_DRAFT by service (kept permissive for ops)
  @IsOptional() @IsString() @MaxLength(20)
  authorType?: 'USER' | 'CLIENT' | 'AI_DRAFT';
}

export class UpdateTicketDto {
  @IsOptional() @IsEnum(TicketStatus)
  status?: TicketStatus;

  @IsOptional() @IsEnum(TicketPriority)
  priority?: TicketPriority;
}
