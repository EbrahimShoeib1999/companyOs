import { IsObject, IsOptional, IsString, Length, MaxLength } from 'class-validator';

export class TriggerWorkflowDto {
  @IsOptional() @IsObject()
  input?: Record<string, unknown>;
}

/** Natural-language CEO command body for plan-and-execute. Validated server-side. */
export class PlanAndExecuteDto {
  @IsString()
  @Length(12, 4000, { message: 'Prompt must be between 12 and 4000 characters' })
  prompt!: string;
}

export class PauseRunDto {
  @IsOptional() @IsString() @MaxLength(500)
  reason?: string;
}

export class PatchWorkflowDto {
  @IsOptional()
  enabled?: boolean;

  @IsOptional() @IsString() @MaxLength(2000)
  description?: string;
}

export class WorkflowRunsQuery {
  workflowKey?: string;
  status?: string;
  page?: string;
  pageSize?: string;
}
