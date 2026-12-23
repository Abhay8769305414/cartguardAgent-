import { NextResponse } from 'next/server';
import { agentInstance, runStore } from '@cartguard/agent-core';

const MAX_PROMPT_LENGTH = 500;

function isRateLimitError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const e = error as Record<string, any>;
  if (e.status === 429 || e.code === 429 || e.error?.code === 429) return true;
  if (e.error?.status === 'RESOURCE_EXHAUSTED') return true;
  const msg = String(e.message || '');
  return msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED');
}

export async function GET() {
  const runs = runStore.getAllRuns();
  return NextResponse.json({ runs });
}

export async function POST(request: Request) {
  let body: any;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const { prompt, options, idempotencyKey } = body ?? {};
  const trimmedPrompt = typeof prompt === 'string' ? prompt.trim() : '';

  if (!trimmedPrompt) {
    return NextResponse.json(
      { error: 'Prompt is required and cannot be empty.' },
      { status: 400 }
    );
  }

  if (trimmedPrompt.length > MAX_PROMPT_LENGTH) {
    return NextResponse.json(
      { error: `Prompt must be ${MAX_PROMPT_LENGTH} characters or fewer (received ${trimmedPrompt.length}).` },
      { status: 400 }
    );
  }

  try {
    const run = await agentInstance.startRun(trimmedPrompt, {
      ...(options || {}),
      idempotencyKey: idempotencyKey || options?.idempotencyKey,
    });
    return NextResponse.json({ run });
  } catch (error: unknown) {
    if (isRateLimitError(error)) {
      return NextResponse.json(
        {
          error: 'Gemini API rate limit reached (429 RESOURCE_EXHAUSTED). Please wait a few seconds and try again.',
          code: 'RATE_LIMITED',
        },
        { status: 429 }
      );
    }

    const message = error instanceof Error ? error.message : 'Unable to execute agent run.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
