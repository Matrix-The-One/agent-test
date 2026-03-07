import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  Agent,
  MCPServerStdio,
  MCPServerStreamableHttp,
  assistant,
  connectMcpServers,
  run,
  tool,
  user,
} from '@openai/agents';
import type { RunStreamEvent } from '@openai/agents';
import type { Response } from 'express';
import { z } from 'zod';
import {
  ChatMessageDto,
  ChatRequestDto,
  KeyValuePairDto,
  McpServerDto,
  SkillDto,
} from './dto/chat-request.dto';

type SseEventName = 'meta' | 'token' | 'tool' | 'done' | 'error';

@Injectable()
// ChatService 负责把一次聊天请求编排成“准备上下文 -> 运行 Agent -> 流式返回结果”的完整链路。
export class ChatService {
  constructor(private readonly configService: ConfigService) {}

  /**
   * 执行流程：
   * 1. 打开 SSE 通道。
   * 2. 校验运行配置并筛选启用能力。
   * 3. 构建并连接 MCP Server。
   * 4. 创建 Agent 并组装输入消息。
   * 5. 把模型输出与工具事件实时转发给前端。
   * 6. 在请求结束时释放运行时资源。
   */
  async streamChat(
    payload: ChatRequestDto,
    response: Response,
    signal: AbortSignal,
  ): Promise<void> {
    // 步骤 1：先打开 SSE 响应头，后续才能持续向前端推送事件。
    this.openSse(response);
    // 步骤 2：在真正调用模型前先校验关键配置，缺失时立即失败返回。
    const apiKey = this.configService.get<string>('OPENAI_API_KEY');
    if (!apiKey) {
      this.sendEvent(response, 'error', {
        message:
          'Missing OPENAI_API_KEY. Please configure it in apps/api/.env before starting the API.',
      });
      response.end();
      return;
    }

    const requestedSkills = (payload.skills ?? []).filter(
      (skill) => skill.enabled,
    );
    const requestedMcpServers = (payload.mcpServers ?? []).filter(
      (server) => server.enabled,
    );
    // 步骤 3：把启用的 MCP 配置转换成 SDK 实例，并记录不完整配置的警告。
    const buildWarnings: string[] = [];
    const declaredServers = this.buildMcpServerInstances(
      requestedMcpServers,
      buildWarnings,
    );

    let runtimeMcpServers:
      | Awaited<ReturnType<typeof connectMcpServers>>
      | undefined;

    try {
      // 步骤 4：建立 MCP 运行时连接；允许部分失败，避免单个 MCP 阻塞整次请求。
      runtimeMcpServers = await connectMcpServers(declaredServers, {
        strict: false,
        dropFailed: true,
        connectInParallel: true,
      });
      // 步骤 5：先把本轮会话实际启用的模型、技能和 MCP 状态发给前端。
      this.sendEvent(response, 'meta', {
        model:
          payload.model ??
          this.configService.get('OPENAI_MODEL') ??
          'gpt-4.1-mini',
        activeSkills: requestedSkills.map((skill) => skill.name),
        activeMcpServers: runtimeMcpServers.active.map((server) => server.name),
        failedMcpServers: Array.from(runtimeMcpServers.errors.entries()).map(
          ([server, error]) => ({
            name: server.name,
            error: error.message,
          }),
        ),
        warnings: buildWarnings,
      });
      // 步骤 6：根据系统提示、技能说明和可用 MCP 创建本轮 Agent。
      const agent = new Agent({
        name: 'Agent Learning Playground',
        model:
          payload.model ??
          this.configService.get('OPENAI_MODEL') ??
          'gpt-4.1-mini',
        instructions: this.composeInstructions(
          payload.systemPrompt,
          requestedSkills,
          requestedMcpServers,
        ),
        tools: [
          this.createRuntimeSummaryTool(requestedSkills, requestedMcpServers),
        ],
        mcpServers: runtimeMcpServers.active,
      });
      // 步骤 7：将历史消息与当前输入组装后，以流式模式运行 Agent。
      const result = await run(agent, this.buildInputItems(payload), {
        stream: true as const,
        signal,
      });

      let accumulatedText = '';
      // 步骤 8：遍历 SDK 的流式事件，并翻译成前端约定的 SSE 事件格式。
      for await (const event of result) {
        accumulatedText = this.forwardRunEvent(
          response,
          event,
          accumulatedText,
        );
      }
      // 步骤 9：等待运行彻底完成，再把最终结果作为 done 事件发给前端。
      await result.completed;

      this.sendEvent(response, 'done', {
        content:
          typeof result.finalOutput === 'string'
            ? result.finalOutput
            : accumulatedText,
      });
    } catch (error) {
      // 只有在客户端并非主动断开时，才继续向前端写入错误事件。
      if (!signal.aborted) {
        this.sendEvent(response, 'error', {
          message:
            error instanceof Error
              ? error.message
              : 'An unknown error occurred while running the Agent.',
        });
      }
    } finally {
      // 无论成功还是失败，都要释放 MCP 资源并正确结束 SSE 响应。
      await runtimeMcpServers?.close();

      if (!response.writableEnded) {
        response.end();
      }
    }
  }
  // 把系统提示、技能说明和 MCP 摘要拼成 Agent 的 instructions。
  private composeInstructions(
    systemPrompt: string | undefined,
    skills: SkillDto[],
    mcpServers: McpServerDto[],
  ): string {
    const enabledSkillSection =
      skills.length === 0
        ? 'No skills are enabled for the current request.'
        : skills
            .map(
              (skill) =>
                `## Skill: ${skill.name}\n- Description: ${skill.description ?? 'Not provided'}\n- Instructions:\n${skill.instructions ?? 'Not provided'}`,
            )
            .join('\n\n');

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
      'You are a Chinese teaching assistant for learning how to build Agents.',
      'Explain the reasoning path, why tools are used, and how skills or MCP servers affect the answer when it helps the user understand execution logic.',
      'If MCP tools are enabled, briefly tell the user which capability you are about to use before calling it.',
      'Keep the answer clear and structured, and suggest follow-up experiments when helpful.',
      systemPrompt ? `\n# Additional system prompt\n${systemPrompt}` : '',
      `\n# Enabled Skills\n${enabledSkillSection}`,
      `\n# Enabled MCP Servers\n${enabledMcpSection}`,
    ]
      .filter(Boolean)
      .join('\n\n');
  }
  // 提供一个运行时能力摘要工具，让 Agent 可以查看本轮启用了哪些能力。
  private createRuntimeSummaryTool(
    skills: SkillDto[],
    mcpServers: McpServerDto[],
  ) {
    return tool({
      name: 'list_runtime_capabilities',
      description:
        'Return the currently enabled skills and MCP servers for this conversation.',
      parameters: z.object({}),
      strict: true,
      execute: () => ({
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
    });
  }
  // 将前端提交的 MCP DTO 转成 SDK 实例，并跳过缺少必要字段的配置。
  private buildMcpServerInstances(
    servers: McpServerDto[],
    warnings: string[],
  ): Array<MCPServerStdio | MCPServerStreamableHttp> {
    const instances: Array<MCPServerStdio | MCPServerStreamableHttp> = [];

    servers.forEach((server) => {
      if (server.transport === 'streamable-http') {
        if (!server.url) {
          warnings.push(`MCP ${server.name} is missing a URL and was skipped.`);
          return;
        }

        instances.push(
          new MCPServerStreamableHttp({
            name: server.name,
            url: server.url,
            requestInit: {
              headers: this.toRecord(server.headers),
            },
          }),
        );

        return;
      }

      if (!server.command) {
        warnings.push(
          `MCP ${server.name} is missing a command and was skipped.`,
        );
        return;
      }

      instances.push(
        new MCPServerStdio({
          name: server.name,
          command: server.command,
          args: server.args ?? [],
          cwd: server.cwd,
          env: this.toRecord(server.env),
        }),
      );
    });

    return instances;
  }
  // 按 Agents SDK 期望的顺序，拼接历史消息与当前用户输入。
  private buildInputItems(payload: ChatRequestDto) {
    const historyItems = (payload.messages ?? []).map((message) =>
      this.mapMessageToInputItem(message),
    );

    return [...historyItems, user(payload.message)];
  }

  private mapMessageToInputItem(message: ChatMessageDto) {
    return message.role === 'assistant'
      ? assistant(message.content)
      : user(message.content);
  }
  // 把 OpenAI Agents SDK 的流式事件映射成前端消费的 SSE 协议。
  private forwardRunEvent(
    response: Response,
    event: RunStreamEvent,
    accumulatedText: string,
  ): string {
    if (
      event.type === 'raw_model_stream_event' &&
      event.data.type === 'output_text_delta'
    ) {
      this.sendEvent(response, 'token', { delta: event.data.delta });
      return accumulatedText + event.data.delta;
    }

    if (event.type === 'run_item_stream_event') {
      if (
        event.name === 'tool_called' &&
        event.item.type === 'tool_call_item'
      ) {
        const rawItem = event.item.rawItem;
        const toolName =
          rawItem.type === 'function_call' ||
          rawItem.type === 'hosted_tool_call'
            ? rawItem.name
            : rawItem.type;

        this.sendEvent(response, 'tool', {
          phase: 'called',
          name: toolName,
        });
      }

      if (
        event.name === 'tool_output' &&
        event.item.type === 'tool_call_output_item'
      ) {
        this.sendEvent(response, 'tool', {
          phase: 'output',
          output: this.serializeToolOutput(event.item.output),
        });
      }
    }

    return accumulatedText;
  }

  private serializeToolOutput(output: unknown): string {
    const value =
      typeof output === 'string' ? output : JSON.stringify(output, null, 2);

    return value.length > 1_200 ? `${value.slice(0, 1_200)}...` : value;
  }
  // 设置长连接 SSE 所需的响应头。
  private openSse(response: Response): void {
    response.status(200);
    response.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    response.setHeader('Cache-Control', 'no-cache, no-transform');
    response.setHeader('Connection', 'keep-alive');
    response.flushHeaders();
  }
  // 使用统一的 event/data 包装格式写出一条 SSE 事件。
  private sendEvent(
    response: Response,
    event: SseEventName,
    data: unknown,
  ): void {
    if (response.writableEnded) {
      return;
    }

    response.write(`event: ${event}\n`);
    response.write(`data: ${JSON.stringify(data)}\n\n`);
  }
  // 把 key-value 数组转成对象，便于作为 headers 或环境变量传给 MCP。
  private toRecord(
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
}
