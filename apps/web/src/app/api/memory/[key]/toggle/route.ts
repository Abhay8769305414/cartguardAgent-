import { NextResponse } from 'next/server';
import { memoryVault } from '@cartguard/mcp-server';

export async function POST(
  request: Request,
  { params }: { params: { key: string } }
) {
  try {
    let targetState: boolean | undefined = undefined;
    try {
      const body = await request.json();
      if (body?.isEnabled !== undefined) targetState = Boolean(body.isEnabled);
    } catch {}

    const updated = memoryVault.toggle(params.key, targetState);
    return NextResponse.json({ success: true, record: updated });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
}
