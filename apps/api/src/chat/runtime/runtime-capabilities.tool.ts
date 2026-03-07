import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { McpServerDto, SkillDto } from '../dto/chat-request.dto';

// 这个 Tool 专门暴露“当前回合启用了哪些能力”，方便学习 Agent 如何读取运行时上下文。
export function createRuntimeCapabilitiesTool(
  skills: SkillDto[],
  mcpServers: McpServerDto[],
) {
  return tool(
    () => ({
      skills: skills.map((skill) => ({
        name: skill.name,
        description: skill.description ?? '',
      })),
      mcpServers: mcpServers.map((server) => ({
        name: server.name,
        transport: server.transport,
        description: server.description ?? '',
      })),
    }),
    {
      name: 'list_runtime_capabilities',
      description:
        'Return the currently enabled skills and MCP servers for this conversation.',
      schema: z.object({}),
    },
  );
}
