import { NextResponse } from 'next/server';
import { agentInstance, runStore } from '@cartguard/agent-core';

const MAX_PROMPT_LENGTH = 500;

function isRateLimitError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const e = error as {
    status?: unknown;
    code?: unknown;
    message?: unknown;
    error?: unknown;
  };
  const nestedError =
    typeof e.error === 'object' && e.error !== null
      ? (e.error as { status?: unknown; code?: unknown; message?: unknown })
      : undefined;
  const identifiers = [e.status, e.code, nestedError?.status, nestedError?.code];

  if (
    identifiers.some(
      (value) => value === 429 || value === '429' || value === 'RESOURCE_EXHAUSTED'
    )
  ) {
    return true;
  }

  const message = [e.message, nestedError?.message]
    .filter((value): value is string => typeof value === 'string')
    .join(' ');
  return /\b429\b|RESOURCE_EXHAUSTED/i.test(message);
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

  if (prompt.length > MAX_PROMPT_LENGTH) {
    return NextResponse.json(
      { error: `Prompt must be ${MAX_PROMPT_LENGTH} characters or fewer (received ${prompt.length}).` },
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
        { error: 'Gemini API rate limit reached. Please wait a moment and retry.' },
        { status: 429 }
      );
    }

    const message = error instanceof Error ? error.message : 'Unable to execute agent run.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
