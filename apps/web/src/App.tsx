import { useMemo, useRef, useState } from 'react'
import { LoaderCircle, SendHorizontal, Sparkles, Square } from 'lucide-react'

import { MarkdownStream } from '@/components/markdown-stream'
import { McpManager } from '@/components/mcp-manager'
import { SkillManager } from '@/components/skill-manager'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { chat } from '@/lib/chat-api'
import { getProviderOption, MODEL_PROVIDER_OPTIONS } from '@/lib/model-providers'
import { cn, formatTimestamp } from '@/lib/utils'
import { usePlaygroundStore } from '@/store/use-playground-store'
import type { ChatMessage, ChatRuntimeMeta } from '@/types/playground'

function App() {
  const {
    apiBaseUrl,
    useStreaming,
    provider,
    model,
    systemPrompt,
    skills,
    mcpServers,
    setApiBaseUrl,
    setUseStreaming,
    setProvider,
    setModel,
    setSystemPrompt,
    addSkill,
    updateSkill,
    removeSkill,
    toggleSkill,
    addMcpServer,
    updateMcpServer,
    removeMcpServer,
    toggleMcpServer,
  } = usePlaygroundStore()

  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [isStreaming, setIsStreaming] = useState(false)
  const [runtimeMeta, setRuntimeMeta] = useState<ChatRuntimeMeta | null>(null)

  const abortControllerRef = useRef<AbortController | null>(null)

  const enabledSkillCount = useMemo(
    () => skills.filter((skill) => skill.enabled).length,
    [skills],
  )
  const enabledMcpCount = useMemo(
    () => mcpServers.filter((server) => server.enabled).length,
    [mcpServers],
  )
  const currentProviderOption = useMemo(
    () => getProviderOption(provider),
    [provider],
  )

  const updateMessage = (
    messageId: string,
    updater: (message: ChatMessage) => ChatMessage,
  ) => {
    setMessages((current) =>
      current.map((message) =>
        message.id === messageId ? updater(message) : message,
      ),
    )
  }

  const appendToolEvent = (messageId: string, value: string) => {
    updateMessage(messageId, (message) => ({
      ...message,
      toolEvents: [...message.toolEvents, value],
    }))
  }

  const handleSubmit = async () => {
    const nextInput = input.trim()
    if (!nextInput || isStreaming) {
      return
    }

    const history = messages.map(({ role, content }) => ({ role, content }))
    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: nextInput,
      createdAt: Date.now(),
      toolEvents: [],
      status: 'done',
    }
    const assistantMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'assistant',
      content: '',
      createdAt: Date.now(),
      toolEvents: [],
      status: 'streaming',
    }

    setMessages((current) => [...current, userMessage, assistantMessage])
    setInput('')
    setRuntimeMeta(null)
    setIsStreaming(true)

    const controller = new AbortController()
    abortControllerRef.current = controller

    try {
      await chat({
        apiBaseUrl,
        stream: useStreaming,
        signal: controller.signal,
        payload: {
          message: nextInput,
          stream: useStreaming,
          provider,
          model,
          systemPrompt,
          messages: history,
          skills,
          mcpServers,
        },
        onMeta: (meta) => {
          setRuntimeMeta(meta)

          meta.warnings.forEach((warning) => {
            appendToolEvent(assistantMessage.id, `警告：${warning}`)
          })

          meta.failedMcpServers.forEach((server) => {
            appendToolEvent(
              assistantMessage.id,
              `MCP 连接失败：${server.name} - ${server.error}`,
            )
          })
        },
        onToken: (delta) => {
          updateMessage(assistantMessage.id, (message) => ({
            ...message,
            content: message.content + delta,
          }))
        },
        onTool: (payload) => {
          if (payload.phase === 'called' && payload.name) {
            appendToolEvent(assistantMessage.id, `调用工具：${payload.name}`)
          }

          if (payload.phase === 'output' && payload.output) {
            appendToolEvent(assistantMessage.id, `工具输出：${payload.output}`)
          }
        },
        onDone: ({ content }) => {
          updateMessage(assistantMessage.id, (message) => ({
            ...message,
            content: content || message.content,
            status: 'done',
          }))
        },
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : '聊天请求失败。'

      updateMessage(assistantMessage.id, (current) => ({
        ...current,
        status: 'error',
        content: current.content || '本次生成失败，请检查后端日志或 API Key 配置。',
        toolEvents: [...current.toolEvents, message],
      }))
    } finally {
      abortControllerRef.current = null
      setIsStreaming(false)

      updateMessage(assistantMessage.id, (message) => ({
        ...message,
        status: message.status === 'streaming' ? 'done' : message.status,
      }))
    }
  }

  const stopStreaming = () => {
    abortControllerRef.current?.abort()
    setIsStreaming(false)
  }

  return (
    <div className="mx-auto grid min-h-screen max-w-[1600px] gap-6 p-6 xl:grid-cols-[430px_minmax(0,1fr)]">
      <aside className="space-y-4">
        <Card>
          <CardHeader>
            <div className="flex items-start gap-4">
              <div className="rounded-xl bg-primary/10 p-2 text-primary">
                <Sparkles className="h-5 w-5" />
              </div>
              <div className="space-y-2">
                <CardTitle>Agent Playground</CardTitle>
                <CardDescription>
                  学习 skills、MCP、LangChain agent 与前端流式渲染的完整最小实现。
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Badge variant="secondary">Markdown: Streamdown</Badge>
              <Badge variant="secondary">Storage: Zustand persist</Badge>
              <Badge variant="secondary">
                Response: {useStreaming ? 'POST + SSE' : 'POST + JSON'}
              </Badge>
            </div>

            <div className="grid gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">API Base</label>
                <Input
                  value={apiBaseUrl}
                  onChange={(event) => setApiBaseUrl(event.target.value)}
                  placeholder="/api"
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium">Provider</label>
                <select
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={provider}
                  onChange={(event) => setProvider(event.target.value as typeof provider)}
                >
                  {MODEL_PROVIDER_OPTIONS.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
                {currentProviderOption ? (
                  <p className="text-xs text-muted-foreground">
                    需要环境变量：{currentProviderOption.apiKeyEnv}。{currentProviderOption.note}
                  </p>
                ) : null}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium">Model</label>
                <Input
                  value={model}
                  onChange={(event) => setModel(event.target.value)}
                  placeholder={currentProviderOption?.placeholderModel ?? '请输入模型名称'}
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium">额外系统提示</label>
                <Textarea
                  rows={4}
                  value={systemPrompt}
                  onChange={(event) => setSystemPrompt(event.target.value)}
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium">响应模式</label>
                <select
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={useStreaming ? 'stream' : 'blocking'}
                  onChange={(event) => setUseStreaming(event.target.value === 'stream')}
                >
                  <option value="stream">流式 SSE</option>
                  <option value="blocking">一次性 JSON</option>
                </select>
                <p className="text-xs text-muted-foreground">
                  {useStreaming
                    ? '实时返回 token 与工具事件，适合演示 Agent 执行过程。'
                    : '等待 Agent 完成后一次性返回最终答案，逻辑更简单。'}
                </p>
              </div>
            </div>

            <Separator />

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl bg-muted p-3">
                <p className="text-xs text-muted-foreground">已启用 Skills</p>
                <p className="mt-1 text-2xl font-semibold">{enabledSkillCount}</p>
              </div>
              <div className="rounded-xl bg-muted p-3">
                <p className="text-xs text-muted-foreground">已启用 MCP</p>
                <p className="mt-1 text-2xl font-semibold">{enabledMcpCount}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Tabs defaultValue="skills">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="skills">Skills</TabsTrigger>
            <TabsTrigger value="mcp">MCP</TabsTrigger>
          </TabsList>
          <TabsContent value="skills">
            <SkillManager
              skills={skills}
              onAdd={addSkill}
              onUpdate={updateSkill}
              onDelete={removeSkill}
              onToggle={toggleSkill}
            />
          </TabsContent>
          <TabsContent value="mcp">
            <McpManager
              mcpServers={mcpServers}
              onAdd={addMcpServer}
              onUpdate={updateMcpServer}
              onDelete={removeMcpServer}
              onToggle={toggleMcpServer}
            />
          </TabsContent>
        </Tabs>
      </aside>

      <main className="min-w-0">
        <Card className="flex min-h-[calc(100vh-3rem)] flex-col">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle>对话</CardTitle>
                <CardDescription>
                  前端发 POST，后端按开关选择 LangChain Agent 的流式或非流式返回。
                </CardDescription>
              </div>
              <div className="flex flex-wrap gap-2">
                <Badge variant="outline">Provider: {provider}</Badge>
                <Badge variant="outline">Model: {model}</Badge>
                <Badge variant="outline">Skills: {enabledSkillCount}</Badge>
                <Badge variant="outline">MCP: {enabledMcpCount}</Badge>
              </div>
            </div>

            {runtimeMeta ? (
              <div className="rounded-xl bg-muted px-4 py-3 text-sm text-muted-foreground">
                <div>本轮 Provider：{runtimeMeta.provider}</div>
                <div>本轮模型：{runtimeMeta.model}</div>
                <div>活跃 Skills：{runtimeMeta.activeSkills.join('、') || '无'}</div>
                <div>活跃 MCP：{runtimeMeta.activeMcpServers.join('、') || '无'}</div>
              </div>
            ) : null}
          </CardHeader>

          <CardContent className="flex min-h-0 flex-1 flex-col gap-4">
            <ScrollArea className="min-h-0 flex-1 pr-4">
              <div className="space-y-4">
                {messages.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-border bg-background/70 p-8 text-sm text-muted-foreground">
                    先在左侧创建或启用 Skill / MCP，然后输入一个问题，比如“解释 skill 与 MCP 在 agent 里的分工”。
                  </div>
                ) : null}

                {messages.map((message) => (
                  <div
                    key={message.id}
                    className={cn(
                      'flex w-full',
                      message.role === 'user' ? 'justify-end' : 'justify-start',
                    )}
                  >
                    <div
                      className={cn(
                        'max-w-[85%] rounded-2xl border px-4 py-3 shadow-sm',
                        message.role === 'user'
                          ? 'border-primary/20 bg-primary text-primary-foreground'
                          : 'bg-card',
                      )}
                    >
                      <div className="mb-2 flex items-center gap-2 text-xs opacity-80">
                        <span>{message.role === 'user' ? '用户' : '助手'}</span>
                        <span>·</span>
                        <span>{formatTimestamp(message.createdAt)}</span>
                        {message.status === 'streaming' ? (
                          <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                        ) : null}
                      </div>

                      {message.role === 'assistant' ? (
                        <MarkdownStream content={message.content || '...'} />
                      ) : (
                        <p className="whitespace-pre-wrap text-sm leading-7">
                          {message.content}
                        </p>
                      )}

                      {message.toolEvents.length > 0 ? (
                        <div className="mt-4 space-y-2 rounded-xl bg-muted/70 p-3 text-xs text-muted-foreground">
                          {message.toolEvents.map((event, index) => (
                            <p key={`${message.id}-tool-${index}`}>{event}</p>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            </ScrollArea>

            <Separator />

            <div className="space-y-3">
              <Textarea
                rows={5}
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault()
                    void handleSubmit()
                  }
                }}
                placeholder="输入你的问题。按 Enter 发送，Shift + Enter 换行。"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-muted-foreground">
                  当前会把已启用的 skills、MCP 配置和已有会话上下文一并发送给后端。
                </p>
                <div className="flex gap-2">
                  <Button variant="outline" onClick={stopStreaming} disabled={!isStreaming}>
                    <Square className="h-4 w-4" />
                    停止生成
                  </Button>
                  <Button onClick={() => void handleSubmit()} disabled={isStreaming || !input.trim()}>
                    <SendHorizontal className="h-4 w-4" />
                    发送
                  </Button>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  )
}

export default App
