import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { McpServerDto, SkillDto } from '../dto/chat-request.dto';

export function createRuntimeCapabilitiesTool(
  skills: SkillDto[],
  mcpServers: McpServerDto[],
) {
  return tool(
    () => ({
      skills: skills.map((skill) => ({
        name: skill.name,
        description: skill.description ?? '',
        scripts:
          skill.scripts
            ?.filter((script) => script.enabled)
            .map((script) => ({
              path: `scripts/${script.path}`,
              language: script.language,
              description: script.description ?? '',
              structuredInput: Boolean(script.inputSchema?.trim()),
              structuredOutput: Boolean(script.outputSchema?.trim()),
            })) ?? [],
        references:
          skill.references
            ?.filter((file) => file.enabled)
            .map((file) => ({
              path: `references/${file.path}`,
              description: file.description ?? '',
            })) ?? [],
        assets:
          skill.assets
            ?.filter((file) => file.enabled)
            .map((file) => ({
              path: `assets/${file.path}`,
              description: file.description ?? '',
            })) ?? [],
        agents:
          skill.agents
            ?.filter((file) => file.enabled)
            .map((file) => ({
              path: `agents/${file.path}`,
              description: file.description ?? '',
            })) ?? [],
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
        'Return the currently enabled skills, their exposed package files, and MCP servers for this conversation.',
      schema: z.object({}),
    },
  );
}
