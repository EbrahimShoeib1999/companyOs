export type ToolRiskCategory =
  | 'INTERNAL_SAFE'
  | 'INTERNAL_CHANGE'
  | 'INTERNAL_BUSINESS_IMPACT'
  | 'APPROVAL_REQUIRED'
  | 'EXTERNAL_ACTION'
  | 'FINANCIAL_IRREVERSIBLE';

/** Task-level plan metadata persisted on WorkflowTask and enforced by the engine. */
export interface TaskPlanMeta {
  riskCategory: ToolRiskCategory;
  completionCriteria?: string;
  reviewCriteria?: string;
}

export interface ToolContext {
  organizationId: string;
  workflowRunId: string;
  taskId: string;
  agentKey: string;
  userEmail?: string;
  userId?: string;
  /**
   * Effective permissions granted to this task. The registry INTERSECTS this
   * list with the tool's declared requiredPermissions — model/planner output
   * can never widen it, and '*' is never granted implicitly by the engine.
   */
  permissions?: string[];
  /** True when an approved WORKFLOW_STEP approval exists for this exact run/task. */
  approvalGranted?: boolean;
  prerequisiteOutputs?: Record<string, unknown>;
  prerequisiteArtifacts?: Array<{
    id: string;
    title: string;
    filename: string;
    storagePath?: string;
    sha256?: string;
    content?: string;
  }>;
}

export interface ToolResult {
  success: boolean;
  status: 'SUCCEEDED' | 'FAILED' | 'BLOCKED' | 'NEEDS_HUMAN_REVIEW' | 'NEEDS_HUMAN_ACTION';
  summary: string;
  data?: Record<string, unknown>;
  warnings?: string[];
  artifacts?: Array<{
    title: string;
    filename: string;
    mimeType: string;
    /** Text content, OR base64 when encoding==='base64' (binary artifacts). */
    content: string;
    /** When set to 'base64', the engine decodes content to bytes before storage. */
    encoding?: 'utf-8' | 'base64';
    metadata?: Record<string, unknown>;
  }>;
  qualityReview?: {
    passed: boolean;
    score: number; // 0-100
    criteriaChecked: Array<{ criterion: string; passed: boolean; note?: string }>;
    risks: string[];
    recommendations: string[];
  };
  error?: string;
  usage?: {
    provider?: string;
    model?: string;
    promptTokens?: number;
    completionTokens?: number;
    costUsdCents?: number | null;
  };
}

export interface IWorkflowTool {
  readonly key: string;
  readonly name: string;
  readonly description: string;
  readonly version: string;
  readonly riskCategory: ToolRiskCategory;
  readonly requiredPermissions: string[];

  /**
   * Optional capability descriptor id (Mission 10). Tools backed by a provider
   * capability reference it so health/quota/human-action state is surfaced by
   * the capability layer — the engine itself stays provider-agnostic.
   */
  readonly capabilityId?: string;
  /** Whether invoking this tool can act on the external world. Defaults false. */
  readonly externalSideEffect?: boolean;
  /** Timeout (ms) the engine should enforce for this tool's execution. */
  readonly timeoutMs?: number;

  isConfigured(organizationId?: string): Promise<{ configured: boolean; reason?: string }>;

  execute(input: Record<string, unknown>, context: ToolContext): Promise<ToolResult>;
}
