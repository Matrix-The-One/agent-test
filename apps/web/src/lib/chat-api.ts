import { createParser } from 'eventsource-parser'

import type {
  ChatRequestPayload,
  ChatRuntimeMeta,
  ToolEventPayload,
} from '@/types/playground'

type StreamChatOptions = {
  apiBaseUrl: string
  payload: ChatRequestPayload
  signal?: AbortSignal
  onMeta?: (meta: ChatRuntimeMeta) => void
  onToken?: (delta: string) => void
  onTool?: (payload: ToolEventPayload) => void
  onDone?: (payload: { content: string }) => void
}

function joinUrl(base: string, path: string) {
  return `${base.replace(/\/$/, '')}/${path.replace(/^\//, '')}`
}

export async function streamChat({
  apiBaseUrl,
  payload,
  signal,
  onMeta,
  onToken,
  onTool,
  onDone,
}: StreamChatOptions) {
  const response = await fetch(joinUrl(apiBaseUrl, 'chat/stream'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
    signal,
  })

  if (!response.ok || !response.body) {
    const message = await response.text()
    throw new Error(message || '后端未返回可读取的流。')
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()

  const parser = createParser({
    onEvent(event) {
      if (!event.data) {
        return
      }

      const data = JSON.parse(event.data) as
        | ChatRuntimeMeta
        | ToolEventPayload
        | { delta: string }
        | { content: string }
        | { message: string }

      switch (event.event) {
        case 'meta':
          onMeta?.(data as ChatRuntimeMeta)
          break
        case 'token':
          onToken?.((data as { delta: string }).delta)
          break
        case 'tool':
          onTool?.(data as ToolEventPayload)
          break
        case 'done':
          onDone?.(data as { content: string })
          break
        case 'error':
          throw new Error((data as { message: string }).message)
        default:
          break
      }
    },
  })

  while (true) {
    const { done, value } = await reader.read()

    if (done) {
      break
    }

    parser.feed(decoder.decode(value, { stream: true }))
  }

  parser.reset()
}
