import type { StreamEvent } from '@langchain/core/tracers/log_stream';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createAgent } from 'langchain';
import type { Response } from 'express';
import { ChatRequestDto } from './dto/chat-request.dto';
import { createLangChainChatModel } from './providers/langchain-model.factory';
import { buildAgentSystemPrompt } from './runtime/agent-system-prompt';
import {
  buildAgentInputMessages,
  readTextDeltaFromStreamEvent,
  readTextOutputFromAgentResult,
  readTextOutputFromStreamEvent,
} from './runtime/langchain-message.utils';
import { createMcpRuntime } from './runtime/mcp-runtime.factory';
import { createRuntimeCapabilitiesTool } from './runtime/runtime-capabilities.tool';
import { createSkillRuntime } from './runtime/skill-runtime.factory';

type SseEventName = 'meta' | 'token' | 'tool' | 'done' | 'error';
type ChatRuntimeMeta = {
  provider: string;
  model: string;
  activeSkills: string[];
  activeMcpServers: string[];
  failedMcpServers: Array<{ name: string; error: string }>;
  warnings: string[];
};
type ChatResponsePayload = {
  meta: ChatRuntimeMeta;
  content: string;
};
type ChatExecutionResources = {
  mcpRuntime?: Awaited<ReturnType<typeof createMcpRuntime>>;
  skillRuntime?: Awaited<ReturnType<typeof createSkillRuntime>>;
};

@Injectable()
// ChatService 负责把一次聊天请求编排成“准备上下文 -> 运行 LangChain Agent -> 返回结果”的完整链路。
export class ChatService {
  constructor(private readonly configService: ConfigService) {}

  async chat(
    payload: ChatRequestDto,
    signal: AbortSignal,
  ): Promise<ChatResponsePayload> {
    let resources: ChatExecutionResources = {};

    try {
      const execution = await this.prepareAgentRun(payload);
      resources = execution;

      const result = await execution.agent.invoke(
        {
          messages: buildAgentInputMessages(payload),
        },
        { signal },
      );

      return {
        meta: execution.meta,
        content: readTextOutputFromAgentResult(result),
      };
    } finally {
      await this.closeExecutionResources(resources);
    }
  }

  /**
   * 执行流程：
   * 1. 打开 SSE 通道。
   * 2. 解析当前回合要使用的模型提供商与模型实例。
   * 3. 构建 MCP 运行时，并把 MCP Server 转成 LangChain tools。
   * 4. 创建 LangChain Agent。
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
    let resources: ChatExecutionResources = {};

    try {
      const execution = await this.prepareAgentRun(payload);
      resources = execution;

      // 步骤 2：把本轮实际启用的 provider、模型、skills、MCP 状态告诉前端。
      this.sendEvent(response, 'meta', execution.meta);

      // 步骤 3：流式运行 Agent，并把 LangChain 事件翻译成前端的 SSE 协议。
      const result = execution.agent.streamEvents(
        {
          messages: buildAgentInputMessages(payload),
        },
        {
          signal,
          version: 'v2',
        },
      );

      let accumulatedText = '';
      let finalOutput = '';

      for await (const event of result) {
        const nextState = this.forwardRunEvent(
          response,
          event,
          accumulatedText,
        );

        accumulatedText = nextState.accumulatedText;
        finalOutput = nextState.finalOutput ?? finalOutput;
      }

      // 步骤 4：事件流结束后，把最终答案作为 done 事件发回前端。
      this.sendEvent(response, 'done', {
        content: accumulatedText || finalOutput,
      });
    } catch (error) {
      // 只有在客户端并非主动断开时，才继续向前端写入错误事件。
      if (!signal.aborted) {
        this.sendEvent(response, 'error', {
          message:
            error instanceof Error
              ? error.message
              : 'An unknown error occurred while running the LangChain Agent.',
        });
      }
    } finally {
      // 无论成功还是失败，都要释放 MCP 资源并正确结束 SSE 响应。
      await this.closeExecutionResources(resources);

      if (!response.writableEnded) {
        response.end();
      }
    }
  }

  private async prepareAgentRun(payload: ChatRequestDto) {
    const requestedSkills = (payload.skills ?? []).filter(
      (skill) => skill.enabled,
    );
    const requestedMcpServers = (payload.mcpServers ?? []).filter(
      (server) => server.enabled,
    );

    const resolvedModel = createLangChainChatModel(this.configService, {
      provider: payload.provider,
      model: payload.model,
    });

    const mcpRuntime = await createMcpRuntime(requestedMcpServers);
    const skillRuntime = await createSkillRuntime(requestedSkills);

    const meta: ChatRuntimeMeta = {
      provider: resolvedModel.provider,
      model: resolvedModel.model,
      activeSkills: requestedSkills.map((skill) => skill.name),
      activeMcpServers: mcpRuntime.activeServers.map((server) => server.name),
      failedMcpServers: mcpRuntime.failedServers,
      warnings: [...skillRuntime.warnings, ...mcpRuntime.warnings],
    };

    const agent = createAgent({
      model: resolvedModel.client,
      systemPrompt: buildAgentSystemPrompt(
        payload.systemPrompt,
        requestedSkills,
        mcpRuntime.activeServers,
      ),
      tools: [
        createRuntimeCapabilitiesTool(
          requestedSkills,
          mcpRuntime.activeServers,
        ),
        ...skillRuntime.tools,
        ...mcpRuntime.tools,
      ],
    });

    return {
      agent,
      meta,
      mcpRuntime,
      skillRuntime,
    };
  }

  private async closeExecutionResources(
    resources: ChatExecutionResources,
  ): Promise<void> {
    await resources.mcpRuntime?.close();
    await resources.skillRuntime?.close();
  }

  // 把 LangChain 的事件流映射成前端消费的 SSE 协议。
  private forwardRunEvent(
    response: Response,
    event: StreamEvent,
    accumulatedText: string,
  ): { accumulatedText: string; finalOutput?: string } {
    const delta = readTextDeltaFromStreamEvent(event);
    if (delta) {
      this.sendEvent(response, 'token', { delta });
      return {
        accumulatedText: accumulatedText + delta,
      };
    }

    if (event.event === 'on_tool_start') {
      this.sendEvent(response, 'tool', {
        phase: 'called',
        name: event.name,
      });

      return { accumulatedText };
    }

    if (event.event === 'on_tool_end') {
      this.sendEvent(response, 'tool', {
        phase: 'output',
        output: this.serializeToolOutput(event.data.output),
      });

      return { accumulatedText };
    }

    return {
      accumulatedText,
      finalOutput: readTextOutputFromStreamEvent(event),
    };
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
}
