import type { StreamEvent } from '@langchain/core/tracers/log_stream';
import { ChatMessageDto, ChatRequestDto } from '../dto/chat-request.dto';

type AgentInputMessage = {
  role: 'assistant' | 'user';
  content: string;
};

// LangChain Agent 需要的是 messages 数组，因此这里把前端 DTO 映射成标准消息结构。
export function buildAgentInputMessages(
  payload: ChatRequestDto,
): AgentInputMessage[] {
  const historyItems = (payload.messages ?? []).map(mapMessageToAgentInput);

  return [...historyItems, { role: 'user', content: payload.message }];
}

export function readTextDeltaFromStreamEvent(event: StreamEvent): string {
  if (event.event !== 'on_chat_model_stream') {
    return '';
  }

  return extractTextContent(event.data.chunk);
}

export function readTextOutputFromStreamEvent(
  event: StreamEvent,
): string | undefined {
  if (
    event.event !== 'on_chat_model_end' &&
    event.event !== 'on_chain_end' &&
    event.event !== 'on_tool_end'
  ) {
    return undefined;
  }

  const text = extractTextContent(event.data.output);

  return text.length > 0 ? text : undefined;
}

function mapMessageToAgentInput(message: ChatMessageDto): AgentInputMessage {
  return {
    role: message.role,
    content: message.content,
  };
}

function extractTextContent(value: unknown): string {
  if (!value) {
    return '';
  }

  if (typeof value === 'string') {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map(extractTextContent).filter(Boolean).join('');
  }

  if (typeof value !== 'object') {
    return '';
  }

  const record = value as Record<string, unknown>;

  if (typeof record.text === 'string') {
    return record.text;
  }

  if (typeof record.delta === 'string') {
    return record.delta;
  }

  if (typeof record.output_text === 'string') {
    return record.output_text;
  }

  if (typeof record.content === 'string') {
    return record.content;
  }

  if (Array.isArray(record.content)) {
    return record.content.map(extractTextContent).filter(Boolean).join('');
  }

  if (Array.isArray(record.messages)) {
    return record.messages.map(extractTextContent).filter(Boolean).join('');
  }

  if (record.message) {
    return extractTextContent(record.message);
  }

  if (record.output) {
    return extractTextContent(record.output);
  }

  if (record.kwargs) {
    return extractTextContent(record.kwargs);
  }

  return '';
}
