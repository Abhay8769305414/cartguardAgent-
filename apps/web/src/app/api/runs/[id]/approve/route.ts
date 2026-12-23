import { NextResponse } from 'next/server';
import { agentInstance } from '@cartguard/agent-core';

export async function POST(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    let approvalToken: string | undefined = undefined;
    try {
      const body = await request.json();
      if (body?.approvalToken) approvalToken = String(body.approvalToken);
    } catch {}

    const run = await agentInstance.approveRun(params.id, approvalToken);
    return NextResponse.json({ success: true, run });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
}
