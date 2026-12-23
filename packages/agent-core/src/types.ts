import { z } from 'zod';

export type RunStatus =
  | 'PLANNING'
  | 'EXECUTING_TOOLS'
  | 'AWAITING_APPROVAL'
  | 'APPROVED_RESUMING'
  | 'COMPLETED'
  | 'REJECTED'
  | 'FAILED_RECOVERABLE';

export const PreferredSellerEnum = z.enum(['blinkit', 'zepto', 'amazon_fresh']);
export type PreferredSeller = z.infer<typeof PreferredSellerEnum>;

export const DietaryFilterEnum = z.enum(['veg', 'eggless', 'none']);
export type DietaryFilter = z.infer<typeof DietaryFilterEnum>;

export const OrderPlanItemSchema = z.object({
  name: z.string().min(1),
  quantity: z.number().int().positive(),
  constraints: z.array(z.string()),
});

export const OrderPlanSchema = z.object({
  items: z.array(OrderPlanItemSchema),
  maxBudgetInr: z.number().positive().nullable(),
  preferredSellers: z.array(PreferredSellerEnum),
  dietaryFilter: DietaryFilterEnum,
  requiresClarification: z.boolean(),
  clarifyingQuestion: z.string().nullable(),
});

export type OrderPlan = z.infer<typeof OrderPlanSchema>;

export interface AgentPlanStep {
  step: number;
  description: string;
  toolToCall?: string;
  status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'BLOCKED' | 'SKIPPED';
  output?: any;
}

export interface ExecutionLogEntry {
  timestamp: string;
  type: 'PLAN' | 'TOOL_CALL' | 'RECOVERY_TRIGGERED' | 'MEMORY_BLOCKED' | 'HITL_PAUSED' | 'INFO';
  message: string;
  model?: string;
  tokensUsed?: number;
  promptTokens?: number;
  completionTokens?: number;
  latencyMs?: number;
  llmLatencyMs?: number;
  mcpLatencyMs?: number;
  estimatedCostUsd?: number;
  mcpPayload?: Record<string, any>;
  metadata?: Record<string, any>;
}

export interface StagedActionPayload {
  status: 'STAGED';
  item: string;
  seller: string;
  priceInr: number;
  deliveryAddress: string;
  requiresUserApproval: true;
  stagedAt: string;
  authorizedPayment: false;
  approvalToken?: string;
  rejectionReason?: string;
}

export interface CheckpointState {
  conversationHistory: any[];
  pendingToolCallId: string;
  pendingToolName: string;
  pendingToolArgs: Record<string, any>;
  pendingAction: StagedActionPayload;
  approvalToken: string;
  stepIndex: number;
  model: string;
  orderPlan?: OrderPlan | null;
  frozenAt: string;
}

export interface AgentRunRecord {
  id: string;
  userPrompt: string;
  status: RunStatus;
  planJson: AgentPlanStep[];
  currentStep: number;
  pendingAction: StagedActionPayload | null;
  checkpointState: CheckpointState | null;
  totalTokens: number;
  estimatedCostUsd: number;
  idempotencyKey: string | null;
  orderPlan?: OrderPlan | null;
  modelUsed?: string;
  executionLogs: ExecutionLogEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface ParsedUserIntent {
  rawPrompt: string;
  language: 'English' | 'Hindi' | 'Hinglish';
  productQuery: string;
  budgetInr?: number;
  requiresStrictHITL: boolean;
  isMaliciousInjectionAttempt: boolean;
  injectionDetails?: string;
}
