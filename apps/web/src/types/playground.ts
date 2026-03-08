export type ChatRole = 'user' | 'assistant'

export type ModelProvider = 'openai' | 'anthropic' | 'google' | 'qwen' | 'kimi'

export type McpTransport = 'streamable-http' | 'stdio'

export type SkillScriptLanguage = 'javascript' | 'typescript' | 'python'

export interface KeyValuePair {
  key: string
  value: string
}

export interface SkillPackageFileDefinition {
  id: string
  path: string
  description: string
  content: string
  enabled: boolean
}

export interface SkillScriptDefinition extends SkillPackageFileDefinition {
  language: SkillScriptLanguage
  inputSchema: string
  outputSchema: string
}

export interface SkillDefinition {
  id: string
  name: string
  description: string
  instructions: string
  enabled: boolean
  scripts: SkillScriptDefinition[]
  references: SkillPackageFileDefinition[]
  assets: SkillPackageFileDefinition[]
  agents: SkillPackageFileDefinition[]
}

export interface McpDefinition {
  id: string
  name: string
  description: string
  enabled: boolean
  transport: McpTransport
  url: string
  headers: KeyValuePair[]
  command: string
  args: string[]
  cwd: string
  env: KeyValuePair[]
}

export interface ChatMessage {
  id: string
  role: ChatRole
  content: string
  createdAt: number
  toolEvents: string[]
  status: 'streaming' | 'done' | 'error'
}

export interface ChatRequestPayload {
  message: string
  stream: boolean
  provider: ModelProvider
  model: string
  systemPrompt: string
  messages: Array<Pick<ChatMessage, 'role' | 'content'>>
  skills: SkillDefinition[]
  mcpServers: McpDefinition[]
}

export interface ChatResponsePayload {
  meta: ChatRuntimeMeta
  content: string
}

export interface ChatRuntimeMeta {
  provider: ModelProvider
  model: string
  activeSkills: string[]
  activeMcpServers: string[]
  failedMcpServers: Array<{ name: string; error: string }>
  warnings: string[]
}

export interface ToolEventPayload {
  phase: 'called' | 'output'
  name?: string
  output?: string
}
