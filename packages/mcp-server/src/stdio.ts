import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createCartGuardMcpServer } from './index';

async function main() {
  const server = createCartGuardMcpServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
  // IMPORTANT: Never write logs to stdout in MCP stdio servers — stdout carries JSON-RPC frames.
  process.stderr.write('[cartguard-mcp-server] Connected via StdioServerTransport (tools, resources, prompts ready)\n');
}

main().catch((err) => {
  process.stderr.write(`[cartguard-mcp-server] Fatal error: ${err?.message || err}\n`);
  process.exit(1);
});
