import { NextResponse } from 'next/server';
import { runStore } from '@cartguard/agent-core';

export async function GET(
  _request: Request,
  { params }: { params: { id: string } }
) {
  const run = runStore.getRun(params.id);
  if (!run) {
    return NextResponse.json({ error: 'Run not found' }, { status: 404 });
  }
  return NextResponse.json({ run });
}
