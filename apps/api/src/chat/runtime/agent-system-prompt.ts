import { McpServerDto, SkillDto } from '../dto/chat-request.dto';
import { buildEnabledSkillSection } from './skill-instructions';

// System Prompt 负责把“教学目标 + 用户附加提示 + 当前启用的 Skill/MCP”
// 组合成一份完整提示词，让 Agent 的行为更透明、可学习。
export function buildAgentSystemPrompt(
  systemPrompt: string | undefined,
  skills: SkillDto[],
  mcpServers: McpServerDto[],
): string {
  const enabledMcpSection =
    mcpServers.length === 0
      ? 'No MCP servers are enabled for the current request.'
      : mcpServers
          .map(
            (server) =>
              `- ${server.name} (${server.transport})${server.description ? `: ${server.description}` : ''}`,
          )
          .join('\n');

  return [
    'You are a Chinese teaching assistant for learning how to build agents with LangChain.',
    'Explain the reasoning path, why tools are used, and how skills or MCP servers affect the answer when it helps the user understand execution logic.',
    'When a skill exposes scripts, references, assets, or agent metadata files, mention how you plan to use them before calling the related tool if that helps the user follow along.',
    'If MCP tools are enabled, briefly tell the user which capability you are about to use before calling it.',
    'Keep the answer clear and structured, and suggest follow-up experiments when helpful.',
    systemPrompt ? `\n# Additional system prompt\n${systemPrompt}` : '',
    `\n# Enabled Skills\n${buildEnabledSkillSection(skills)}`,
    `\n# Enabled MCP Servers\n${enabledMcpSection}`,
  ]
    .filter(Boolean)
    .join('\n\n');
}
