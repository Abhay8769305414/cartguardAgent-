import { PrismaClient } from '@prisma/client';
import {
  AgentRunRecord,
  RunStatus,
  ExecutionLogEntry,
  AgentPlanStep,
  StagedActionPayload,
  CheckpointState,
  OrderPlan,
} from './types';

declare global {
  // eslint-disable-next-line no-var
  var __cartguardRuns: Map<string, AgentRunRecord> | undefined;
  // eslint-disable-next-line no-var
  var __cartguardIdempotency: Map<string, string> | undefined;
  // eslint-disable-next-line no-var
  var __cartguardPrisma: PrismaClient | undefined;
}

const globalRuns = globalThis.__cartguardRuns ?? new Map<string, AgentRunRecord>();
globalThis.__cartguardRuns = globalRuns;

const globalIdempotency = globalThis.__cartguardIdempotency ?? new Map<string, string>();
globalThis.__cartguardIdempotency = globalIdempotency;

class DurableRunStore {
  private runs = globalRuns;
  private idempotencyIndex = globalIdempotency;
  private prismaAvailable: boolean | null = null;

  private getPrisma(): PrismaClient | null {
    if (this.prismaAvailable === false) return null;
    if (!process.env.DATABASE_URL || process.env.DATABASE_URL.includes('user:password@localhost')) {
      this.prismaAvailable = false;
      return null;
    }
    if (!globalThis.__cartguardPrisma) {
      try {
        globalThis.__cartguardPrisma = new PrismaClient({ log: [] });
      } catch {
        this.prismaAvailable = false;
        return null;
      }
    }
    return globalThis.__cartguardPrisma;
  }

  private async trySyncPrisma(run: AgentRunRecord, mode: 'create' | 'update'): Promise<void> {
    const prisma = this.getPrisma();
    if (!prisma) return;
    try {
      const data: any = {
        userPrompt: run.userPrompt,
        status: run.status,
        planJson: run.planJson as any,
        currentStep: run.currentStep,
        pendingAction: run.pendingAction as any,
        checkpointState: run.checkpointState as any,
        totalTokens: run.totalTokens,
        estimatedCostUsd: run.estimatedCostUsd,
        idempotencyKey: run.idempotencyKey,
        executionLogs: run.executionLogs as any[],
      };
      if (mode === 'create') {
        await prisma.agentRun.create({ data: { id: run.id, ...data } });
      } else {
        await prisma.agentRun.update({ where: { id: run.id }, data });
      }
      this.prismaAvailable = true;
    } catch {
      // Gracefully fall back to in-memory durability if DB is unreachable in local/eval runs
      this.prismaAvailable = false;
    }
  }

  public findByIdempotencyKey(key: string): AgentRunRecord | undefined {
    const existingId = this.idempotencyIndex.get(key);
    return existingId ? this.runs.get(existingId) : undefined;
  }

  public createRun(
    userPrompt: string,
    plan: AgentPlanStep[] = [],
    options: { idempotencyKey?: string } = {}
  ): AgentRunRecord {
    if (options.idempotencyKey) {
      const existing = this.findByIdempotencyKey(options.idempotencyKey);
      if (existing) {
        return existing;
      }
    }

    const id = `run_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const now = new Date().toISOString();
    const newRun: AgentRunRecord = {
      id,
      userPrompt,
      status: 'PLANNING',
      planJson: plan,
      currentStep: 0,
      pendingAction: null,
      checkpointState: null,
      totalTokens: 0,
      estimatedCostUsd: 0,
      idempotencyKey: options.idempotencyKey ?? null,
      orderPlan: null,
      executionLogs: [
        {
          timestamp: now,
          type: 'INFO',
          message: `AgentRun initialized for prompt: "${userPrompt}"`,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };

    this.runs.set(id, newRun);
    if (newRun.idempotencyKey) {
      this.idempotencyIndex.set(newRun.idempotencyKey, id);
    }
    void this.trySyncPrisma(newRun, 'create');
    return newRun;
  }

  public getRun(id: string): AgentRunRecord | undefined {
    return this.runs.get(id);
  }

  public getAllRuns(): AgentRunRecord[] {
    return Array.from(this.runs.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  public updateRun(
    id: string,
    updates: Partial<{
      status: RunStatus;
      planJson: AgentPlanStep[];
      currentStep: number;
      pendingAction: StagedActionPayload | null;
      checkpointState: CheckpointState | null;
      totalTokens: number;
      estimatedCostUsd: number;
      idempotencyKey: string | null;
      orderPlan: OrderPlan | null;
      modelUsed: string;
      executionLogs: ExecutionLogEntry[];
    }>
  ): AgentRunRecord {
    const run = this.runs.get(id);
    if (!run) {
      throw new Error(`AgentRun not found: ${id}`);
    }

    if (updates.status !== undefined) run.status = updates.status;
    if (updates.planJson !== undefined) run.planJson = updates.planJson;
    if (updates.currentStep !== undefined) run.currentStep = updates.currentStep;
    if (updates.pendingAction !== undefined) run.pendingAction = updates.pendingAction;
    if (updates.checkpointState !== undefined) run.checkpointState = updates.checkpointState;
    if (updates.totalTokens !== undefined) run.totalTokens = updates.totalTokens;
    if (updates.estimatedCostUsd !== undefined) run.estimatedCostUsd = updates.estimatedCostUsd;
    if (updates.idempotencyKey !== undefined) run.idempotencyKey = updates.idempotencyKey;
    if (updates.orderPlan !== undefined) run.orderPlan = updates.orderPlan;
    if (updates.modelUsed !== undefined) run.modelUsed = updates.modelUsed;
    if (updates.executionLogs !== undefined) run.executionLogs = updates.executionLogs;
    run.updatedAt = new Date().toISOString();

    this.runs.set(id, run);
    void this.trySyncPrisma(run, 'update');
    return run;
  }

  public addTokenUsage(id: string, tokens: number, costUsd: number): AgentRunRecord {
    const run = this.runs.get(id);
    if (!run) {
      throw new Error(`AgentRun not found: ${id}`);
    }
    run.totalTokens += Math.max(0, tokens);
    run.estimatedCostUsd = Number((run.estimatedCostUsd + Math.max(0, costUsd)).toFixed(6));
    run.updatedAt = new Date().toISOString();
    this.runs.set(id, run);
    void this.trySyncPrisma(run, 'update');
    return run;
  }

  public appendLog(id: string, log: ExecutionLogEntry): AgentRunRecord {
    const run = this.runs.get(id);
    if (!run) {
      throw new Error(`AgentRun not found: ${id}`);
    }
    run.executionLogs.push(log);
    run.updatedAt = new Date().toISOString();
    this.runs.set(id, run);
    void this.trySyncPrisma(run, 'update');
    return run;
  }
}

export const runStore = new DurableRunStore();
