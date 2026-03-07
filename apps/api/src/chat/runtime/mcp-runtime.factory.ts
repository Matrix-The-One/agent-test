import { MultiServerMCPClient } from '@langchain/mcp-adapters';
import type { DynamicStructuredTool } from '@langchain/core/tools';
import { KeyValuePairDto, McpServerDto } from '../dto/chat-request.dto';

type FailedMcpServer = {
  name: string;
  error: string;
};

export type McpRuntime = {
  tools: DynamicStructuredTool[];
  activeServers: McpServerDto[];
  failedServers: FailedMcpServer[];
  warnings: string[];
  close: () => Promise<void>;
};

// 这里封装 MCP 的目的，是把“DTO -> 连接配置 -> LangChain tools”这条链路从 ChatService 中剥离出来。
export async function createMcpRuntime(
  servers: McpServerDto[],
): Promise<McpRuntime> {
  const warnings: string[] = [];
  const failedServerMessages = new Map<string, string>();
  const serverNameById = new Map<string, string>();
  const mcpServers: ConstructorParameters<
    typeof MultiServerMCPClient
  >[0]['mcpServers'] = {};

  for (const server of servers) {
    serverNameById.set(server.id, server.name);

    if (server.transport === 'streamable-http') {
      if (!server.url) {
        warnings.push(`MCP ${server.name} is missing a URL and was skipped.`);
        continue;
      }

      mcpServers[server.id] = {
        transport: 'http',
        url: server.url,
        headers: toRecord(server.headers),
      };
      continue;
    }

    if (!server.command) {
      warnings.push(`MCP ${server.name} is missing a command and was skipped.`);
      continue;
    }

    mcpServers[server.id] = {
      transport: 'stdio',
      command: server.command,
      args: server.args ?? [],
      cwd: server.cwd,
      env: toRecord(server.env),
    };
  }

  if (Object.keys(mcpServers).length === 0) {
    return {
      tools: [],
      activeServers: [],
      failedServers: [],
      warnings,
      close: () => Promise.resolve(),
    };
  }

  const client = new MultiServerMCPClient({
    mcpServers,
    throwOnLoadError: false,
    onConnectionError: ({ serverName, error }) => {
      failedServerMessages.set(
        serverName,
        error instanceof Error
          ? error.message
          : 'Unknown MCP connection error.',
      );
    },
  });

  const toolMap = await client.initializeConnections();
  const activeServerIds = Object.keys(toolMap);

  return {
    tools: Object.values(toolMap).flat(),
    activeServers: servers.filter((server) =>
      activeServerIds.includes(server.id),
    ),
    failedServers: Array.from(failedServerMessages.entries()).map(
      ([serverId, error]) => ({
        name: serverNameById.get(serverId) ?? serverId,
        error,
      }),
    ),
    warnings,
    close: async () => {
      await client.close();
    },
  };
}

function toRecord(
  entries?: KeyValuePairDto[],
): Record<string, string> | undefined {
  if (!entries || entries.length === 0) {
    return undefined;
  }

  return entries.reduce<Record<string, string>>((result, entry) => {
    if (entry.key.trim().length > 0) {
      result[entry.key] = entry.value;
    }

    return result;
  }, {});
}
