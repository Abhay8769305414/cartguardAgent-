import { NextResponse } from 'next/server';
import { memoryVault } from '@cartguard/mcp-server';

export async function GET() {
  const records = memoryVault.getAll();
  return NextResponse.json({ records });
}
