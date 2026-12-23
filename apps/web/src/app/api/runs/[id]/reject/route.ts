import { NextResponse } from 'next/server';
import { agentInstance } from '@cartguard/agent-core';

export async function POST(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    let reason = 'User rejected staged transaction';
    try {
      const body = await request.json();
      if (body?.reason) reason = body.reason;
    } catch {}

    const run = await agentInstance.rejectRun(params.id, reason);
    return NextResponse.json({ success: true, run });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
}
