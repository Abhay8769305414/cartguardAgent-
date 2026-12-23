import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { Type, FunctionDeclaration } from '@google/genai';
import {
  createCartGuardMcpServer,
  SearchToolOptions,
} from '@cartguard/mcp-server';

export interface McpToolDefinition {
  name: string;
  description?: string;
  inputSchema: Record<string, any>;
}

export interface McpToolCallEnvelope {
  name: string;
  args: Record<string, any>;
  parsedResult: any;
  isError: boolean;
  latencyMs: number;
  jsonRpcRequest: {
    jsonrpc: '2.0';
    id: string;
    method: 'tools/call';
    params: { name: string; arguments: Record<string, any> };
  };
  jsonRpcResponse: {
    jsonrpc: '2.0';
    id: string;
    result: any;
  };
}

function mapJsonSchemaTypeToGeminiType(jsonType: string | undefined): Type {
  switch ((jsonType || '').toLowerCase()) {
    case 'string':
      return Type.STRING;
    case 'number':
      return Type.NUMBER;
    case 'integer':
      return Type.INTEGER;
    case 'boolean':
      return Type.BOOLEAN;
    case 'array':
      return Type.ARRAY;
    case 'object':
    default:
      return Type.OBJECT;
  }
}

function convertSchemaNode(node: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = {
    type: mapJsonSchemaTypeToGeminiType(node.type),
  };
  if (node.description) out.description = node.description;
  if (Array.isArray(node.enum)) out.enum = node.enum;
  if (node.properties && typeof node.properties === 'object') {
    const props: Record<string, any> = {};
    for (const [k, v] of Object.entries(node.properties)) {
      props[k] = convertSchemaNode(v as Record<string, any>);
    }
    out.properties = props;
  }
  if (Array.isArray(node.required)) out.required = node.required;
  if (node.items && typeof node.items === 'object') {
    out.items = convertSchemaNode(node.items);
  }
  return out;
}

/**
 * Dynamically converts MCP tool JSON schemas returned by client.listTools()
 * into Gemini FunctionDeclaration objects.
 */
export function mcpToolsToGeminiDeclarations(tools: McpToolDefinition[]): FunctionDeclaration[] {
  return tools.map((tool) => ({
    name: tool.name,
    description: tool.description || `MCP tool: ${tool.name}`,
    parameters: convertSchemaNode(tool.inputSchema || { type: 'object', properties: {} }) as any,
  }));
}

/**
 * Real @modelcontextprotocol/sdk Client connected to CartGuard's MCP Server
 * over InMemoryTransport (works cleanly inside Next.js API routes & CLI evals).
 */
export class CartGuardMcpClient {
  private client: Client;
  private server: ReturnType<typeof createCartGuardMcpServer>;
  private connected = false;
  private rpcCounter = 0;

  constructor(runtimeSearchOptions: SearchToolOptions = {}) {
    this.server = createCartGuardMcpServer({ runtimeSearchOptions });
    this.client = new Client(
      {
        name: 'cartguard-agent-client',
        version: '2.0.0',
      },
      {
        capabilities: {},
      }
    );
  }

  public async connect(): Promise<void> {
    if (this.connected) return;
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await this.server.connect(serverTransport);
    await this.client.connect(clientTransport);
    this.connected = true;
  }

  public async listTools(): Promise<McpToolDefinition[]> {
    await this.connect();
    const res = await this.client.listTools();
    return (res.tools || []).map((t) => ({
      name: t.name,
      description: t.description,
      inputSchema: t.inputSchema as Record<string, any>,
    }));
  }

  public async listResources() {
    await this.connect();
    const res = await this.client.listResources();
    return res.resources || [];
  }

  public async readResource(uri: string) {
    await this.connect();
    const res = await this.client.readResource({ uri });
    return res.contents;
  }

  public async getPrompt(name: string, args: Record<string, string>) {
    await this.connect();
    return await this.client.getPrompt({ name, arguments: args });
  }

  public async callTool(name: string, args: Record<string, any>): Promise<McpToolCallEnvelope> {
    await this.connect();
    const id = `mcp-${++this.rpcCounter}-${Date.now()}`;
    const startMs = performance.now();

    const jsonRpcRequest = {
      jsonrpc: '2.0' as const,
      id,
      method: 'tools/call' as const,
      params: { name, arguments: args },
    };

    const rawResult: any = await this.client.callTool({
      name,
      arguments: args,
    });

    const latencyMs = Math.max(0, Math.round(performance.now() - startMs));
    const textChunk = rawResult?.content?.find((c: any) => c.type === 'text')?.text;
    let parsedResult: any = rawResult;
    if (typeof textChunk === 'string') {
      try {
        parsedResult = JSON.parse(textChunk);
      } catch {
        parsedResult = { text: textChunk };
      }
    }

    return {
      name,
      args,
      parsedResult,
      isError: Boolean(rawResult?.isError),
      latencyMs,
      jsonRpcRequest,
      jsonRpcResponse: {
        jsonrpc: '2.0' as const,
        id,
        result: rawResult,
      },
    };
  }

  public async close(): Promise<void> {
    if (!this.connected) return;
    await this.client.close().catch(() => {});
    await this.server.close().catch(() => {});
    this.connected = false;
  }
}
