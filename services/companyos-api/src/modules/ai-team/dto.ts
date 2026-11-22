import { IsArray, IsBoolean, IsObject, IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdateAgentDto {
  @IsOptional() @IsString() @MaxLength(120)
  name?: string;

  @IsOptional() @IsString() @MaxLength(2000)
  purpose?: string;

  @IsOptional() @IsString() @MaxLength(20000)
  systemPrompt?: string;

  @IsOptional() @IsString() @MaxLength(120)
  model?: string;

  @IsOptional() @IsString() @MaxLength(120)
  providerKey?: string;

  @IsOptional() @IsBoolean()
  enabled?: boolean;

  @IsOptional() @IsBoolean()
  requireApproval?: boolean;

  @IsOptional() @IsArray()
  toolPermissions?: string[];
}

export class ManualRunDto {
  @IsObject()
  input!: Record<string, unknown>;

  @IsOptional() @IsString() @MaxLength(200)
  idempotencyKey?: string;
}

export class RunsQueryDto {
  @IsOptional() @IsString()
  agentId?: string;

  @IsOptional() @IsString()
  status?: string;
}

export class TriggerManualDto {
  @IsOptional() @IsString() @MaxLength(200)
  idempotencyKey?: string;
}
